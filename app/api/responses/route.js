import { getSession } from '@/lib/session';
import { ownerFor, ownersOf } from '@/lib/pairs';
import { db } from '@/lib/supabase';
import { json, fail } from '@/lib/http';
import { composeAnswer } from '@/lib/flow';
import { formAnswer } from '@/lib/kinds';

export const dynamic = 'force-dynamic';

const ANSWERABLE = ['text', 'story', 'board', 'actioncard', 'form'];

// Sjekker et skjemasvar mot feltene spørsmålet definerer. Returnerer feilmelding eller null.
function checkForm(q, fields) {
  for (const f of q.config?.fields || []) {
    if (f.locked_value !== undefined) fields[f.key] = f.locked_value;
    const v = fields[f.key];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
    if (f.type === 'checklist') {
      const ok = (f.options || []).every((o) => Array.isArray(v) && v.includes(o));
      if (f.require_all !== false && !ok) return `Kryss av alle punktene i ${f.label.toLowerCase()}.`;
      continue;
    }
    if (empty) {
      if (!f.optional) return `Fyll ut ${f.label.toLowerCase()}.`;
      continue;
    }
    if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) return `${f.label} må være et tall mellom ${f.min ?? 0} og ${f.max}.`;
      fields[f.key] = String(n);
    } else if (f.max && String(v).length > f.max) return `${f.label} kan ha maks ${f.max} tegn.`;
    if (f.prefix && String(v).trim() === f.prefix.trim()) return `Fullfør setningen i ${f.label.toLowerCase()}.`;
    if (f.type === 'select' && !f.free && !(f.options || []).includes(v) && !(f.other && v === 'Annet')) return `Velg et gyldig alternativ i ${f.label.toLowerCase()}.`;
    if (f.other && v === 'Annet' && !String(fields[`${f.key}_other`] || '').trim()) return `Skriv hva «Annet» er.`;
  }
  return null;
}
const cleanFields = (f) => {
  const out = {};
  for (const [k, v] of Object.entries(f || {})) {
    if (Array.isArray(v)) out[k] = v.map((x) => String(x).slice(0, 200)).slice(0, 20);
    else if (v !== null && v !== undefined && v !== '') out[k] = String(v).slice(0, 2000);
    // Tomme felt utelates
  }
  return out;
};

// Et mål på tiltakskortene kan bare tas av ett par
async function goalTaken(sb, questionId, goalId, owner, exceptId) {
  if (!goalId) return null;
  const { data } = await sb
    .from('responses')
    .select('id, group_name')
    .eq('question_id', questionId)
    .eq('link_response_id', goalId)
    .is('merged_into', null);
  const other = (data || []).find((r) => r.group_name !== owner && r.id !== exceptId);
  return other ? other.group_name : null;
}

// Deltaker sender inn et svar
export async function POST(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const body = await req.json().catch(() => ({}));
  const questionId = Number(body.question_id);
  const fields = cleanFields(body.fields);
  const linkId = body.link_response_id ? Number(body.link_response_id) : null;
  if (!questionId) return fail('Mangler spørsmål', 400);

  try {
    const sb = db();
    const { data: q, error: qErr } = await sb
      .from('questions')
      .select('id, phase, kind, work_mode, config, locked, categories(is_open)')
      .eq('id', questionId)
      .single();
    if (qErr || !q) return fail('Fant ikke spørsmålet', 404);
    if (!q.categories?.is_open) return fail('Verten har stengt denne kategorien', 403);
    if (q.phase && q.phase !== 'answer') return fail('Svarrunden er avsluttet.', 403);
    if (q.locked) return fail('Verten har låst dette spørsmålet.', 403);
    if (q.kind && !ANSWERABLE.includes(q.kind)) return fail('Dette spørsmålet tar ikke imot svar.', 403);

    const owner = ownerFor(q, s);
    if (q.kind === 'form') {
      const problem = checkForm(q, fields);
      if (problem) return fail(problem, 400);
      const max = q.config?.max_submissions || 1;
      const { data: existing } = await sb.from('responses').select('id').eq('question_id', q.id).eq('group_name', owner).is('merged_into', null);
      if ((existing || []).length >= max) return fail(max === 1 ? 'Du har allerede sendt inn. Endre svaret i stedet.' : `Du kan sende inn maks ${max}.`, 409);
    }
    const answer = (q.kind === 'form' ? formAnswer(q, fields) : composeAnswer(q, fields, String(body.answer || '').trim())).trim() || (q.kind === 'form' ? '(tomt)' : '');
    if (!answer) return fail('Svaret er tomt', 400);
    if (answer.length > 4000) return fail('Svaret er for langt (maks 4000 tegn)', 400);

    if (q.kind === 'board' && !linkId) return fail('Velg hvilket mål kortet hører til', 400);
    if (q.kind === 'actioncard') {
      if (!linkId) return fail('Velg et mål', 400);
      const taken = await goalTaken(sb, q.id, linkId, owner);
      if (taken) return fail(`Målet er allerede tatt av ${taken}. Velg et annet.`, 409);
      const { data: mine } = await sb.from('responses').select('id').eq('question_id', q.id).eq('group_name', owner).is('merged_into', null);
      if (mine?.length) return fail('Dere har allerede et tiltakskort. Rediger det i stedet.', 409);
    }

    const { data, error } = await sb
      .from('responses')
      .insert({ question_id: questionId, group_name: owner, author: s.n || null, answer, fields, link_response_id: linkId })
      .select()
      .single();
    if (error) return fail(error);
    return json(data, 201);
  } catch (e) {
    return fail(e);
  }
}

// Deltaker oppdaterer et eget svar (brukes på tiltakskort)
export async function PUT(req) {
  const s = getSession(req);
  if (!s || s.r !== 'p') return fail('Ikke innlogget', 401);
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  if (!id) return fail('Mangler id', 400);
  try {
    const sb = db();
    const { data: r } = await sb
      .from('responses')
      .select('id, question_id, group_name, link_response_id, questions(id, kind, config, locked, phase)')
      .eq('id', id)
      .single();
    if (!r) return fail('Fant ikke svaret', 404);
    if (!ownersOf(s).includes(r.group_name)) return fail('Du kan bare endre egne svar', 403);
    const q = r.questions;
    if (q?.locked || (q?.phase && q.phase !== 'answer')) return fail('Verten har låst dette spørsmålet.', 403);
    const fields = cleanFields(body.fields);
    if (q?.kind === 'form') {
      const problem = checkForm(q, fields);
      if (problem) return fail(problem, 400);
    }
    const linkId = body.link_response_id ? Number(body.link_response_id) : r.link_response_id;
    if (q?.kind === 'actioncard' && linkId !== r.link_response_id) {
      const taken = await goalTaken(sb, q.id, linkId, r.group_name, r.id);
      if (taken) return fail(`Målet er allerede tatt av ${taken}. Velg et annet.`, 409);
    }
    const answer = (q?.kind === 'form' ? formAnswer(q, fields) : composeAnswer(q, fields, String(body.answer || '').trim())).trim() || '(tomt)';
    const { error } = await sb
      .from('responses')
      .update({ fields, answer, link_response_id: linkId, edited_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

// Deltaker kan fjerne egen gruppes svar, verten kan fjerne alle
export async function DELETE(req) {
  const s = getSession(req);
  if (!s) return fail('Ikke innlogget', 401);
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return fail('Mangler id', 400);
  try {
    const sb = db();
    if (s.r !== 'h') {
      const { data: r } = await sb.from('responses').select('id, questions(phase)').eq('id', id).single();
      if (r?.questions?.phase && r.questions.phase !== 'answer') {
        return fail('Svaret kan ikke fjernes mens tiltakene prioriteres.', 403);
      }
    }
    let query = sb.from('responses').delete().eq('id', id);
    if (s.r !== 'h') query = query.in('group_name', ownersOf(s));
    const { error } = await query;
    if (error) return fail(error);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
