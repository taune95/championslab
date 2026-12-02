import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Verten bestemmer hvilket steg alle deltakerne følger.
// view: 'question' (med question_id), 'summary' (med category_id), 'final', eller null for fri navigering.
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const body = await req.json().catch(() => ({}));
  const view = body.view || null;
  if (view && !['question', 'summary', 'final'].includes(view)) return fail('Ukjent visning', 400);
  try {
    const sb = db();
    let categoryId = body.category_id ? Number(body.category_id) : null;
    const questionId = view === 'question' ? Number(body.question_id) : null;
    if (view === 'question') {
      const { data: q } = await sb.from('questions').select('id, category_id').eq('id', questionId).single();
      if (!q) return fail('Fant ikke spørsmålet', 404);
      categoryId = q.category_id;
    }
    if (categoryId) await sb.from('categories').update({ is_open: true }).eq('id', categoryId);
    const { error } = await sb.from('workshop_state').upsert({
      id: 1,
      view,
      active_question_id: questionId,
      active_category_id: view ? categoryId : null,
      updated_at: new Date().toISOString(),
    });
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
