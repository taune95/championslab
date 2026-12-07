import { getSession } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

const clip = (v, n) => String(v ?? '').slice(0, n);
const isDate = (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(String(v));

// Deltakerne fyller ut 30-dagersplanen sammen
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const b = await req.json().catch(() => ({}));
  const qid = Number(b.question_id);
  const key = String(b.key || '');
  const v = b.value || {};
  try {
    const sb = db();
    const { data: q } = await sb.from('questions').select('id, kind, locked, config').eq('id', qid).single();
    if (!q || q.kind !== 'plan30') return fail('Fant ikke planen', 404);
    if (q.locked) return fail('Planen er låst.', 403);
    if (!q.config?.participant_edit) return fail('Bare fasilitator kan fylle ut planen.', 403);
    let value;
    if (/^exp:row\d+$/.test(key)) {
      if (!isDate(v.due)) return fail('Ugyldig dato', 400);
      value = { title: clip(v.title, 80), owner: clip(v.owner, 60), deliverable: clip(v.deliverable, 120), due: v.due || '' };
    } else if (key === 'meta') {
      if (!isDate(v.next_meeting) || !isDate(v.demo)) return fail('Ugyldig dato', 400);
      value = { next_meeting: v.next_meeting || '', demo: v.demo || '', share: clip(v.share, 200) };
    } else return fail('Ukjent felt', 400);
    const { error } = await sb.from('workshop_kv').upsert({ question_id: qid, key, value, updated_at: new Date().toISOString() });
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
