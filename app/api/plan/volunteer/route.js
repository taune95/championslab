import { getSession, newVoterId, attachVoter } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Deltaker melder seg som ansvarlig eller bidragsyter på en oppgave (eller trekker seg)
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const voter = s.v || newVoterId();
  const b = await req.json().catch(() => ({}));
  const responseId = Number(b.response_id);
  const role = b.role === 'owner' ? 'owner' : 'contributor';
  const name = String(b.name || s.n || '').trim().slice(0, 60);
  if (!responseId) return fail('Mangler oppgave', 400);
  try {
    const sb = db();
    if (b.on === false) {
      const { error } = await sb
        .from('plan_volunteers')
        .delete()
        .eq('response_id', responseId)
        .eq('voter_id', voter)
        .eq('role', role);
      if (error) return fail(error);
    } else {
      if (!name) return fail('Skriv navnet ditt først', 400);
      const { error } = await sb
        .from('plan_volunteers')
        .insert({ response_id: responseId, voter_id: voter, name, role, group_name: s.g });
      if (error && error.code !== '23505') return fail(error);
    }
    return attachVoter(json({ ok: true }), s, voter);
  } catch (e) {
    return fail(e);
  }
}
