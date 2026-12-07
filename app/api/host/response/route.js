import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Vertens verktøy for svar: redigere, slå sammen, koble, velge ut og bekrefte
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const now = new Date().toISOString();
  try {
    if (b.action === 'edit') {
      const text = String(b.text || '').trim();
      if (!text) return fail('Teksten er tom', 400);
      const { error } = await sb.from('responses').update({ answer: text, edited_at: now }).eq('id', Number(b.id));
      if (error) return fail(error);
    } else if (b.action === 'merge') {
      const ids = (b.ids || []).map(Number).filter(Boolean);
      const text = String(b.text || '').trim();
      if (ids.length < 2) return fail('Velg minst to svar', 400);
      if (!text) return fail('Teksten er tom', 400);
      const [target, ...rest] = ids;
      const { error: e1 } = await sb.from('responses').update({ answer: text, edited_at: now, merged_into: null }).eq('id', target);
      if (e1) return fail(e1);
      const { error: e2 } = await sb.from('responses').update({ merged_into: target }).in('id', rest);
      if (e2) return fail(e2);
      // Svar som pekte på de sammenslåtte, peker nå på det samlede svaret
      await sb.from('responses').update({ link_response_id: target }).in('link_response_id', rest);
    } else if (b.action === 'unmerge') {
      const { error } = await sb.from('responses').update({ merged_into: null }).eq('merged_into', Number(b.id));
      if (error) return fail(error);
    } else if (b.action === 'link') {
      const { error } = await sb
        .from('responses')
        .update({ link_response_id: b.link_id ? Number(b.link_id) : null })
        .eq('id', Number(b.id));
      if (error) return fail(error);
    } else if (b.action === 'select') {
      const { error } = await sb.from('responses').update({ selected: Boolean(b.value) }).eq('id', Number(b.id));
      if (error) return fail(error);
    } else if (b.action === 'confirm') {
      const { error } = await sb.from('responses').update({ confirmed: Boolean(b.value) }).eq('id', Number(b.id));
      if (error) return fail(error);
    } else if (b.action === 'milestone') {
      const { error } = await sb.from('responses').update({ milestone: String(b.text || '') }).eq('id', Number(b.id));
      if (error) return fail(error);
    } else if (b.action === 'cluster') {
      const ids = (b.ids || []).map(Number).filter(Boolean);
      const name = String(b.name || '').trim().slice(0, 120);
      if (!ids.length || !name) return fail('Velg kort og skriv et navn', 400);
      const { error } = await sb.from('responses').update({ cluster: name }).in('id', ids);
      if (error) return fail(error);
    } else if (b.action === 'uncluster') {
      const { error } = await sb.from('responses').update({ cluster: null }).eq('id', Number(b.id));
      if (error) return fail(error);
    } else {
      return fail('Ukjent handling', 400);
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
