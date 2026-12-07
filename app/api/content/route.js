import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { loadAll } from '@/lib/load';
import { buildContent } from '@/lib/content';

export const dynamic = 'force-dynamic';

// Det deltakeren ser: kategorier, egne svar, stemmesedler, aktivt steg og data for hver spørsmålstype
export async function GET(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const voter = s.v || newVoterId();
  try {
    const all = await loadAll(db());
    return attachVoter(json(buildContent(all, s, voter)), s, voter);
  } catch (e) {
    return fail(e);
  }
}
