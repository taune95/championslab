import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { WORKSHOP } from '@/lib/config';
import { ownersOf, voterKey, pairOf, pairMembers, ownerFor } from '@/lib/pairs';
import { loadAll } from '@/lib/load';
import { sourceId, visible, voteCounts, linkOptions, contextBlocks, planRows, summary, buildSteps, goalsOf, goalVoteFor, boardData, actionCards, ownershipRows } from '@/lib/flow';

export const dynamic = 'force-dynamic';

const order = (g) => WORKSHOP.groups.indexOf(g) + 1 || 999;

// Det deltakeren ser: kategorier, egen gruppes svar, stemmesedler og steget verten har aktivert
export async function GET(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const voter = s.v || newVoterId();
  try {
    const all = await loadAll(db());
    const { categories: cats, questions: qs, responses, votes, confirmations } = all;
    const openCats = new Set(cats.filter((x) => x.is_open).map((x) => x.id));

    // Stemmesedler for spørsmål som prioriteres eller har resultat
    const ballots = {};
    for (const qu of qs) {
      if (!openCats.has(qu.category_id)) continue;
      const phase = qu.phase || 'answer';
      if (qu.kind !== 'vote' && phase === 'answer') continue;
      const count = voteCounts(votes, qu.id);
      let options = visible(responses, sourceId(qu))
        .sort((a, b) => order(a.group_name) - order(b.group_name) || String(a.created_at).localeCompare(String(b.created_at)))
        .map((x) => ({
          id: x.id,
          group_name: x.group_name,
          answer: x.answer,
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
    const st = all.state;
    if (st?.view) {
      const { steps, totalQuestions } = buildSteps(cats, qs);
      const q = st.view === 'question' ? qs.find((x) => x.id === st.active_question_id) : null;
      const step = steps.find((x) =>
        st.view === 'question' ? x.question_id === st.active_question_id : st.view === 'summary' ? x.view === 'summary' && x.category_id === st.active_category_id : x.view === 'final'
      );
      flow = {
        view: st.view,
        category: cats.find((c) => c.id === (q ? q.category_id : st.active_category_id)) || null,
        question: q,
        number: step?.number || null,
        totalQuestions,
      };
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
      if (st.view === 'final') flow.summary = summary(all, null);
    }

    // For fri navigering: koblingsvalg, kontekst og nummer for alle åpne spørsmål
    const links = {};
    const contexts = {};
    const numbers = {};
    for (const st2 of buildSteps(cats, qs).steps) if (st2.question_id) numbers[st2.question_id] = st2.number;
    for (const qu of qs) {
      if (!openCats.has(qu.category_id)) continue;
      if (qu.link_question_id) links[qu.id] = linkOptions(qu, qs, responses, votes);
      if (qu.context_question_ids?.length) contexts[qu.id] = contextBlocks(qu, all);
    }

    // Ekstra data for de nye spørsmålstypene
    const extras = {};
    for (const qu of qs) {
      if (!openCats.has(qu.category_id)) continue;
      const cfg = qu.config || {};
      if (qu.kind === 'vote' && cfg.polished) extras[qu.id] = { polished: qu.facilitator_text || '', polishedLabel: cfg.polished_label || 'Pusset versjon' };
      if (qu.kind === 'milestones') extras[qu.id] = { goals: goalsOf(goalVoteFor(qu, qs), responses, votes) };
      if (qu.kind === 'board') extras[qu.id] = { ...boardData(qu, all), tags: cfg.tags || [], myOwner: ownerFor(qu, s) };
      if (qu.kind === 'actioncard') extras[qu.id] = { ...actionCards(qu, all), myOwner: ownerFor(qu, s), checklist: cfg.checklist || [] };
      if (qu.kind === 'ownership') {
        const rows = ownershipRows(qu, all);
        extras[qu.id] = {
          rows,
          max: cfg.max_per_person || 2,
          rules: cfg.rules || '',
          locked: qu.locked,
          turn: all.state?.turn_name || null,
          me: s.n,
          myCount: rows.filter((r) => r.owner && r.owner === s.n).length,
        };
      }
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
    const myPair = pairOf(s.n);
    const res = json({ group: s.g, name: s.n, pair: myPair, pairMembers: myPair ? pairMembers(myPair) : [], categories, responses: mine, ballots, flow, links, contexts, numbers, extras });
    return attachVoter(res, s, voter);
  } catch (e) {
    return fail(e);
  }
}
