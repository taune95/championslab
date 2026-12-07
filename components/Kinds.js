'use client';

import { useEffect, useState } from 'react';

// Deltakervisninger for de nye spørsmålstypene

const fmtDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const sentences = (t) => (String(t || '').trim() ? String(t).trim().split(/[.!?]+(\s|$)/).filter((x) => x && x.trim()).length : 0);

async function send(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Noe gikk galt. Prøv igjen.');
  return d;
}

function Head({ index, question, children }) {
  return (
    <>
      {index ? <p className="q-index">Spørsmål {index}</p> : null}
      <h2>{question.text}</h2>
      {question.help_text && <p className="muted">{question.help_text}</p>}
      {children}
    </>
  );
}

function Checklist({ items, value, onChange }) {
  if (!items?.length) return null;
  return (
    <fieldset className="checklist">
      <legend>Sjekkliste</legend>
      {items.map((c) => (
        <label key={c} className="check">
          <input type="checkbox" checked={value.includes(c)} onChange={(e) => onChange(e.target.checked ? [...value, c] : value.filter((x) => x !== c))} />
          {c}
        </label>
      ))}
    </fieldset>
  );
}

// Oppvarming: overskrift og ingress
export function StoryForm({ index, question, responses, onChange, modeNote }) {
  const cfg = question.config || {};
  const defs = cfg.fields || [];
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tooLong = defs.some((f) => f.max_sentences && sentences(vals[f.key]) > f.max_sentences);
  const empty = defs.some((f) => !String(vals[f.key] || '').trim());

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/responses', { question_id: question.id, fields: vals });
      setVals({});
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="question" id={`q-${question.id}`}>
      <Head index={index} question={question}>{modeNote}</Head>
      <form onSubmit={submit} className="fields-form">
        {defs.map((f) => (
          <label key={f.key} className="field">
            <span>
              {f.label} {f.hint && <em className="muted">({f.hint})</em>}
            </span>
            <textarea rows={f.max_sentences > 1 ? 3 : 2} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
            {f.max_sentences && sentences(vals[f.key]) > f.max_sentences && (
              <span className="error small-err">Maks {f.max_sentences === 1 ? 'én setning' : `${f.max_sentences} setninger`}.</span>
            )}
          </label>
        ))}
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy || empty || tooLong}>
          {busy ? 'Sender ...' : 'Send inn saken'}
        </button>
      </form>
      {responses.length > 0 && (
        <div className="my-answers">
          <p className="q-index">Dine saker ({responses.length})</p>
          {responses.map((r) => (
            <article key={r.id} className="story-card small">
              <p className="story-kicker">Intranett · Consulting · desember 2027</p>
              <h3>{r.fields?.title || r.answer}</h3>
              {r.fields?.lead && <p>{r.fields.lead}</p>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// Mål: flere felt, plassholdere og sjekkliste
export function FieldsForm({ index, question, responses, onChange, modeNote, context }) {
  const cfg = question.config || {};
  const defs = cfg.fields || [];
  const [vals, setVals] = useState({});
  const [checks, setChecks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const empty = defs.some((f) => !String(vals[f.key] || '').trim());
  const allChecked = (cfg.checklist || []).every((c) => checks.includes(c));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/responses', { question_id: question.id, fields: { ...vals, checks } });
      setVals({});
      setChecks([]);
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="question" id={`q-${question.id}`}>
      <Head index={index} question={question}>{modeNote}</Head>
      {context}
      <form onSubmit={submit} className="fields-form">
        {defs.map((f) => (
          <label key={f.key} className="field">
            <span>{f.label}</span>
            {f.type === 'date' ? (
              <input type="date" value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
            ) : (
              <textarea rows={2} placeholder={f.placeholder || ''} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
            )}
          </label>
        ))}
        <Checklist items={cfg.checklist} value={checks} onChange={setChecks} />
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy || empty || !allChecked}>
          {busy ? 'Sender ...' : 'Send inn målet'}
        </button>
        {!allChecked && !empty && <p className="muted small-note">Kryss av hele sjekklisten før dere sender inn.</p>}
      </form>
      {responses.length > 0 && (
        <div className="my-answers">
          <p className="q-index">Innsendt ({responses.length})</p>
          <ul>
            {responses.map((r) => (
              <li key={r.id}>
                <span className="answer-text">{r.answer}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// Milepæler: fasilitator skriver, alle ser
export function MilestonesView({ index, question, extras }) {
  const goals = extras?.goals || [];
  return (
    <section className="question" id={`q-${question.id}`}>
      <Head index={index} question={question} />
      {!goals.length && <p className="muted">Målene vises her når de er låst.</p>}
      <div className="goal-cards">
        {goals.map((g) => (
          <article key={g.id} className="goal-card">
            <p className="goal-label">{g.label}</p>
            <p className="goal-text">{g.text}</p>
            <p className="goal-ms-label">Milepæl om tre måneder</p>
            <p className={g.milestone ? 'goal-ms' : 'goal-ms muted'}>{g.milestone || 'Fasilitator skriver ...'}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

// Idétavle: kort under hvert mål
export function BoardView({ index, question, extras, onChange, modeNote }) {
  const goals = extras?.goals || [];
  const cards = extras?.cards || [];
  const [goalId, setGoalId] = useState('');
  const [text, setText] = useState('');
  const [tag, setTag] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await send('POST', '/api/responses', { question_id: question.id, link_response_id: goalId, fields: { tag }, answer: text });
      setText('');
      setTag('');
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    if (!confirm('Vil du fjerne kortet?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
    onChange();
  }

  return (
    <section className="question wide" id={`q-${question.id}`}>
      <Head index={index} question={question}>{modeNote}</Head>
      {!goals.length && <p className="muted">Målene vises her når de er låst.</p>}
      {goals.length > 0 && (
        <form onSubmit={submit} className="fields-form board-form">
          <div className="goal-pick" role="radiogroup" aria-label="Velg mål">
            {goals.map((g) => (
              <button type="button" key={g.id} role="radio" aria-checked={String(goalId) === String(g.id)} className={`group-option${String(goalId) === String(g.id) ? ' selected' : ''}`} onClick={() => setGoalId(g.id)}>
                {g.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Hva vil vi teste eller lage? (én setning)</span>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={240} />
          </label>
          {extras.tags?.length > 0 && (
            <label className="field">
              <span>Hentet fra (valgfritt)</span>
              <select value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">Ingen</option>
                {extras.tags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary" disabled={busy || !goalId || !text.trim()}>
            {busy ? 'Legger til ...' : 'Legg til kort'}
          </button>
        </form>
      )}
      <BoardColumns goals={goals} cards={cards} myOwner={extras?.myOwner} onRemove={remove} />
    </section>
  );
}

export function BoardColumns({ goals, cards, myOwner, onRemove, big = false }) {
  return (
    <div className={`board${big ? ' big' : ''}`}>
      {goals.map((g) => {
        const mine = cards.filter((c) => c.goal_id === g.id);
        const clusters = [...new Set(mine.map((c) => c.cluster).filter(Boolean))];
        const loose = mine.filter((c) => !c.cluster);
        const Card = (c) => (
          <li key={c.id} className="idea">
            <span className="answer-text">{c.text}</span>
            <span className="answer-meta">
              {c.owner}
              {c.tag ? `. Hentet fra ${c.tag}` : ''}
              {onRemove && myOwner && c.owner === myOwner && (
                <button className="link-btn" onClick={() => onRemove(c.id)}>
                  Fjern
                </button>
              )}
            </span>
          </li>
        );
        return (
          <div key={g.id} className="board-col">
            <p className="goal-label">{g.label}</p>
            <p className="board-goal">{g.text}</p>
            {clusters.map((cl) => (
              <div key={cl} className="cluster">
                <p className="cluster-name">{cl}</p>
                <ul>{mine.filter((c) => c.cluster === cl).map(Card)}</ul>
              </div>
            ))}
            <ul>{loose.map(Card)}</ul>
            {!mine.length && <p className="muted small-note">Ingen kort ennå.</p>}
          </div>
        );
      })}
    </div>
  );
}

const CARD_FIELDS = [
  { key: 'tiltak', label: 'Tiltak', rows: 2 },
  { key: 'first_step', label: 'Første steg', rows: 2 },
  { key: 'first_step_date', label: 'Dato for første steg', type: 'date' },
  { key: 'done_when', label: 'Ferdig når', rows: 2 },
  { key: 'spread', label: 'Spredning', rows: 2, placeholder: 'Hvordan når tiltaket ut til flere?' },
  { key: 'hours', label: 'Timer per uke', type: 'number' },
  { key: 'due', label: 'Frist', type: 'date' },
];

// Tiltakskort: ett mål per par, skjema med forhåndsutfylt mål og milepæl
export function ActionCardForm({ index, question, extras, onChange, modeNote }) {
  const goals = extras?.goals || [];
  const cards = extras?.cards || [];
  const mine = cards.find((c) => c.owner === extras?.myOwner);
  const [goalId, setGoalId] = useState(mine?.goal_id || '');
  const [vals, setVals] = useState(mine?.fields || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  // Hent inn kortet når det finnes, uten å overskrive det deltakeren skriver
  useEffect(() => {
    if (mine && !goalId) {
      setGoalId(mine.goal_id);
      setVals(mine.fields || {});
    }
  }, [mine?.id]);

  const takenBy = (gid) => cards.find((c) => c.goal_id === gid && c.owner !== extras?.myOwner)?.owner;
  const goal = goals.find((g) => String(g.id) === String(goalId));
  const checks = vals.checks || [];
  const allChecked = (extras?.checklist || []).every((c) => checks.includes(c));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mine) await send('PUT', '/api/responses', { id: mine.id, link_response_id: goalId, fields: vals });
      else await send('POST', '/api/responses', { question_id: question.id, link_response_id: goalId, fields: vals });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="question" id={`q-${question.id}`}>
      <Head index={index} question={question}>{modeNote}</Head>
      {!goals.length && <p className="muted">Målene vises her når de er låst.</p>}
      {goals.length > 0 && (
        <form onSubmit={save} className="fields-form">
          <p className="field-label">Velg mål</p>
          <div className="goal-pick">
            {goals.map((g) => {
              const t = takenBy(g.id);
              return (
                <button
                  type="button"
                  key={g.id}
                  disabled={Boolean(t)}
                  className={`group-option${String(goalId) === String(g.id) ? ' selected' : ''}${t ? ' taken' : ''}`}
                  onClick={() => setGoalId(g.id)}
                >
                  {g.label}
                  {t && <span className="taken-by">Tatt av {t}</span>}
                </button>
              );
            })}
          </div>
          {goal && (
            <div className="prefilled">
              <p>
                <strong>Mål:</strong> {goal.text}
              </p>
              <p>
                <strong>Milepæl:</strong> {goal.milestone || 'Ikke skrevet ennå'}
              </p>
            </div>
          )}
          {CARD_FIELDS.map((f) => (
            <label key={f.key} className="field">
              <span>{f.label}</span>
              {f.type ? (
                <input type={f.type} min={f.type === 'number' ? 0 : undefined} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
              ) : (
                <textarea rows={f.rows} placeholder={f.placeholder || ''} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
              )}
            </label>
          ))}
          <Checklist items={extras?.checklist} value={checks} onChange={(v) => setVals({ ...vals, checks: v })} />
          {error && <p className="error">{error}</p>}
          <div className="q-actions">
            <button className="btn btn-primary" disabled={busy || !goalId || !String(vals.tiltak || '').trim() || !allChecked}>
              {busy ? 'Lagrer ...' : mine ? 'Lagre endringer' : 'Lagre tiltakskortet'}
            </button>
            {saved && <span className="ok">Lagret</span>}
          </div>
          {!allChecked && <p className="muted small-note">Kryss av hele sjekklisten før dere lagrer.</p>}
        </form>
      )}
      {cards.filter((c) => c.owner !== extras?.myOwner).length > 0 && (
        <div className="my-answers">
          <p className="q-index">Andre par</p>
          <ul>
            {cards
              .filter((c) => c.owner !== extras?.myOwner)
              .map((c) => (
                <li key={c.id}>
                  <span className="answer-text">{c.fields.tiltak || c.text}</span>
                  <span className="answer-meta">
                    {c.goal?.label}, {c.owner}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// Eierskap: tabell med knapp, maks to per person, regler som bunntekst
export function OwnershipView({ index, question, extras, onChange }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const x = extras || { rows: [] };
  const myTurn = !x.turn || x.turn === x.me;

  async function act(row, on) {
    setBusy(row.id);
    setError('');
    try {
      await send('POST', '/api/ownership', { response_id: row.id, on });
      await onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="question has-footer" id={`q-${question.id}`}>
      <Head index={index} question={question} />
      <p className={`turn-note${myTurn ? ' mine' : ''}`}>
        {x.locked
          ? 'Listen er låst.'
          : x.turn
            ? x.turn === x.me
              ? 'Det er din tur til å velge.'
              : `Nå velger ${x.turn}.`
            : 'Alle kan velge nå.'}{' '}
        Du eier {x.myCount} av {x.max}.
      </p>
      {error && <p className="error">{error}</p>}
      <ul className="own-list">
        {x.rows.map((r) => {
          const mine = r.owner && r.owner === x.me;
          return (
            <li key={r.id} className={`own-row${r.status === 'parked' ? ' parked' : ''}${mine ? ' mine' : ''}`}>
              <p className="own-tiltak">
                {r.tiltak}
                {r.goal && <span className="answer-meta"> {r.goal}</span>}
              </p>
              <dl className="plan-fields">
                <dt>Første steg</dt>
                <dd>{r.first_step || 'Ikke satt'}</dd>
                <dt>Frist</dt>
                <dd>{fmtDate(r.due) || 'Ikke satt'}</dd>
                <dt>Eier</dt>
                <dd>{r.status === 'parked' ? 'Parkert' : r.owner || 'Ingen ennå'}</dd>
              </dl>
              {!x.locked && !r.owner && (
                <button className="btn btn-primary" disabled={busy !== null || !myTurn || x.myCount >= x.max} onClick={() => act(r, true)}>
                  Ta eierskap
                </button>
              )}
              {!x.locked && mine && (
                <button className="btn btn-secondary" disabled={busy !== null} onClick={() => act(r, false)}>
                  Gi fra meg
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {x.rules && <div className="rules-footer">{x.rules}</div>}
    </section>
  );
}
