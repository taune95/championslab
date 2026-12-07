// Felles logikk for den røde tråden i workshopen.
// Brukes både på serveren og i nettleseren, så filen har ingen serveravhengigheter.

const byOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id;

export const sourceId = (q) => q?.source_question_id || q?.id;

// Svar som vises (sammenslåtte svar er skjult)
export function visible(responses, questionId) {
  return responses
    .filter((r) => r.question_id === questionId && !r.merged_into)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

export function voteCounts(votes, voteQuestionId) {
  const count = {};
  for (const v of votes) if (v.question_id === voteQuestionId) count[v.response_id] = (count[v.response_id] || 0) + 1;
  return count;
}

const textOf = (responses, id) => responses.find((r) => r.id === id)?.answer || null;

function toItem(r, responses, count) {
  return {
    id: r.id,
    text: r.answer,
    group: r.group_name,
    author: r.author || null,
    link: r.link_response_id ? textOf(responses, r.link_response_id) : null,
    votes: count ? count[r.id] || 0 : undefined,
    selected: Boolean(r.selected),
    confirmed: Boolean(r.confirmed),
  };
}

// Det en avstemming endte med: valgte punkter, eller foreløpig rangering hvis verten ikke har valgt ennå
export function chosen(voteQ, responses, votes) {
  const count = voteCounts(votes, voteQ.id);
  const options = visible(responses, sourceId(voteQ)).map((r) => toItem(r, responses, count));
  const picked = options.filter((o) => o.selected);
  if (picked.length) {
    const rankOf = (id) => responses.find((r) => r.id === id)?.rank ?? 99;
    return { items: picked.sort((a, b) => rankOf(a.id) - rankOf(b.id) || b.votes - a.votes), provisional: false };
  }
  const ranked = options.filter((o) => o.votes > 0).sort((a, b) => b.votes - a.votes);
  return { items: ranked, provisional: true };
}

// Valgene en deltaker kan knytte et svar til (for eksempel et prioritert mål)
export function linkOptions(q, questions, responses, votes) {
  if (!q?.link_question_id) return [];
  const lq = questions.find((x) => x.id === q.link_question_id);
  if (!lq) return [];
  if (lq.kind === 'vote') {
    const c = chosen(lq, responses, votes);
    if (c.items.length) return c.items.map((i) => ({ id: i.id, text: i.text }));
    return visible(responses, sourceId(lq)).map((r) => ({ id: r.id, text: r.answer }));
  }
  return visible(responses, lq.id).map((r) => ({ id: r.id, text: r.answer }));
}

// Oppgavene i handlingsplanen: bekreftede oppgaver, eller alle hvis ingen er bekreftet
export function planTasks(q, responses) {
  const all = visible(responses, q.source_question_id);
  const confirmed = all.filter((r) => r.confirmed);
  return confirmed.length ? confirmed : all;
}

export function planRows(q, responses, plan, volunteers) {
  return planTasks(q, responses).map((r) => {
    const p = plan.find((x) => x.response_id === r.id) || {};
    return {
      id: r.id,
      task: r.answer,
      link: r.link_response_id ? textOf(responses, r.link_response_id) : null,
      owner: p.owner || '',
      owner_confirmed: Boolean(p.owner_confirmed),
      contributors: p.contributors || '',
      first_step: p.first_step || '',
      due_date: p.due_date || '',
      outcome: p.outcome || '',
      volunteers: volunteers
        .filter((v) => v.response_id === r.id)
        .map((v) => ({ id: v.id, name: v.name, role: v.role, voter_id: v.voter_id })),
    };
  });
}

// Innholdet ett spørsmål bidrar med i oppsummeringen
export function questionSummary(q, ctx) {
  const { responses, votes, plan, volunteers } = ctx;
  if (q.kind === 'vote' && q.config?.polished && q.facilitator_text) {
    return { type: 'list', items: [{ id: `p${q.id}`, text: q.facilitator_text }], provisional: false };
  }
  if (q.kind === 'vote' && q.config?.lock_top) {
    const goals = goalsOf(q, responses, votes);
    if (goals.length) return { type: 'list', items: goals.map((g) => ({ id: g.id, text: `${g.label}: ${g.text}` })), provisional: false };
  }
  if (q.kind === 'milestones') {
    const goals = goalsOf(goalVoteFor(q, ctx.questions), responses, votes);
    return { type: 'list', items: goals.map((g) => ({ id: g.id, text: `${g.label}: ${g.milestone || 'Ikke skrevet ennå'}` })), provisional: false };
  }
  if (q.kind === 'board') {
    const { goals, cards } = boardData(q, ctx);
    const items = [];
    for (const g of goals) {
      const mine = cards.filter((c) => c.goal_id === g.id);
      const clusters = [...new Set(mine.map((c) => c.cluster).filter(Boolean))];
      for (const cl of clusters) items.push({ id: `${g.id}-${cl}`, text: `${g.label}: ${cl}`, note: mine.filter((c) => c.cluster === cl).map((c) => c.text).join(' / ') });
      for (const c of mine.filter((c) => !c.cluster)) items.push({ id: c.id, text: `${g.label}: ${c.text}`, note: c.tag ? `Hentet fra ${c.tag}` : null });
    }
    return { type: 'list', items, provisional: false };
  }
  if (q.kind === 'actioncard') {
    const { cards } = actionCards(q, ctx);
    return { type: 'list', items: cards.map((c) => ({ id: c.id, text: `${c.goal?.label ? c.goal.label + ': ' : ''}${c.fields.tiltak || c.text}`, note: c.fields.done_when ? `Ferdig når: ${c.fields.done_when}` : null })), provisional: false };
  }
  if (q.kind === 'ownership') return { type: 'ownership', rows: ownershipRows(q, ctx) };
  if (q.kind === 'vote') {
    const c = chosen(q, responses, votes);
    return { type: 'list', items: c.items, provisional: c.provisional };
  }
  if (q.kind === 'plan') return { type: 'plan', rows: planRows(q, responses, plan, volunteers) };
  const all = visible(responses, q.id).map((r) => toItem(r, responses));
  const confirmed = all.filter((i) => i.confirmed);
  return { type: 'list', items: confirmed.length ? confirmed : all, provisional: false };
}

// Kontekst som vises over et spørsmål (for eksempel prioriterte mål og testområder)
export function contextBlocks(q, ctx) {
  const ids = q?.context_question_ids || [];
  return ids
    .map((id) => ctx.questions.find((x) => x.id === id))
    .filter(Boolean)
    .map((cq) => {
      const s = questionSummary(cq, ctx);
      return { id: cq.id, title: cq.summary_label || cq.text, provisional: s.provisional, items: s.items || [] };
    });
}

// Oppsummering av én fase (categoryId) eller hele workshopen (categoryId = null)
export function summary(ctx, categoryId = null) {
  const cats = [...ctx.categories].sort(byOrder);
  const sections = [];
  for (const c of cats) {
    if (categoryId && c.id !== categoryId) continue;
    const qs = ctx.questions.filter((q) => q.category_id === c.id && q.summary_label).sort(byOrder);
    for (const q of qs) sections.push({ id: q.id, title: q.summary_label, kind: q.kind, ...questionSummary(q, ctx) });
  }
  return sections;
}

// Rekkefølgen verten går gjennom: spørsmålene i hver fase, oppsummering av fasen, til slutt resultatsiden
export function buildSteps(categories, questions) {
  const steps = [];
  let n = 0;
  for (const c of [...categories].sort(byOrder)) {
    const qs = questions.filter((q) => q.category_id === c.id).sort(byOrder);
    if (!qs.length) continue;
    for (const q of qs) steps.push({ key: `q-${q.id}`, view: 'question', question_id: q.id, category_id: c.id, number: ++n, label: `Spørsmål ${n}: ${q.text}` });
    if (qs.some((q) => q.summary_label)) steps.push({ key: `s-${c.id}`, view: 'summary', question_id: null, category_id: c.id, label: `Oppsummering av ${c.title}` });
  }
  steps.push({ key: 'final', view: 'final', question_id: null, category_id: null, label: 'Sluttrapport' });
  return { steps, totalQuestions: n };
}

export function stepKey(state) {
  if (!state?.view) return null;
  if (state.view === 'question') return `q-${state.active_question_id}`;
  if (state.view === 'summary') return `s-${state.active_category_id}`;
  return 'final';
}

// ---------- Strukturerte svar og nye spørsmålstyper ----------

export const fmtDue = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

// Lager en lesbar tekst av feltene i et svar, slik at lister og eksport fungerer som før
export function composeAnswer(q, fields = {}, answer = '') {
  const cfg = q?.config || {};
  if (q?.kind === 'story') return [fields.title, fields.lead].filter(Boolean).join('\n');
  if (q?.kind === 'actioncard') return fields.tiltak || answer;
  if (cfg.fields?.length) {
    return cfg.fields
      .map((f) => (fields[f.key] ? (f.type === 'date' ? `innen ${fmtDue(fields[f.key])}` : fields[f.key]) : ''))
      .filter(Boolean)
      .join(', ');
  }
  return answer;
}

// De låste målene (eller annet utvalg) fra en avstemming, i rekkefølge
export function goalsOf(voteQ, responses, votes) {
  if (!voteQ) return [];
  const count = voteCounts(votes, voteQ.id);
  const label = voteQ.config?.lock_label || 'Mål';
  return visible(responses, sourceId(voteQ))
    .filter((r) => r.selected)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || (count[b.id] || 0) - (count[a.id] || 0))
    .map((r, i) => ({ id: r.id, label: `${label} ${i + 1}`, text: r.answer, fields: r.fields || {}, milestone: r.milestone || '' }));
}

// Spørsmålet som holder målene for en idétavle, milepæler eller tiltakskort
export function goalVoteFor(q, questions) {
  const id = q?.link_question_id || q?.source_question_id;
  return questions.find((x) => x.id === id) || null;
}

export function boardData(q, ctx) {
  const goals = goalsOf(goalVoteFor(q, ctx.questions), ctx.responses, ctx.votes);
  const cards = visible(ctx.responses, q.id).map((r) => ({
    id: r.id,
    text: r.answer,
    tag: r.fields?.tag || '',
    cluster: r.cluster || '',
    owner: r.group_name,
    author: r.author,
    goal_id: r.link_response_id,
  }));
  return { goals, cards };
}

export function actionCards(q, ctx) {
  const goals = goalsOf(goalVoteFor(q, ctx.questions), ctx.responses, ctx.votes);
  const cards = visible(ctx.responses, q.id).map((r) => {
    const g = goals.find((x) => x.id === r.link_response_id);
    return { id: r.id, owner: r.group_name, author: r.author, goal_id: r.link_response_id, goal: g || null, fields: r.fields || {}, text: r.answer };
  });
  cards.sort((a, b) => goals.findIndex((g) => g.id === a.goal_id) - goals.findIndex((g) => g.id === b.goal_id));
  return { goals, cards };
}

export function ownershipRows(q, ctx) {
  const srcQ = ctx.questions.find((x) => x.id === q.source_question_id);
  if (!srcQ) return [];
  const { cards } = actionCards(srcQ, ctx);
  return cards.map((c) => {
    const p = ctx.plan.find((x) => x.response_id === c.id) || {};
    return {
      id: c.id,
      tiltak: c.fields.tiltak || c.text,
      goal: c.goal?.label || '',
      first_step: [c.fields.first_step, c.fields.first_step_date ? fmtDue(c.fields.first_step_date) : ''].filter(Boolean).join(', '),
      due: c.fields.due || '',
      owner: p.owner || '',
      status: p.status || (q.locked && !p.owner ? 'parked' : ''),
    };
  });
}
