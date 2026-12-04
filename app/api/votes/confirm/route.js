import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { voterKey } from '@/lib/pairs';

export const dynamic = 'force-dynamic';

// Deltaker bekrefter at valgene er ferdige (confirmed: true), eller vil endre dem (confirmed: false)
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const personId = s.v || newVoterId();
  let voter = personId;
  const body = await req.json().catch(() => ({}));
  const questionId = Number(body.question_id);
  if (!questionId) return fail('Mangler spørsmål', 400);

  try {
    const sb = db();
    const { data: q } = await sb.from('questions').select('id, phase, work_mode').eq('id', questionId).single();
    if (!q) return fail('Fant ikke spørsmålet', 404);
    if (q.phase !== 'vote') return fail('Prioriteringen er avsluttet.', 403);
    voter = voterKey(q, s, personId);

    if (body.confirmed) {
      const { count } = await sb
        .from('votes')
        .select('id', { count: 'exact', head: true })
        .eq('question_id', questionId)
        .eq('voter_id', voter);
      if (!count) return fail('Velg minst ett tiltak før du bekrefter.', 400);
      const { error } = await sb.from('vote_confirmations').insert({ question_id: questionId, voter_id: voter });
      if (error && error.code !== '23505') return fail(error); // 23505 = allerede bekreftet
    } else {
      const { error } = await sb
        .from('vote_confirmations')
        .delete()
        .eq('question_id', questionId)
        .eq('voter_id', voter);
      if (error) return fail(error);
    }
    const res = json({ confirmed: Boolean(body.confirmed) });
    return attachVoter(res, s, personId);
  } catch (e) {
    return fail(e);
  }
}
