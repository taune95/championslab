import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { loadAll } from '@/lib/load';

export const dynamic = 'force-dynamic';

// Alt verten trenger i ett kall. Vertspanelet henter dette hvert tredje sekund.
export async function GET(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  try {
    const all = await loadAll(db());
    const categories = all.categories.map((cat) => ({
      ...cat,
      questions: all.questions.filter((x) => x.category_id === cat.id),
    }));
    return json({ ...all, categories, questions: all.questions });
  } catch (e) {
    return fail(e);
  }
}
