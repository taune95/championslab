// Henter alt fra databasen i ett kall. Brukes av serverdelen.
const byOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id;

export async function loadAll(sb) {
  const [c, q, r, v, k, p, pv, s, kv] = await Promise.all([
    sb.from('categories').select('*'),
    sb.from('questions').select('*'),
    sb.from('responses').select('*').order('created_at'),
    sb.from('votes').select('response_id,question_id,voter_id'),
    sb.from('vote_confirmations').select('question_id,voter_id'),
    sb.from('action_plan').select('*'),
    sb.from('plan_volunteers').select('*').order('created_at'),
    sb.from('workshop_state').select('*').eq('id', 1).maybeSingle(),
    sb.from('workshop_kv').select('question_id,key,value'),
  ]);
  const err = c.error || q.error || r.error || v.error || k.error || p.error || pv.error || s.error || kv.error;
  if (err) throw new Error(err.message);
  return {
    categories: c.data.map((x) => ({ ...x, config: x.config || {} })).sort(byOrder),
    questions: q.data.map((x) => ({ ...x, kind: x.kind || 'text', config: x.config || {}, context_question_ids: x.context_question_ids || [] })).sort(byOrder),
    responses: r.data,
    votes: v.data,
    confirmations: k.data,
    plan: p.data,
    volunteers: pv.data,
    state: s.data || { id: 1, view: null },
    kv: kv.data || [],
  };
}
