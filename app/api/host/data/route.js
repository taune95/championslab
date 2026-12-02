import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Alt verten trenger i ett kall. Vertspanelet henter dette hvert tredje sekund.
export async function GET(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  try {
    const sb = db();
    const [c, q, r, v, k] = await Promise.all([
      sb.from('categories').select('*').order('sort_order').order('id'),
      sb.from('questions').select('*').order('sort_order').order('id'),
      sb.from('responses').select('*').order('created_at'),
      sb.from('votes').select('response_id,question_id,voter_id'),
      sb.from('vote_confirmations').select('question_id,voter_id'),
    ]);
    const err = c.error || q.error || r.error || v.error || k.error;
    if (err) return fail(err);
    const categories = c.data.map((cat) => ({
      ...cat,
      questions: q.data.filter((x) => x.category_id === cat.id),
    }));
    return json({ categories, responses: r.data, votes: v.data, confirmations: k.data });
  } catch (e) {
    return fail(e);
  }
}
