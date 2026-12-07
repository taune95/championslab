import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Verten lagrer verdier for tavler, områder og 30-dagersplanen. value: null sletter nøkkelen.
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const b = await req.json().catch(() => ({}));
  const qid = Number(b.question_id);
  const entries = Array.isArray(b.entries) ? b.entries : [{ key: b.key, value: b.value }];
  if (!qid || !entries.length) return fail('Mangler data', 400);
  try {
    const sb = db();
    for (const e of entries) {
      const key = String(e.key || '').slice(0, 300);
      if (!key) continue;
      if (e.value === null || e.value === undefined) {
        await sb.from('workshop_kv').delete().eq('question_id', qid).eq('key', key);
      } else {
        const { error } = await sb.from('workshop_kv').upsert({ question_id: qid, key, value: e.value, updated_at: new Date().toISOString() });
        if (error) return fail(error);
      }
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
