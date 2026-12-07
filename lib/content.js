// Bygger alt en deltaker ser. Ren funksjon, brukes av /api/content.
import { WORKSHOP } from '@/lib/config';
import { ownersOf, voterKey, pairOf, pairMembers, ownerFor } from '@/lib/pairs';
import { visible, voteCounts, linkOptions, contextBlocks, planRows, summary, buildSteps, goalsOf, goalVoteFor, boardData, actionCards, ownershipRows } from '@/lib/flow';
import { sourcesOf, pinned, presentCards, sortBoard, areaBoard, areaTasksFor, experiments, plan30, report } from '@/lib/kinds';

const order = (g) => WORKSHOP.groups.indexOf(g) + 1 || 999;

export function buildContent(all, s, voter) {
  const { categories: cats, questions: qs, responses, votes, confirmations } = all;
  const openCats = new Set(cats.filter((x) => x.is_open).map((x) => x.id));
  const st = all.state || {};

  // Stemmesedler
  const ballots = {};
  for (const qu of qs) {
    if (!openCats.has(qu.category_id)) continue;
    const phase = qu.phase || 'answer';
    if (qu.kind !== 'vote' && (phase === 'answer' || qu.kind === 'areaboard')) continue;
    const count = voteCounts(votes, qu.id);
    let options = sourcesOf(qu)
      .flatMap((sid) => visible(responses, sid))
      .filter((x) => !x.fields?.fixed)
      .sort((a, b) => order(a.group_name) - order(b.group_name) || String(a.created_at).localeCompare(String(b.created_at)))
      .map((x) => ({
        id: x.id,
        group_name: x.author && WORKSHOP.groups.length === 1 && !(WORKSHOP.pairs || {})[x.group_name] ? x.author : x.group_name,
        answer: x.fields?.task || x.answer,
        link: x.link_response_id ? responses.find((y) => y.id === x.link_response_id)?.answer || null : null,
        selected: Boolean(x.selected),
      }));
    const qVotes = votes.filter((v) => v.question_id === qu.id);
    const vk = voterKey(qu, s, voter);
    const ballot = {
      phase,
      limit: Math.min(qu.votes_per_person || WORKSHOP.votesPerPerson || 3, options.length),
      myVotes: qVotes.filter((v) => v.voter_id === vk).map((v) => v.response_id),
      confirmed: confirmations.some((c) => c.question_id === qu.id && c.voter_id === vk),
    };
    if (phase === 'result') {
      options = options.map((o) => ({ ...o, votes: count[o.id] || 0 })).sort((a, b) => b.votes - a.votes);
      ballot.voters = new Set(qVotes.map((v) => v.voter_id)).size;
    }
    ballot.options = options;
    ballots[qu.id] = ballot;
  }

  // Steget verten styrer alle til
  let flow = null;
  if (st.view) {
    const { steps, totalQuestions } = buildSteps(cats, qs);
    const q = st.view === 'question' ? qs.find((x) => x.id === st.active_question_id) : null;
    const step = steps.find((x) =>
      st.view === 'question' ? x.question_id === st.active_question_id : st.view === 'summary' ? x.view === 'summary' && x.category_id === st.active_category_id : x.view === 'final'
    );
    flow = { view: st.view, category: cats.find((c) => c.id === (q ? q.category_id : st.active_category_id)) || null, question: q, number: step?.number || null, totalQuestions };
    if (q) {
      flow.context = contextBlocks(q, all);
      flow.linkOptions = linkOptions(q, qs, responses, votes);
      if (q.kind === 'plan') {
        flow.plan = planRows(q, responses, all.plan, all.volunteers).map((row) => ({
          ...row,
          volunteers: row.volunteers.map((v) => ({ id: v.id, name: v.name, role: v.role, mine: v.voter_id === voter })),
        }));
      }
    }
    if (st.view === 'summary') flow.summary = summary(all, st.active_category_id);
    if (st.view === 'final') {
      flow.summary = summary(all, null);
      flow.report = report(all);
    }
  }

  const links = {};
  const contexts = {};
  const numbers = {};
  for (const st2 of buildSteps(cats, qs).steps) if (st2.question_id) numbers[st2.question_id] = st2.number;
  for (const qu of qs) {
    if (!openCats.has(qu.category_id)) continue;
    if (qu.link_question_id) links[qu.id] = linkOptions(qu, qs, responses, votes);
    if (qu.context_question_ids?.length) contexts[qu.id] = contextBlocks(qu, all);
  }

  // Ekstra data per spørsmålstype
  const extras = {};
  const myPair = pairOf(s.n);
  for (const qu of qs) {
    if (!openCats.has(qu.category_id)) continue;
    const cfg = qu.config || {};
    const k = qu.kind;
    if (k === 'vote' && cfg.polished) extras[qu.id] = { polished: qu.facilitator_text || '', polishedLabel: cfg.polished_label || 'Pusset versjon' };
    if (k === 'vote' && cfg.sources) extras[qu.id] = { ...(extras[qu.id] || {}), fixed: experiments(qu, all).filter((e) => e.fixed), experiments: experiments(qu, all) };
    if (k === 'milestones') extras[qu.id] = { goals: goalsOf(goalVoteFor(qu, qs), responses, votes) };
    if (k === 'board') extras[qu.id] = { ...boardData(qu, all), tags: cfg.tags || [], myOwner: ownerFor(qu, s) };
    if (k === 'actioncard') extras[qu.id] = { ...actionCards(qu, all), myOwner: ownerFor(qu, s), checklist: cfg.checklist || [] };
    if (k === 'ownership') {
      const rows = ownershipRows(qu, all);
      extras[qu.id] = { rows, max: cfg.max_per_person || 2, rules: cfg.rules || '', locked: qu.locked, turn: st.turn_name || null, me: s.n, myCount: rows.filter((r) => r.owner && r.owner === s.n).length };
    }
    if (k === 'form') {
      const x = { owner: ownerFor(qu, s) };
      if (cfg.pair_view) {
        const members = myPair ? pairMembers(myPair) : [s.n];
        x.pairAnswers = visible(responses, cfg.pair_view)
          .filter((r) => members.includes(r.author))
          .map((r) => ({ id: r.id, author: r.author, answer: r.answer, fields: r.fields || {} }));
        x.pairSource = qs.find((y) => y.id === cfg.pair_view) || null;
      }
      const areaQ = cfg.area_board ? qs.find((y) => y.id === cfg.area_board) : null;
      if (areaQ) x.area = areaTasksFor(areaQ, all, s.n);
      if (cfg.prefill_from) {
        const src = visible(responses, cfg.prefill_from).find((r) => r.author === s.n || r.group_name === ownerFor(qu, s));
        if (src) {
          x.prefill = { ...(src.fields || {}) };
          if (x.area) x.area = { ...x.area, options: [...new Set([src.fields?.task || src.answer, ...x.area.options].filter(Boolean))] };
          else x.area = { area: '', options: [src.fields?.task || src.answer].filter(Boolean) };
        }
      }
      extras[qu.id] = x;
    }
    if (k === 'present') {
      const cards = presentCards(qu, all);
      const active = st.view === 'question' && st.active_question_id === qu.id;
      extras[qu.id] = {
        cards,
        index: active ? Math.min(st.present_index || 0, Math.max(0, cards.length - 1)) : 0,
        facilitator: cfg.facilitator_field ? { label: cfg.facilitator_field.label, text: qu.facilitator_text || '', locked: Boolean(qu.locked) } : null,
      };
    }
    if (k === 'info') extras[qu.id] = { title: cfg.title || qu.text, body: qu.facilitator_text || cfg.body || '' };
    if (k === 'sortboard') extras[qu.id] = sortBoard(qu, all);
    if (k === 'areaboard') {
      const vk = voterKey(qu, s, voter);
      extras[qu.id] = { ...areaBoard(qu, all), me: s.n, myVotes: votes.filter((v) => v.question_id === qu.id && v.voter_id === vk).map((v) => v.response_id) };
    }
    if (k === 'plan30') extras[qu.id] = { ...plan30(qu, all), editable: Boolean(cfg.participant_edit) && !qu.locked, people: cfg.owners || WORKSHOP.participants || [] };
  }

  const categories = cats.map((cat) => {
    const list = qs.filter((x) => x.category_id === cat.id);
    return { ...cat, questionCount: list.length, questions: cat.is_open ? list : [] };
  });
  const mine = responses
    .filter((x) => ownersOf(s).includes(x.group_name) && !x.merged_into)
    .map((x) => ({
      id: x.id,
      question_id: x.question_id,
      group_name: x.group_name,
      author: x.author,
      fields: x.fields || {},
      answer: x.answer,
      created_at: x.created_at,
      link: x.link_response_id ? responses.find((y) => y.id === x.link_response_id)?.answer || null : null,
    }));
  return {
    group: s.g,
    name: s.n,
    pair: myPair,
    pairMembers: myPair ? pairMembers(myPair) : [],
    categories,
    responses: mine,
    ballots,
    flow,
    links,
    contexts,
    numbers,
    extras,
    pinned: pinned(all),
  };
}
