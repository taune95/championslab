import { getSession } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Deltaker velger selv område blant de prioriterte (før verten låser)
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p' || !s.n) return fail('Logg inn med navnet ditt først', 401);
  const b = await req.json().catch(() => ({}));
  const qid = Number(b.question_id);
  const area = String(b.area || '');
  try {
    const sb = db();
    const { data: q } = await sb.from('questions').select('id, kind, locked, config, source_question_id').eq('id', qid).single();
    if (!q || q.kind !== 'areaboard') return fail('Fant ikke områdetavlen', 404);
    if (q.locked) return fail('Områdene er låst.', 403);
    if (b.response_id) {
      // Deltakeren velger en arbeidsoppgave fra oversikten
      const { data: r } = await sb.from('responses').select('id, question_id, fields, answer').eq('id', Number(b.response_id)).single();
      if (!r || r.question_id !== q.source_question_id) return fail('Fant ikke arbeidsoppgaven', 404);
      const field = q.config?.group_field || 'area';
      const value = { area: r.fields?.[field] || '', task_id: r.id, task: r.fields?.[q.config?.text_field || 'task'] || r.answer, self: true };
      const { error } = await sb.from('workshop_kv').upsert({ question_id: qid, key: `person:${s.n}`, value, updated_at: new Date().toISOString() });
      if (error) return fail(error);
      return json({ ok: true });
    }
    const { data: info } = await sb.from('workshop_kv').select('value').eq('question_id', qid).eq('key', `area:${area}`).maybeSingle();
    if (!info?.value?.prioritized) return fail('Velg et av de prioriterte områdene.', 400);
    const { error } = await sb.from('workshop_kv').upsert({ question_id: qid, key: `person:${s.n}`, value: { area, self: true }, updated_at: new Date().toISOString() });
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
