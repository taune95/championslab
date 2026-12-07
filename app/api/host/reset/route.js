import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Sletter alle svar. Brukes etter testing, før selve workshopen.
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const body = await req.json().catch(() => ({}));
  if (body.confirm !== 'SLETT') return fail('Bekreftelse mangler', 400);
  try {
    const sb = db();
    const { error } = await sb.from('responses').delete().gt('id', 0); // stemmene slettes samtidig
    if (error) return fail(error);
    const { error: e1 } = await sb.from('vote_confirmations').delete().gt('id', 0);
    if (e1) return fail(e1);
    await sb.from('workshop_kv').delete().gt('question_id', 0);
    await sb.from('workshop_state').update({ view: null, active_question_id: null, active_category_id: null }).eq('id', 1);
    const { error: e2 } = await sb.from('questions').update({ phase: 'answer', phase_changed_at: null }).gt('id', 0);
    if (e2) return fail(e2);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
