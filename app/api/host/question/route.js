import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

const PHASES = ['answer', 'vote', 'result'];

// Verten styrer fasen per spørsmål: svar, prioritering eller resultat
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  if (!id) return fail('Mangler id', 400);

  try {
    const sb = db();
    if (body.resetVotes) {
      const { error } = await sb.from('votes').delete().eq('question_id', id);
      if (error) return fail(error);
      const { error: e2 } = await sb.from('vote_confirmations').delete().eq('question_id', id);
      if (e2) return fail(e2);
    }
    if (body.work_mode) {
      if (!['individual', 'pair'].includes(body.work_mode)) return fail('Ukjent arbeidsform', 400);
      const { error } = await sb.from('questions').update({ work_mode: body.work_mode }).eq('id', id);
      if (error) return fail(error);
    }
    if (body.phase) {
      if (!PHASES.includes(body.phase)) return fail('Ukjent fase', 400);
      const { data: q, error } = await sb
        .from('questions')
        .update({ phase: body.phase, phase_changed_at: new Date().toISOString() })
        .eq('id', id)
        .select('category_id')
        .single();
      if (error) return fail(error);
      // Deltakerne må se kategorien for å kunne prioritere
      if (body.phase !== 'answer' && q?.category_id) {
        await sb.from('categories').update({ is_open: true }).eq('id', q.category_id);
      }
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
