import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

const FIELDS = ['owner', 'owner_confirmed', 'contributors', 'first_step', 'due_date', 'outcome', 'status'];

// Verten fyller ut eller endrer en rad i handlingsplanen, eller fjerner en frivillig
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const b = await req.json().catch(() => ({}));
  const sb = db();
  try {
    if (b.remove_volunteer) {
      const { error } = await sb.from('plan_volunteers').delete().eq('id', Number(b.remove_volunteer));
      if (error) return fail(error);
      return json({ ok: true });
    }
    const id = Number(b.response_id);
    if (!id) return fail('Mangler oppgave', 400);
    const row = { response_id: id, updated_at: new Date().toISOString() };
    for (const f of FIELDS) {
      if (f in b) row[f] = f === 'owner_confirmed' ? Boolean(b[f]) : b[f] === '' ? null : b[f];
    }
    const { error } = await sb.from('action_plan').upsert(row);
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
