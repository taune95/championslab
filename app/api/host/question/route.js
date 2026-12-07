import { isHost } from '@/lib/session';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';

export const dynamic = 'force-dynamic';

const PHASES = ['answer', 'vote', 'result'];

// Verten styrer fasen per spørsmål: svar, prioritering eller resultat
export async function POST(req) {
  if (!isHost(req)) return fail('Kun for vert', 401);
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  if (!id) return fail('Mangler id', 400);

  try {
    const sb = db();
    if (body.resetVotes) {
      const { error } = await sb.from('votes').delete().eq('question_id', id);
      if (error) return fail(error);
      const { error: e2 } = await sb.from('vote_confirmations').delete().eq('question_id', id);
      if (e2) return fail(e2);
    }
    if ('facilitator_text' in body) {
      const { error } = await sb.from('questions').update({ facilitator_text: String(body.facilitator_text || '') }).eq('id', id);
      if (error) return fail(error);
    }
    if (body.lock_winners) {
      // Låser de N forslagene med flest stemmer og avslutter avstemmingen
      const { data: q } = await sb.from('questions').select('id, source_question_id, config').eq('id', id).single();
      const n = Number(q?.config?.lock_top || 1);
      const srcs = q.config?.sources?.length ? q.config.sources : [q.source_question_id || q.id];
      const [{ data: rsAll }, { data: vs }] = await Promise.all([
        sb.from('responses').select('id, created_at, fields').in('question_id', srcs).is('merged_into', null),
        sb.from('votes').select('response_id').eq('question_id', id),
      ]);
      const rs = (rsAll || []).filter((r) => !r.fields?.fixed);
      const count = {};
      for (const v of vs || []) count[v.response_id] = (count[v.response_id] || 0) + 1;
      const ranked = (rs || []).sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0) || String(a.created_at).localeCompare(String(b.created_at)));
      await sb.from('responses').update({ selected: false, rank: null }).in('question_id', srcs);
      for (let i = 0; i < Math.min(n, ranked.length); i++) {
        await sb.from('responses').update({ selected: true, rank: i + 1 }).eq('id', ranked[i].id);
      }
      await sb.from('questions').update({ phase: 'result', phase_changed_at: new Date().toISOString() }).eq('id', id);
    }
    if (body.lock_areas) {
      // Ett forslag per område: eneste forslag, eller det med flest stemmer
      const { data: q } = await sb.from('questions').select('id, source_question_id, config').eq('id', id).single();
      const field = q.config?.group_field || 'area';
      const textKey = q.config?.text_field || 'task';
      const [{ data: rs }, { data: vs }, { data: kvs }] = await Promise.all([
        sb.from('responses').select('id, fields, answer, created_at').eq('question_id', q.source_question_id).is('merged_into', null),
        sb.from('votes').select('response_id').eq('question_id', id),
        sb.from('workshop_kv').select('key, value').eq('question_id', id).like('key', 'area:%'),
      ]);
      const count = {};
      for (const v of vs || []) count[v.response_id] = (count[v.response_id] || 0) + 1;
      const byArea = {};
      for (const r of rs || []) (byArea[r.fields?.[field]] ||= []).push(r);
      for (const [area, list] of Object.entries(byArea)) {
        if (!area || area === 'undefined') continue;
        list.sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0) || String(a.created_at).localeCompare(String(b.created_at)));
        const prev = (kvs || []).find((x) => x.key === `area:${area}`)?.value || {};
        const w = list[0];
        await sb.from('workshop_kv').upsert({ question_id: id, key: `area:${area}`, value: { ...prev, winner_id: w.id, representative: prev.representative || w.fields?.[textKey] || w.answer } });
      }
      await sb.from('questions').update({ phase: 'result', phase_changed_at: new Date().toISOString() }).eq('id', id);
    }
    if ('locked' in body) {
      const lock = Boolean(body.locked);
      await sb.from('questions').update({ locked: lock }).eq('id', id);
      const { data: q } = await sb.from('questions').select('kind, source_question_id').eq('id', id).single();
      if (q?.kind === 'ownership' && q.source_question_id) {
        const { data: cards } = await sb.from('responses').select('id').eq('question_id', q.source_question_id).is('merged_into', null);
        const { data: plan } = await sb.from('action_plan').select('response_id, owner').in('response_id', (cards || []).map((c) => c.id));
        for (const c of cards || []) {
          const p = (plan || []).find((x) => x.response_id === c.id);
          const status = lock ? (p?.owner ? 'active' : 'parked') : null;
          await sb.from('action_plan').upsert({ response_id: c.id, status, updated_at: new Date().toISOString() });
        }
      }
    }
    if (body.work_mode) {
      if (!['individual', 'pair'].includes(body.work_mode)) return fail('Ukjent arbeidsform', 400);
      const { error } = await sb.from('questions').update({ work_mode: body.work_mode }).eq('id', id);
      if (error) return fail(error);
    }
    if (body.phase) {
      if (!PHASES.includes(body.phase)) return fail('Ukjent fase', 400);
      const { data: q, error } = await sb
        .from('questions')
        .update({ phase: body.phase, phase_changed_at: new Date().toISOString() })
        .eq('id', id)
        .select('category_id')
        .single();
      if (error) return fail(error);
      // Deltakerne må se kategorien for å kunne prioritere
      if (body.phase !== 'answer' && q?.category_id) {
        await sb.from('categories').update({ is_open: true }).eq('id', q.category_id);
      }
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
