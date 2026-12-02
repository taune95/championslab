import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { WORKSHOP } from '@/lib/config';

export const dynamic = 'force-dynamic';

// Deltaker trykker på et tiltak: stemmen legges til, eller fjernes hvis den finnes
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const voter = s.v || newVoterId();
  const body = await req.json().catch(() => ({}));
  const responseId = Number(body.response_id);
  if (!responseId) return fail('Mangler tiltak', 400);

  try {
    const sb = db();
    const { data: r, error: rErr } = await sb
      .from('responses')
      .select('id, question_id, questions(phase)')
      .eq('id', responseId)
      .single();
    if (rErr || !r) return fail('Fant ikke tiltaket. Det kan være slettet av verten.', 404);
    if (r.questions?.phase !== 'vote') return fail('Prioriteringen er avsluttet.', 403);

    const { data: conf } = await sb
      .from('vote_confirmations')
      .select('id')
      .eq('question_id', r.question_id)
      .eq('voter_id', voter);
    if (conf?.length) return fail('Du har bekreftet valgene dine. Trykk «Endre valgene» for å gjøre endringer.', 403);

    const { data: mine, error: mErr } = await sb
      .from('votes')
      .select('id,response_id')
      .eq('question_id', r.question_id)
      .eq('voter_id', voter);
    if (mErr) return fail(mErr);

    const existing = mine.find((v) => v.response_id === responseId);
    if (existing) {
      const { error } = await sb.from('votes').delete().eq('id', existing.id);
      if (error) return fail(error);
    } else {
      const { count } = await sb
        .from('responses')
        .select('id', { count: 'exact', head: true })
        .eq('question_id', r.question_id);
      const limit = Math.min(WORKSHOP.votesPerPerson || 3, count || 0);
      if (mine.length >= limit) {
        return fail(`Du har brukt alle ${limit} valgene. Fjern ett for å velge et nytt.`, 400);
      }
      const { error } = await sb
        .from('votes')
        .insert({ response_id: responseId, question_id: r.question_id, voter_id: voter, group_name: s.g });
      if (error && error.code !== '23505') return fail(error); // 23505 = stemmen fantes allerede
    }

    const { data: now } = await sb
      .from('votes')
      .select('response_id')
      .eq('question_id', r.question_id)
      .eq('voter_id', voter);
    const res = json({ myVotes: (now || []).map((v) => v.response_id) });
    return attachVoter(res, s, voter);
  } catch (e) {
    return fail(e);
  }
}
