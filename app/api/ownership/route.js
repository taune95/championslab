import { getSession } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Deltaker tar eller gir fra seg eierskap til et tiltak
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  if (!s.n) return fail('Logg inn med navnet ditt først', 400);
  const b = await req.json().catch(() => ({}));
  const responseId = Number(b.response_id);
  if (!responseId) return fail('Mangler tiltak', 400);
  try {
    const sb = db();
    const { data: card } = await sb.from('responses').select('id, question_id').eq('id', responseId).single();
    if (!card) return fail('Fant ikke tiltaket', 404);
    const { data: oq } = await sb
      .from('questions')
      .select('id, locked, config')
      .eq('kind', 'ownership')
      .eq('source_question_id', card.question_id)
      .maybeSingle();
    if (!oq) return fail('Eierskap er ikke åpnet for dette tiltaket', 400);
    if (oq.locked) return fail('Listen er låst.', 403);
    const { data: st } = await sb.from('workshop_state').select('turn_name').eq('id', 1).maybeSingle();
    const { data: row } = await sb.from('action_plan').select('response_id, owner').eq('response_id', responseId).maybeSingle();

    if (b.on === false) {
      if (row?.owner !== s.n) return fail('Du eier ikke dette tiltaket', 403);
      await sb.from('action_plan').upsert({ response_id: responseId, owner: null, updated_at: new Date().toISOString() });
      return json({ ok: true });
    }
    if (st?.turn_name && st.turn_name !== s.n) return fail(`Det er ${st.turn_name} sin tur nå.`, 403);
    if (row?.owner && row.owner !== s.n) return fail(`${row.owner} eier allerede dette tiltaket.`, 409);
    const max = Number(oq.config?.max_per_person || 2);
    const { data: cards } = await sb.from('responses').select('id').eq('question_id', card.question_id);
    const { data: owned } = await sb
      .from('action_plan')
      .select('response_id')
      .eq('owner', s.n)
      .in('response_id', (cards || []).map((c) => c.id));
    if ((owned || []).length >= max) return fail(`Du kan eie maks ${max} tiltak.`, 400);
    const { error } = await sb.from('action_plan').upsert({ response_id: responseId, owner: s.n, updated_at: new Date().toISOString() });
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
