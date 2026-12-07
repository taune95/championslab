'use client';

import { useEffect, useState } from 'react';
import { WORKSHOP } from '@/lib/config';
import { fmtDue } from '@/lib/flow';
import { cardFields } from '@/lib/kinds';

// Deltakervisninger og felles visninger for modulene

async function send(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Noe gikk galt. Prøv igjen.');
  return d;
}

export function StepBadge({ question }) {
  const c = question.config || {};
  if (c.steps?.length)
    return (
      <ul className="step-list">
        {c.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    );
  if (!c.step) return null;
  return (
    <p className="step-badge">
      Steg {c.step.n} · {c.step.mode} · {c.step.minutes} min
    </p>
  );
}

export function CategoryRef({ category }) {
  const c = category?.config || {};
  if (!c.result && !c.reference) return null;
  return (
    <div className="cat-ref">
      {c.minutes && <p className="cat-ref-min">{c.minutes}</p>}
      {c.result && (
        <p>
          <strong>Resultat:</strong> {c.result}
        </p>
      )}
      {c.reference && <p className="cat-ref-card">«{c.reference}»</p>}
    </div>
  );
}

export function PinnedBanner({ pinned, category }) {
  if (!pinned?.text || !category || (category.sort_order ?? 0) <= pinned.after) return null;
  return (
    <div className="pinned">
      <p className="pinned-label">{pinned.label}</p>
      <p className="pinned-text">{pinned.text}</p>
    </div>
  );
}

export function Blocks({ blocks }) {
  return (
    <dl className="blocks">
      {blocks.map((b, i) => (
        <div key={i} className="block">
          {b.label && <dt>{b.label}</dt>}
          <dd>{b.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const counter = (v, max) => (max ? <span className={`counter${String(v || '').length > max ? ' over' : ''}`}>{String(v || '').length}/{max}</span> : null);

function Field({ f, value, other, onChange, onOther, options }) {
  const locked = f.locked_value !== undefined;
  const [own, setOwn] = useState(false);
  if (f.type === 'checklist') {
    const list = Array.isArray(value) ? value : [];
    return (
      <fieldset className="checklist">
        <legend>{f.label}</legend>
        {(f.options || []).map((o) => (
          <label key={o} className="check">
            <input type="checkbox" checked={list.includes(o)} onChange={(e) => onChange(e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />
            {o}
          </label>
        ))}
      </fieldset>
    );
  }
  const head = (
    <span className="field-head">
      <span>{f.label}</span>
      {counter(value, f.max)}
    </span>
  );
  if (locked)
    return (
      <label className="field">
        {head}
        <input value={f.locked_value} disabled />
      </label>
    );
  if (f.type === 'select')
    return (
      <label className="field">
        {head}
        {f.help && <span className="muted field-help">{f.help}</span>}
        <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Velg ...</option>
          {(f.options || []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          {f.other && <option value="Annet">Annet</option>}
        </select>
        {f.other && value === 'Annet' && <input placeholder="Skriv hvilket område" value={other || ''} maxLength={80} onChange={(e) => onOther(e.target.value)} />}
      </label>
    );
  if (f.type === 'combo') {
    const opts = options || [];
    const useList = opts.length > 0 && !own && (!value || opts.includes(value));
    return (
      <label className="field">
        {head}
        {f.help && <span className="muted field-help">{f.help}</span>}
        {useList ? (
          <select
            value={value || ''}
            onChange={(e) => {
              if (e.target.value === '__own') {
                setOwn(true);
                onChange('');
              } else onChange(e.target.value);
            }}
          >
            <option value="">Velg fra ditt område ...</option>
            {opts.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            <option value="__own">Skriv selv ...</option>
          </select>
        ) : (
          <textarea rows={2} value={value || ''} placeholder={f.placeholder || ''} onChange={(e) => onChange(e.target.value)} />
        )}
        {opts.length > 0 && !useList && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setOwn(false);
              onChange('');
            }}
          >
            Velg fra listen i stedet
          </button>
        )}
      </label>
    );
  }
  return (
    <label className="field">
      {head}
      {f.help && <span className="muted field-help">{f.help}</span>}
      {f.type === 'number' ? (
        <input type="number" inputMode="numeric" min={f.min} max={f.max} value={value || ''} onChange={(e) => onChange(e.target.value)} />
      ) : f.type === 'date' ? (
        <input type="date" value={value || ''} onChange={(e) => onChange(e.target.value)} />
      ) : f.type === 'text' ? (
        <input value={value || ''} placeholder={f.placeholder || ''} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <textarea rows={3} value={value || ''} placeholder={f.placeholder || ''} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function invalid(defs, vals) {
  for (const f of defs) {
    const v = f.locked_value !== undefined ? f.locked_value : vals[f.key];
    if (f.type === 'checklist') {
      if (!(f.options || []).every((o) => Array.isArray(v) && v.includes(o))) return `Kryss av alle punktene i ${f.label.toLowerCase()}.`;
      continue;
    }
    const empty = v === undefined || v === null || String(v).trim() === '';
    if (empty && !f.optional) return `Fyll ut «${f.label}».`;
    if (f.max && f.type !== 'number' && String(v || '').length > f.max) return `«${f.label}» har for mange tegn.`;
    if (f.type === 'number' && !empty && (Number(v) < (f.min ?? 0) || Number(v) > f.max)) return `«${f.label}» må være mellom ${f.min ?? 0} og ${f.max}.`;
    if (f.prefix && String(v || '').trim() === f.prefix.trim()) return `Fullfør setningen i «${f.label}».`;
    if (f.other && v === 'Annet' && !String(vals[`${f.key}_other`] || '').trim()) return 'Skriv hva «Annet» er.';
  }
  return null;
}

const initial = (defs) => Object.fromEntries(defs.filter((f) => f.prefix).map((f) => [f.key, f.prefix]));

// Skjema: felt, grenser, eget svar som kan endres, og parets svar
export function FormCard({ index, question, responses, extras, onChange, modeNote }) {
  const c = question.config || {};
  const defs = c.fields || [];
  const max = c.max_submissions || 1;
  const mine = responses.filter((r) => !extras?.owner || r.group_name === extras.owner);
  const editing = max === 1 ? mine[0] : null;
  const [vals, setVals] = useState(editing ? editing.fields : { ...initial(defs), ...(extras?.prefill?.task ? { task: extras.prefill.task } : {}) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (editing) setVals(editing.fields || {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);
  useEffect(() => {
    if (!editing && extras?.prefill?.task && !vals.task) setVals((v) => ({ ...v, task: extras.prefill.task }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extras?.prefill?.task]);

  const problem = invalid(defs, vals);
  const canAdd = max > 1 ? mine.length < max : true;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing) await send('PUT', '/api/responses', { id: editing.id, fields: vals });
      else await send('POST', '/api/responses', { question_id: question.id, fields: vals });
      if (!editing) setVals(initial(defs));
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    if (!confirm('Vil du fjerne dette svaret?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
    onChange();
  }

  const pairSrc = extras?.pairSource;
  return (
    <section className="question" id={`q-${question.id}`}>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2>{question.text}</h2>
      <StepBadge question={question} />
      {question.help_text && <p className="muted">{question.help_text}</p>}
      {defs.length > 0 && modeNote}
      {c.optional && defs.length > 0 && <p className="muted small-note">Valgfritt.</p>}

      {extras?.pairAnswers && (
        <div className="pair-view">
          <p className="q-index">Svarene i paret</p>
          {!extras.pairAnswers.length && <p className="muted">Ingen svar ennå.</p>}
          {extras.pairAnswers.map((r) => (
            <div key={r.id} className="pair-answer">
              <p className="answer-meta">{r.author}</p>
              {pairSrc ? <Blocks blocks={cardFields(pairSrc, r)} /> : <p>{r.answer}</p>}
            </div>
          ))}
        </div>
      )}

      {extras?.area && (
        <p className="muted small-note">
          {extras.area.chosen
            ? `Din arbeidsoppgave: ${extras.area.chosen}.`
            : extras.area.area
              ? `Ditt område: ${extras.area.area}.`
              : 'Du har ikke valgt arbeidsoppgave ennå. Du kan skrive den selv.'}
        </p>
      )}

      {defs.length > 0 && canAdd && (
        <form onSubmit={submit} className="fields-form">
          {defs.map((f) => (
            <Field
              key={f.key}
              f={f}
              value={vals[f.key]}
              other={vals[`${f.key}_other`]}
              options={f.type === 'combo' ? extras?.area?.options : undefined}
              onChange={(v) => setVals({ ...vals, [f.key]: v })}
              onOther={(v) => setVals({ ...vals, [`${f.key}_other`]: v })}
            />
          ))}
          {error && <p className="error">{error}</p>}
          <div className="q-actions">
            <button className="btn btn-primary" disabled={busy || Boolean(problem)}>
              {busy ? 'Sender ...' : editing ? 'Lagre endringer' : 'Send inn'}
            </button>
            {saved && <span className="ok">{editing ? 'Lagret' : 'Sendt'}</span>}
          </div>
          {problem && <p className="muted small-note">{problem}</p>}
        </form>
      )}

      {max > 1 && mine.length > 0 && (
        <div className="my-answers">
          <p className="q-index">
            Dine forslag ({mine.length} av {max})
          </p>
          <ul>
            {mine.map((r) => (
              <li key={r.id}>
                <Blocks blocks={cardFields(question, r)} />
                <span className="answer-meta">
                  <button className="link-btn" onClick={() => remove(r.id)}>
                    Fjern
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function PresentCard({ card, big = false }) {
  if (!card) return null;
  return (
    <article className={`present-card${big ? ' big' : ''}`}>
      <p className="present-title">{card.title}</p>
      {card.note && <p className="answer-meta">{card.note}</p>}
      <Blocks blocks={card.blocks} />
    </article>
  );
}

// Karusell: deltakeren ser samme kort som storskjermen
export function PresentView({ index, question, extras }) {
  const x = extras || { cards: [] };
  const card = x.cards[x.index];
  return (
    <section className="question" id={`q-${question.id}`}>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2>{question.text}</h2>
      <StepBadge question={question} />
      <p className="muted">Følg med på storskjermen.</p>
      {card ? (
        <>
          <p className="answer-meta">
            Kort {x.index + 1} av {x.cards.length}
          </p>
          <PresentCard card={card} />
        </>
      ) : (
        <p className="muted">Kortene vises her når svarene er sendt inn.</p>
      )}
      {x.facilitator && (
        <div className="pinned">
          <p className="pinned-label">
            {x.facilitator.label}
            {x.facilitator.locked ? ' (låst)' : ''}
          </p>
          <p className="pinned-text">{x.facilitator.text || 'Fasilitator skriver ...'}</p>
        </div>
      )}
    </section>
  );
}

export function InfoCard({ index, question, extras, big = false }) {
  return (
    <section className={big ? 'pscreen-body' : 'question'} id={`q-${question.id}`}>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2 className={big ? 'big-h' : ''}>{question.text}</h2>
      {!big && <StepBadge question={question} />}
      {(extras?.body || '').trim() && (
        <article className={`info-card${big ? ' big' : ''}`}>
          {extras?.title && extras.title !== question.text && <p className="present-title">{extras.title}</p>}
          <p className="info-body">{extras.body}</p>
        </article>
      )}
    </section>
  );
}

export function SortColumns({ board, big = false }) {
  if (!board) return null;
  return (
    <div className={`board two${big ? ' big' : ''}`}>
      {board.columns.map((col) => (
        <div key={col.field} className="board-col">
          <p className="goal-label">
            {col.label} ({col.markedCount} av {board.max} markert)
          </p>
          <ul>
            {col.units.map((u) => (
              <li key={u.unit} className={`idea${u.marked ? ' marked' : ''}${u.name ? ' grouped' : ''}`}>
                {u.name && <span className="cluster-name">{u.name}</span>}
                {u.items.map((i) => (
                  <span key={i.key} className="answer-text">
                    {i.text}
                    <span className="answer-meta"> {i.author}</span>
                  </span>
                ))}
                {u.marked && <span className="chosen-tag">Viktigst</span>}
              </li>
            ))}
          </ul>
          {!col.units.length && <p className="muted small-note">Ingen svar ennå.</p>}
        </div>
      ))}
    </div>
  );
}

export function SortBoardView({ index, question, extras }) {
  return (
    <section className="question wide" id={`q-${question.id}`}>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2>{question.text}</h2>
      <StepBadge question={question} />
      {question.help_text && <p className="muted">{question.help_text}</p>}
      <SortColumns board={extras} />
    </section>
  );
}

// Områdetavle: stemming per område og valg av eget område
export function AreaBoardView({ index, question, extras, onChange }) {
  const x = extras || { areas: [], assignments: {}, myVotes: [] };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const myArea = x.assignments?.[x.me] || '';
  const myTask = x.choices?.[x.me]?.task_id || null;
  const prioritized = x.areas.filter((a) => a.prioritized);
  async function choose(p) {
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/area', { question_id: question.id, response_id: p.id });
      await onChange();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (x.chooseTask) {
    return (
      <section className="question wide" id={`q-${question.id}`}>
        {index ? <p className="q-index">Spørsmål {index}</p> : null}
        <h2>{question.text}</h2>
        <StepBadge question={question} />
        {question.help_text && <p className="muted">{question.help_text}</p>}
        <p className={`turn-note${myTask ? '' : ' mine'}`}>
          {x.locked ? 'Valgene er låst.' : myTask ? `Du har valgt: ${x.choices[x.me].task}. Du kan bytte til en annen.` : 'Trykk «Velg denne» på arbeidsoppgaven du vil jobbe med.'}
        </p>
        {error && <p className="error">{error}</p>}
        <AreaColumns board={x} myTask={myTask} onChoose={x.locked || busy ? null : choose} />
      </section>
    );
  }

  async function vote(p) {
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/votes', { response_id: p.id, question_id: question.id });
      await onChange();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function pick(area) {
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/area', { question_id: question.id, area });
      await onChange();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="question wide" id={`q-${question.id}`}>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2>{question.text}</h2>
      <StepBadge question={question} />
      {question.help_text && <p className="muted">{question.help_text}</p>}
      {x.phase === 'vote' && <p className="turn-note mine">Stem på ett forslag i hvert område som har flere forslag.</p>}
      {error && <p className="error">{error}</p>}

      {prioritized.length > 0 && (
        <div className="area-pick">
          <p className="q-index">{x.locked ? 'Ditt område' : 'Velg ditt område'}</p>
          {x.locked ? (
            <p>{myArea || 'Ikke tildelt'}</p>
          ) : (
            <div className="goal-pick">
              {prioritized.map((a) => (
                <button key={a.name} className={`group-option${myArea === a.name ? ' selected' : ''}`} disabled={busy} onClick={() => pick(a.name)}>
                  {a.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <AreaColumns board={x} voting={x.phase === 'vote'} myVotes={x.myVotes} onVote={busy ? null : vote} />
    </section>
  );
}

export function AreaColumns({ board, voting = false, myVotes = [], onVote, showVotes = false, big = false, onChoose, myTask }) {
  return (
    <div className={`board${big ? ' big' : ''}`}>
      {board.areas.map((a) => (
        <div key={a.name} className={`board-col${a.prioritized ? ' prio' : ''}`}>
          <p className="goal-label">
            {a.name}
            {a.prioritized && <span className="chosen-tag">Prioritert</span>}
          </p>
          {a.representative && board.phase === 'result' && <p className="board-goal">Representativ oppgave: {a.representative}</p>}
          <ul>
            {a.proposals.map((p) => {
              const mine = myVotes.includes(p.id);
              const win = board.phase === 'result' && a.winner_id === p.id;
              return (
                <li key={p.id} className={`idea${win ? ' marked' : ''}`}>
                  <span className="answer-text">{p.text}</span>
                  <span className="answer-meta">
                    {p.author}
                    {p.other ? `. ${p.other}` : ''}
                    {(showVotes || board.phase === 'result') && a.needsVote ? `. ${p.votes} ${p.votes === 1 ? 'stemme' : 'stemmer'}` : ''}
                  </span>
                  {voting && a.needsVote && onVote !== undefined && (
                    <button className={`btn ${mine ? 'btn-primary' : 'btn-secondary'} vote-btn`} disabled={!onVote} onClick={() => onVote && onVote(p)}>
                      {mine ? 'Din stemme' : 'Stem'}
                    </button>
                  )}
                  {win && <span className="chosen-tag">Valgt</span>}
                  {board.chooseTask && p.chosenBy?.length > 0 && <span className="chosen-by">Valgt av {p.chosenBy.join(', ')}</span>}
                  {board.chooseTask && onChoose !== undefined && (
                    <button className={`btn ${myTask === p.id ? 'btn-primary' : 'btn-secondary'} vote-btn`} disabled={!onChoose || myTask === p.id} onClick={() => onChoose && onChoose(p)}>
                      {myTask === p.id ? 'Ditt valg' : 'Velg denne'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {!board.areas.length && <p className="muted">Ingen forslag ennå.</p>}
    </div>
  );
}

export const META_LABELS = { next_meeting: 'Neste møte', demo: 'Demo av resultater', share: 'Hvordan deler vi med Consulting?' };

export function Plan30Table({ plan }) {
  if (!plan) return null;
  return (
    <>
      <div className="plan-scroll">
        <table className="plan-table">
          <thead>
            <tr>
              <th>Eksperiment</th>
              <th>Eier</th>
              <th>Første leveranse</th>
              {plan.showDue !== false && <th>Frist</th>}
            </tr>
          </thead>
          <tbody>
            {plan.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.title || r.label}</strong>
                  {r.title && <span className="answer-meta">{r.label}</span>}
                </td>
                <td>{r.owner || ''}</td>
                <td>{r.deliverable || ''}</td>
                {plan.showDue !== false && <td>{fmtDue(r.due)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(plan.metaFields || ['next_meeting', 'demo', 'share']).length > 0 && (
      <dl className="blocks meta">
        {(plan.metaFields || ['next_meeting', 'demo', 'share']).map((k) => (
          <div key={k} className="block">
            <dt>{META_LABELS[k]}</dt>
            <dd>{(k === 'share' ? plan.meta[k] : fmtDue(plan.meta[k])) || 'Ikke satt'}</dd>
          </div>
        ))}
      </dl>
      )}
    </>
  );
}

// Felt som lagres når deltakeren går ut av feltet
function Cell({ value, onSave, type = 'text', max, placeholder, options }) {
  const [v, setV] = useState(value || '');
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setV(value || '');
  }, [value, focus]);
  const commit = (next) => {
    if ((next || '') !== (value || '')) onSave(next);
  };
  if (options)
    return (
      <select value={v} onChange={(e) => { setV(e.target.value); onSave(e.target.value); }}>
        <option value="">{placeholder || 'Velg ...'}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  return (
    <input
      type={type}
      value={v}
      maxLength={max}
      placeholder={placeholder}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        setFocus(false);
        commit(e.target.value);
      }}
      onChange={(e) => {
        setV(e.target.value);
        if (type === 'date') onSave(e.target.value);
      }}
    />
  );
}

function EditablePlan({ question, plan, onChange }) {
  const [error, setError] = useState('');
  const save = async (key, value) => {
    setError('');
    try {
      await send('POST', '/api/plan30', { question_id: question.id, key, value });
      await onChange();
    } catch (e) {
      setError(e.message);
    }
  };
  const row = (r, patch) => save(`exp:${r.id}`, { title: r.title || '', owner: r.owner || '', deliverable: r.deliverable || '', due: r.due || '', ...patch });
  const meta = (patch) => save('meta', { ...plan.meta, ...patch });
  return (
    <>
      {error && <p className="error">{error}</p>}
      <ul className="plan-rows">
        {plan.rows.map((r) => (
          <li key={r.id} className="plan-row">
            <label className="field">
              <span>{r.label}</span>
              <Cell value={r.title} max={80} placeholder="Navn på eksperimentet" onSave={(t) => row(r, { title: t })} />
            </label>
            <label className="field">
              <span>Eier</span>
              <Cell value={r.owner} options={plan.people} placeholder="Velg eier" onSave={(t) => row(r, { owner: t })} />
            </label>
            <label className="field">
              <span>Første leveranse</span>
              <Cell value={r.deliverable} max={120} placeholder="Maks 120 tegn" onSave={(t) => row(r, { deliverable: t })} />
            </label>
            {plan.showDue && (
              <label className="field">
                <span>Frist</span>
                <Cell type="date" value={r.due} onSave={(t) => row(r, { due: t })} />
              </label>
            )}
          </li>
        ))}
      </ul>
      <div className="plan-grid">
        {plan.metaFields.includes('next_meeting') && (
          <label className="field">
            <span>Neste møte</span>
            <Cell type="date" value={plan.meta.next_meeting} onSave={(t) => meta({ next_meeting: t })} />
          </label>
        )}
        {plan.metaFields.includes('demo') && (
          <label className="field">
            <span>Demo av resultater</span>
            <Cell type="date" value={plan.meta.demo} onSave={(t) => meta({ demo: t })} />
          </label>
        )}
        {plan.metaFields.includes('share') && (
          <label className="field wide-field">
            <span>Hvordan deler vi med Consulting?</span>
            <Cell value={plan.meta.share} max={200} onSave={(t) => meta({ share: t })} />
          </label>
        )}
      </div>
      <p className="muted small-note">Alle kan fylle ut. Endringene lagres når du går ut av feltet.</p>
    </>
  );
}

export function Plan30View({ index, question, extras, onChange }) {
  if (extras?.editable)
    return (
      <section className="question" id={`q-${question.id}`}>
        {index ? <p className="q-index">Spørsmål {index}</p> : null}
        <h2>{question.text}</h2>
        <StepBadge question={question} />
        <EditablePlan question={question} plan={extras} onChange={onChange} />
      </section>
    );
  return (
    <section className="question" id={`q-${question.id}`}>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2>{question.text}</h2>
      <StepBadge question={question} />
      {question.help_text && <p className="muted">{question.help_text}</p>}
      {extras?.locked && <p className="turn-note">Planen er låst.</p>}
      <Plan30Table plan={extras} />
    </section>
  );
}

// Sluttrapporten
export function ReportView({ rep, title = 'Sluttrapport' }) {
  if (!rep) return null;
  return (
    <div className="summary report">
      <h1>{title}</h1>
      <p className="muted">{WORKSHOP.title}</p>
      {rep.hasExpectations !== false && (
      <section className="summary-section">
        <h2>Prioriterte forventninger</h2>
        <div className="report-cols">
          {rep.expectations.map((col) => (
            <div key={col.label}>
              <h3>{col.label}</h3>
              {!col.items.length && <p className="muted">Ingen markert ennå.</p>}
              <ul className="summary-list">
                {col.items.map((i, k) => (
                  <li key={k}>
                    <span className="answer-text">{i.name}</span>
                    {i.details.length > 0 && <span className="answer-meta">{i.details.join(' / ')}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      )}
      {rep.hours && (
        <section className="summary-section">
          <h2>Timer per uke</h2>
          <p className="big-number">{rep.hours.total} timer per uke til sammen</p>
          <p className="answer-meta">{rep.hours.per.map((p) => `${p.name}: ${p.hours}`).join(', ')}</p>
        </section>
      )}
      {rep.mandate && (
        <section className="summary-section">
          <h2>Mandat og ambisjon</h2>
          <p className="pinned-text">{rep.mandate}</p>
        </section>
      )}
      <section className="summary-section">
        <h2>Arbeidsområder og arbeidsoppgaver</h2>
        {!rep.areas.length && <p className="muted">Ingen prioritert ennå.</p>}
        <ul className="summary-list">
          {rep.areas.map((a) => (
            <li key={a.name}>
              <span className="answer-text">
                <strong>{a.name}:</strong> {a.representative}
              </span>
              {a.people.length > 0 && <span className="answer-meta">{a.people.join(', ')}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section className="summary-section">
        <h2>Eksperimenter de neste 30 dagene</h2>
        {rep.experiments.map((e) => (
          <article key={e.id} className="exp-card">
            <p className="goal-label">{e.label}</p>
            <h3>{e.title}</h3>
            <Blocks
              blocks={[
                ...e.blocks.filter((b) => b.label !== 'Arbeidsoppgave'),
                { label: 'Eier', value: e.owner || 'Ikke satt' },
                { label: 'Første leveranse', value: e.deliverable || 'Ikke satt' },
                ...(rep.showDue !== false ? [{ label: 'Frist', value: fmtDue(e.due) || 'Ikke satt' }] : []),
              ]}
            />
          </article>
        ))}
      </section>
      {(rep.metaFields || ['next_meeting', 'demo', 'share']).length > 0 && (
      <section className="summary-section">
        <h2>Møteplan</h2>
        <Blocks
          blocks={(rep.metaFields || ['next_meeting', 'demo', 'share']).map((k) => ({
            label: META_LABELS[k],
            value: (k === 'share' ? rep.meetings[k] : fmtDue(rep.meetings[k])) || 'Ikke satt',
          }))}
        />
      </section>
      )}
      <section className="summary-section">
        <h2>Forpliktelser før neste møte</h2>
        <ul className="summary-list">
          {rep.commitments.map((c, k) => (
            <li key={k}>
              <span className="answer-text">
                <strong>{c.name}:</strong> {c.text}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
