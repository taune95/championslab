import { isHost } from '@/lib/session';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  return json({ participantCode: (process.env.PARTICIPANT_CODE || 'BDOADV').trim() });
}
