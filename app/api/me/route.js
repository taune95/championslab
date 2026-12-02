import { getSession } from '@/lib/session';
import { json } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const s = getSession(req);
  if (!s) return json({ role: null });
  return json({ role: s.r === 'h' ? 'host' : 'participant', group: s.g || null, name: s.n || null });
}
