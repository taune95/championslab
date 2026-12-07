import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { WORKSHOP } from '@/lib/config';
import { voterKey } from '@/lib/pairs';

export const dynamic = 'force-dynamic';

// Deltaker trykker på et tiltak: stemmen legges til, eller fjernes hvis den finnes
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const personId = s.v || newVoterId();
  let voter = personId;
  const body = await req.json().catch(() => ({}));
  const responseId = Number(body.response_id);
  const askedQuestion = body.question_id ? Number(body.question_id) : null;
  if (!responseId) return fail('Mangler tiltak', 400);

  try {
    const sb = db();
    const { data: r, error: rErr } = await sb
      .from('responses')
      .select('id, question_id, merged_into')
      .eq('id', responseId)
      .single();
    if (rErr || !r || r.merged_into) return fail('Fant ikke tiltaket. Det kan være slettet eller slått sammen av verten.', 404);
    const voteQuestionId = askedQuestion || r.question_id;
    const { data: vq } = await sb
      .from('questions')
      .select('id, kind, phase, source_question_id, votes_per_person, work_mode, config')
      .eq('id', voteQuestionId)
      .single();
    if (!vq) return fail('Fant ikke spørsmålet', 404);
    const sources = vq.config?.sources?.length ? vq.config.sources : [vq.source_question_id || vq.id];
    if (!sources.includes(r.question_id)) return fail('Forslaget hører ikke til denne avstemmingen', 400);
    if (vq.phase !== 'vote') return fail('Prioriteringen er avsluttet.', 403);
    voter = voterKey(vq, s, personId);
    r.question_id = vq.id; // stemmen registreres på avstemmingsspørsmålet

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
    if (vq.kind === 'areaboard' && !existing) {
      // Én stemme per område: bytt ut en eventuell stemme på et annet forslag i samme område
      const field = vq.config?.group_field || 'area';
      const ids = mine.map((v) => v.response_id);
      const { data: rows } = ids.length ? await sb.from('responses').select('id, fields').in('id', [...ids, responseId]) : { data: [] };
      const { data: me } = await sb.from('responses').select('fields').eq('id', responseId).single();
      const area = me?.fields?.[field];
      const same = (rows || []).filter((x) => x.id !== responseId && x.fields?.[field] === area).map((x) => x.id);
      if (same.length) await sb.from('votes').delete().eq('question_id', vq.id).eq('voter_id', voter).in('response_id', same);
      const { error } = await sb.from('votes').insert({ response_id: responseId, question_id: vq.id, voter_id: voter, group_name: s.g });
      if (error && error.code !== '23505') return fail(error);
      const { data: now } = await sb.from('votes').select('response_id').eq('question_id', vq.id).eq('voter_id', voter);
      return attachVoter(json({ myVotes: (now || []).map((v) => v.response_id) }), s, personId);
    }
    if (existing) {
      const { error } = await sb.from('votes').delete().eq('id', existing.id);
      if (error) return fail(error);
    } else {
      const { count } = await sb
        .from('responses')
        .select('id', { count: 'exact', head: true })
        .in('question_id', sources)
        .is('merged_into', null);
      const limit = Math.min(vq.votes_per_person || WORKSHOP.votesPerPerson || 3, count || 0);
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
    return attachVoter(res, s, personId);
  } catch (e) {
    return fail(e);
  }
}
