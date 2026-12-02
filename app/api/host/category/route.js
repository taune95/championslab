import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Åpne eller stenge en kategori for deltakerne
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  if (!id) return fail('Mangler id', 400);
  try {
    const { error } = await db().from('categories').update({ is_open: Boolean(body.is_open) }).eq('id', id);
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
