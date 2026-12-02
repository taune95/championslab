import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { WORKSHOP } from '@/lib/config';

export const dynamic = 'force-dynamic';

// Det deltakeren ser: alle kategorier (lukkede uten spørsmål), egen gruppes svar,
// og alle tiltak på spørsmål som prioriteres eller har resultat.
export async function GET(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const voter = s.v || newVoterId();
  try {
    const sb = db();
    const [c, q, r] = await Promise.all([
      sb.from('categories').select('id,title,description,sort_order,is_open').order('sort_order').order('id'),
      sb.from('questions').select('id,category_id,text,help_text,sort_order,phase').order('sort_order').order('id'),
      sb.from('responses').select('id,question_id,author,answer,created_at').eq('group_name', s.g).order('created_at'),
    ]);
    const err = c.error || q.error || r.error;
    if (err) return fail(err);

    const openCats = new Set(c.data.filter((x) => x.is_open).map((x) => x.id));
    const active = q.data.filter((x) => x.phase && x.phase !== 'answer' && openCats.has(x.category_id));

    const ballots = {};
    if (active.length) {
      const ids = active.map((x) => x.id);
      const [all, votes, confs] = await Promise.all([
        sb.from('responses').select('id,question_id,group_name,answer,created_at').in('question_id', ids).order('created_at'),
        sb.from('votes').select('response_id,question_id,voter_id').in('question_id', ids),
        sb.from('vote_confirmations').select('question_id').in('question_id', ids).eq('voter_id', voter),
      ]);
      if (all.error || votes.error || confs.error) return fail(all.error || votes.error || confs.error);
      const confirmedQ = new Set(confs.data.map((x) => x.question_id));
      const order = (g) => (WORKSHOP.groups.indexOf(g) + 1 || 999);

      for (const qu of active) {
        const qVotes = votes.data.filter((v) => v.question_id === qu.id);
        let options = all.data
          .filter((x) => x.question_id === qu.id)
          .sort((a, b) => order(a.group_name) - order(b.group_name) || a.created_at.localeCompare(b.created_at))
          .map((x) => ({ id: x.id, group_name: x.group_name, answer: x.answer }));
        const ballot = {
          phase: qu.phase,
          limit: Math.min(WORKSHOP.votesPerPerson || 3, options.length),
          myVotes: qVotes.filter((v) => v.voter_id === voter).map((v) => v.response_id),
          confirmed: confirmedQ.has(qu.id),
        };
        if (qu.phase === 'result') {
          options = options
            .map((o) => ({ ...o, votes: qVotes.filter((v) => v.response_id === o.id).length }))
            .sort((a, b) => b.votes - a.votes);
          ballot.voters = new Set(qVotes.map((v) => v.voter_id)).size;
        }
        ballot.options = options;
        ballots[qu.id] = ballot;
      }
    }

    const categories = c.data.map((cat) => {
      const qs = q.data.filter((x) => x.category_id === cat.id);
      return { ...cat, questionCount: qs.length, questions: cat.is_open ? qs : [] };
    });
    const res = json({ group: s.g, name: s.n, categories, responses: r.data, ballots });
    return attachVoter(res, s, voter);
  } catch (e) {
    return fail(e);
  }
}
