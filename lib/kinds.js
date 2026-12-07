// Byggeklosser for workshopen: skjema, karusell, fast kort, tavler, eksperimenter, 30-dagersplan og sluttrapport.
// Rene funksjoner som brukes både på serveren og i nettleseren.
import { WORKSHOP } from '@/lib/config';
import { visible, voteCounts, fmtDue } from '@/lib/flow';
import { pairLabel, pairMembers } from '@/lib/pairs';

export const kvGet = (ctx, qid, key) => (ctx.kv || []).find((x) => x.question_id === qid && x.key === key)?.value ?? null;
export const kvList = (ctx, qid, prefix) => (ctx.kv || []).filter((x) => x.question_id === qid && x.key.startsWith(prefix));

export function sourcesOf(q) {
  const c = q?.config || {};
  if (c.sources?.length) return c.sources;
  return [q?.source_question_id || q?.id];
}

const fieldValue = (f, v) => {
  if (v === undefined || v === null || v === '') return '';
  if (f.type === 'date') return fmtDue(v);
  if (f.type === 'checklist') return Array.isArray(v) ? v.join(', ') : String(v);
  return String(v);
};

// Feltene i et svar med etiketter, i rekkefølgen skjemaet definerer
export function cardFields(srcQ, r) {
  const defs = srcQ?.config?.fields || [];
  const out = [];
  for (const f of defs) {
    if (f.type === 'checklist') continue;
    let v = r.fields?.[f.key];
    if (f.other && v === 'Annet' && r.fields?.[`${f.key}_other`]) v = `Annet: ${r.fields[`${f.key}_other`]}`;
    const shown = fieldValue(f, v);
    if (shown) out.push({ label: f.card_label || f.label, value: shown });
  }
  if (!defs.length && r.answer) out.push({ label: '', value: r.answer });
  return out;
}

// Lesbar tekst av et skjemasvar (brukes i lister og eksport)
export function formAnswer(q, fields) {
  const c = q?.config || {};
  const defs = c.fields || [];
  if (c.answer_field) return String(fields[c.answer_field] || '');
  const first = defs.find((f) => ['text', 'textarea', 'select'].includes(f.type || 'textarea') && fields[f.key]);
  return first ? String(fields[first.key]) : '';
}

// Mandatet som vises øverst i senere moduler
export function pinned(ctx) {
  const q = ctx.questions.find((x) => x.config?.pin);
  if (!q) return null;
  const cat = ctx.categories.find((c) => c.id === q.category_id);
  return { question_id: q.id, label: q.config.pin_label || 'Mandat og ambisjon', text: q.facilitator_text || '', locked: Boolean(q.locked), after: cat?.sort_order ?? 0 };
}

// Karusell: ett kort per svar, eller ett kort per par
export function presentCards(q, ctx) {
  const c = q.config || {};
  const src = ctx.questions.find((x) => x.id === c.source);
  if (!src) return [];
  const rs = visible(ctx.responses, src.id).filter((r) => !r.fields?.fixed);
  if (c.per === 'pair') {
    const fb = c.fallback ? ctx.questions.find((x) => x.id === c.fallback) : null;
    const cards = [];
    for (const pair of Object.keys(WORKSHOP.pairs || {})) {
      const r = rs.find((x) => x.group_name === pair);
      const members = pairMembers(pair);
      const blocks = r
        ? cardFields(src, r)
        : fb
          ? visible(ctx.responses, fb.id)
              .filter((x) => members.includes(x.author))
              .map((x) => ({ label: x.author, value: x.answer }))
          : [];
      if (blocks.length) cards.push({ key: pair, title: pairLabel(pair), blocks, note: r ? 'Parets versjon' : 'Individuelle svar' });
    }
    return cards;
  }
  return rs.map((r) => ({ key: r.id, title: r.author || r.group_name, blocks: cardFields(src, r) }));
}

// Tavle med kolonner (for eksempel til laben og fra laben), gruppering og markering
export function sortBoard(q, ctx) {
  const c = q.config || {};
  const src = ctx.questions.find((x) => x.id === c.source);
  const max = c.max_marked || 3;
  const columns = (c.columns || []).map((col) => {
    const items = [];
    for (const r of src ? visible(ctx.responses, src.id) : []) {
      const v = r.fields?.[col.field];
      if (!v) continue;
      const key = `${r.id}:${col.field}`;
      items.push({ key, text: String(v), author: r.author || r.group_name, cluster: kvGet(ctx, q.id, `cl:${key}`)?.name || '' });
    }
    const names = [...new Set(items.map((i) => i.cluster).filter(Boolean))];
    const units = [
      ...names.map((n) => ({ unit: `c:${n}`, name: n, items: items.filter((i) => i.cluster === n) })),
      ...items.filter((i) => !i.cluster).map((i) => ({ unit: `i:${i.key}`, name: '', items: [i] })),
    ].map((u) => ({ ...u, marked: Boolean(kvGet(ctx, q.id, `mk:${col.field}:${u.unit}`)?.on) }));
    return { field: col.field, label: col.label, units, markedCount: units.filter((u) => u.marked).length };
  });
  return { columns, max };
}

// Områdetavle: forslag gruppert per område, stemming der det er flere forslag
export function areaBoard(q, ctx) {
  const c = q.config || {};
  const src = ctx.questions.find((x) => x.id === q.source_question_id);
  const field = c.group_field || 'area';
  const def = (src?.config?.fields || []).find((f) => f.key === field) || {};
  const textKey = c.text_field || 'task';
  const counts = voteCounts(ctx.votes || [], q.id);
  const rs = src ? visible(ctx.responses, src.id) : [];
  const names = [...(def.options || []), ...(def.other ? ['Annet'] : [])];
  for (const r of rs) if (r.fields?.[field] && !names.includes(r.fields[field])) names.push(r.fields[field]);
  const areas = names
    .map((name) => {
      const proposals = rs
        .filter((r) => r.fields?.[field] === name)
        .map((r) => ({
          id: r.id,
          text: r.fields?.[textKey] || r.answer,
          author: r.author || r.group_name,
          other: name === 'Annet' ? r.fields?.[`${field}_other`] || '' : '',
          votes: counts[r.id] || 0,
        }));
      const info = kvGet(ctx, q.id, `area:${name}`) || {};
      const winnerId = info.winner_id || (proposals.length === 1 ? proposals[0].id : null);
      const winner = proposals.find((p) => p.id === winnerId);
      return {
        name,
        proposals,
        needsVote: proposals.length > 1,
        winner_id: winnerId,
        representative: info.representative ?? (winner ? winner.text : ''),
        prioritized: Boolean(info.prioritized),
      };
    })
    .filter((a) => a.proposals.length || a.prioritized);
  const assignments = {};
  const choices = {};
  for (const row of kvList(ctx, q.id, 'person:')) {
    const name = row.key.slice(7);
    assignments[name] = row.value?.area || '';
    if (row.value?.task_id) choices[name] = { task_id: row.value.task_id, task: row.value.task || '', area: row.value.area || '' };
  }
  for (const a of areas) for (const p of a.proposals) p.chosenBy = Object.entries(choices).filter(([, v]) => v.task_id === p.id).map(([k]) => k);
  return { areas, assignments, choices, chooseTask: Boolean(c.choose_task), locked: Boolean(q.locked), phase: q.phase || 'answer' };
}

// Arbeidsoppgaver i deltakerens område (til nedtrekk i workshop 3)
export function areaTasksFor(areaQ, ctx, name) {
  if (!areaQ || !name) return { area: '', options: [] };
  const b = areaBoard(areaQ, ctx);
  const area = b.assignments[name] || '';
  const chosen = b.choices[name]?.task || '';
  const a = b.areas.find((x) => x.name === area);
  const opts = [chosen, ...(a ? [a.representative, ...a.proposals.map((p) => p.text)] : [])].filter(Boolean);
  return { area, chosen, options: [...new Set(opts)] };
}

// Eksperimentene: det gitte eksperimentet først, deretter de som er låst etter stemming
export function experiments(voteQ, ctx) {
  if (!voteQ) return [];
  const fixed = visible(ctx.responses, voteQ.id).filter((r) => r.fields?.fixed);
  const count = voteCounts(ctx.votes || [], voteQ.id);
  const picked = sourcesOf(voteQ)
    .flatMap((sid) => visible(ctx.responses, sid))
    .filter((r) => r.selected && !r.fields?.fixed)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || (count[b.id] || 0) - (count[a.id] || 0));
  const srcQ = (r) => ctx.questions.find((x) => x.id === r.question_id);
  return [...fixed, ...picked].map((r, i) => ({
    id: r.id,
    label: `Eksperiment ${i + 1}`,
    title: r.fields?.title || r.fields?.task || r.answer,
    fixed: Boolean(r.fields?.fixed),
    author: r.author || r.group_name,
    blocks: r.fields?.fixed ? (r.fields?.description ? [{ label: 'Beskrivelse', value: r.fields.description }] : []) : cardFields(srcQ(r), r),
  }));
}

export function plan30(q, ctx) {
  const c = q.config || {};
  let rows;
  if (c.source) {
    const voteQ = ctx.questions.find((x) => x.id === c.source);
    rows = experiments(voteQ, ctx).map((e) => ({ ...e, ...(kvGet(ctx, q.id, `exp:${e.id}`) || {}) }));
  } else {
    // Frie rader: fasilitator skriver navnet på eksperimentet selv
    rows = Array.from({ length: c.rows || 3 }, (_, i) => {
      const id = `row${i + 1}`;
      const v = kvGet(ctx, q.id, `exp:${id}`) || {};
      return { id, label: `Eksperiment ${i + 1}`, blocks: [], fixed: false, ...v, title: v.title || '' };
    });
  }
  return {
    rows,
    meta: kvGet(ctx, q.id, 'meta') || {},
    locked: Boolean(q.locked),
    free: !c.source,
    showDue: c.show_due !== false,
    metaFields: c.meta || ['next_meeting', 'demo', 'share'],
    owners: c.owners || null,
  };
}

// Sluttrapporten
export function report(ctx) {
  const qs = ctx.questions;
  const out = { expectations: [], hours: null, mandate: '', areas: [], experiments: [], meetings: {}, commitments: [] };
  const sb = qs.find((q) => q.kind === 'sortboard');
  if (sb) {
    out.expectations = sortBoard(sb, ctx).columns.map((col) => ({
      label: col.label,
      items: col.units.filter((u) => u.marked).map((u) => ({ name: u.name || u.items[0]?.text, details: u.name ? u.items.map((i) => i.text) : [] })),
    }));
  }
  const hq = qs.find((q) => q.config?.report_hours);
  if (hq) {
    const key = hq.config.report_hours;
    const per = visible(ctx.responses, hq.id).map((r) => ({ name: r.author || r.group_name, hours: Number(r.fields?.[key] || 0) }));
    out.hours = { total: per.reduce((s, p) => s + (Number.isFinite(p.hours) ? p.hours : 0), 0), per };
  }
  out.mandate = pinned(ctx)?.text || '';
  const ab = qs.find((q) => q.kind === 'areaboard');
  if (ab) {
    const b = areaBoard(ab, ctx);
    if (b.chooseTask) {
      out.areas = b.areas
        .map((a) => ({
          name: a.name,
          representative: a.proposals.filter((p) => p.chosenBy.length).map((p) => `${p.text} (${p.chosenBy.join(', ')})`).join('; '),
          people: [],
        }))
        .filter((a) => a.representative);
    } else {
      const anyPrio = b.areas.some((a) => a.prioritized);
      out.areas = b.areas
        .filter((a) => (anyPrio ? a.prioritized : Boolean(a.winner_id)))
      .map((a) => ({ name: a.name, representative: a.representative, people: Object.entries(b.assignments).filter(([, v]) => v === a.name).map(([k]) => k) }));
    }
  }
  const pq = qs.find((q) => q.kind === 'plan30');
  if (pq) {
    const p = plan30(pq, ctx);
    out.experiments = p.rows.map((r) => ({ ...r, title: r.title || r.label }));
    out.meetings = p.meta;
    out.metaFields = p.metaFields;
    out.showDue = p.showDue;
  }
  out.hasExpectations = Boolean(sb);
  const cq = qs.find((q) => q.config?.report_commitment);
  if (cq) out.commitments = visible(ctx.responses, cq.id).map((r) => ({ name: r.author || r.group_name, text: r.answer }));
  return out;
}
