import { getSession } from '@/lib/session';
import { ownerFor, ownersOf } from '@/lib/pairs';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Deltaker sender inn et svar
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const body = await req.json().catch(() => ({}));
  const questionId = Number(body.question_id);
  const answer = String(body.answer || '').trim();
  const linkId = body.link_response_id ? Number(body.link_response_id) : null;
  if (!questionId) return fail('Mangler spørsmål', 400);
  if (!answer) return fail('Svaret er tomt', 400);
  if (answer.length > 4000) return fail('Svaret er for langt (maks 4000 tegn)', 400);

  try {
    const sb = db();
    const { data: q, error: qErr } = await sb
      .from('questions')
      .select('id, phase, kind, work_mode, categories(is_open)')
      .eq('id', questionId)
      .single();
    if (qErr || !q) return fail('Fant ikke spørsmålet', 404);
    if (!q.categories?.is_open) return fail('Verten har stengt denne kategorien', 403);
    if (q.phase && q.phase !== 'answer') return fail('Svarrunden er avsluttet. Nå prioriterer vi tiltakene.', 403);
    if (q.kind && q.kind !== 'text') return fail('Dette spørsmålet tar ikke imot fritekstsvar.', 403);

    const { data, error } = await sb
      .from('responses')
      .insert({ question_id: questionId, group_name: ownerFor(q, s), author: s.n || null, answer, link_response_id: linkId })
      .select()
      .single();
    if (error) return fail(error);
    return json(data, 201);
  } catch (e) {
    return fail(e);
  }
}

// Deltaker kan fjerne egen gruppes svar, verten kan fjerne alle
export async function DELETE(req) {
  const s = getSession(req);
  if (!s) return fail('Ikke innlogget', 401);
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return fail('Mangler id', 400);
  try {
    const sb = db();
    if (s.r !== 'h') {
      const { data: r } = await sb.from('responses').select('id, questions(phase)').eq('id', id).single();
      if (r?.questions?.phase && r.questions.phase !== 'answer') {
        return fail('Svaret kan ikke fjernes mens tiltakene prioriteres.', 403);
      }
    }
    let query = sb.from('responses').delete().eq('id', id);
    if (s.r !== 'h') query = query.in('group_name', ownersOf(s));
    const { error } = await query;
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
