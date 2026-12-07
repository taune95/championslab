'use client';

import { useEffect, useRef, useState } from 'react';
import { WORKSHOP } from '@/lib/config';
import { goalsOf, goalVoteFor, boardData, actionCards, ownershipRows, fmtDue } from '@/lib/flow';

// Vertens verktøy for de nye spørsmålstypene

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) alert(d.error || 'Noe gikk galt');
  return r.ok;
}

const ctxOf = (data) => ({
  categories: data.categories,
  questions: data.questions,
  responses: data.responses,
  votes: data.votes || [],
  plan: data.plan || [],
  volunteers: data.volunteers || [],
});

// Tekstfelt som lagres fortløpende mens verten skriver
function LiveText({ value, onSave, rows = 2, placeholder }) {
  const [v, setV] = useState(value || '');
  const [state, setState] = useState('');
  const timer = useRef(null);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(value || '');
  }, [value]);
  function change(next) {
    setV(next);
    setState('Lagrer ...');
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await onSave(next);
      setState('Lagret');
    }, 700);
  }
  return (
    <div className="live-text">
      <textarea
        rows={rows}
        value={v}
        placeholder={placeholder}
        onFocus={() => (focused.current = true)}
        onBlur={() => (focused.current = false)}
        onChange={(e) => change(e.target.value)}
      />
      <span className="answer-meta">{state || 'Oppdateres live for alle'}</span>
    </div>
  );
}

// Kortvisning på storskjermen: én sak om gangen, eventuelt med timer
export function PresentControls({ count, state, active, timer, reload }) {
  if (!count) return null;
  const idx = Math.min(state?.present_index || 0, count - 1);
  const go = async (i) => {
    await post('/api/host/state', { present_index: i, timer: 'stop' });
    reload();
  };
  const started = state?.timer_started_at ? new Date(state.timer_started_at).getTime() : null;
  return (
    <div className="present-bar">
      <span className="answer-meta">{active ? 'Storskjerm:' : 'Gjør spørsmålet aktivt for å styre storskjermen.'}</span>
      {active && (
        <>
          <button className="btn btn-secondary" disabled={idx <= 0} onClick={() => go(idx - 1)}>
            Forrige kort
          </button>
          <strong>
            {idx + 1} av {count}
          </strong>
          <button className="btn btn-secondary" disabled={idx >= count - 1} onClick={() => go(idx + 1)}>
            Neste kort
          </button>
          {timer && (
            <button
              className="btn btn-primary"
              onClick={async () => {
                await post('/api/host/state', { timer: started ? 'stop' : 'start' });
                reload();
              }}
            >
              {started ? 'Stopp timer' : `Start ${timer} sekunder`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function PolishedEditor({ q, reload }) {
  return (
    <div className="polished host">
      <p className="polished-label">{q.config?.polished_label || 'Pusset versjon'} (bare du kan redigere)</p>
      <LiveText
        value={q.facilitator_text}
        rows={3}
        placeholder="Skriv den pussede versjonen av vinneren her ..."
        onSave={async (t) => {
          await post('/api/host/question', { id: q.id, facilitator_text: t });
          reload();
        }}
      />
    </div>
  );
}

export function MilestoneEditor({ q, data, reload }) {
  const goals = goalsOf(goalVoteFor(q, data.questions), data.responses, data.votes || []);
  if (!goals.length) return <p className="muted">Lås målene i avstemmingen først. Da dukker de opp her.</p>;
  return (
    <div className="goal-cards">
      {goals.map((g) => (
        <article key={g.id} className="goal-card">
          <p className="goal-label">{g.label}</p>
          <p className="goal-text">{g.text}</p>
          <p className="goal-ms-label">Milepæl om tre måneder</p>
          <LiveText
            value={g.milestone}
            rows={3}
            placeholder="Hva må være på plass om tre måneder?"
            onSave={async (t) => {
              await post('/api/host/response', { action: 'milestone', id: g.id, text: t });
              reload();
            }}
          />
        </article>
      ))}
    </div>
  );
}

export function BoardHost({ q, data, reload }) {
  const { goals, cards } = boardData(q, ctxOf(data));
  const [picked, setPicked] = useState([]);
  const toggle = (id, on) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));

  async function group() {
    const name = prompt('Gi gruppen et navn');
    if (!name || !name.trim()) return;
    if (await post('/api/host/response', { action: 'cluster', ids: picked, name })) setPicked([]);
    reload();
  }
  async function act(body) {
    await post('/api/host/response', body);
    reload();
  }
  async function remove(id) {
    if (!confirm('Vil du slette kortet?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
    reload();
  }

  if (!goals.length) return <p className="muted">Lås målene i avstemmingen først. Da blir de kolonner her.</p>;
  return (
    <>
      {picked.length > 0 && (
        <div className="merge-bar">
          <span>{picked.length} kort valgt</span>
          <button className="btn btn-primary" onClick={group}>
            Grupper og gi navn
          </button>
          <button className="btn btn-quiet" onClick={() => setPicked([])}>
            Avbryt
          </button>
        </div>
      )}
      <div className="board">
        {goals.map((g) => {
          const mine = cards.filter((c) => c.goal_id === g.id);
          const clusters = [...new Set(mine.map((c) => c.cluster).filter(Boolean))];
          const Card = (c) => (
            <li key={c.id} className="idea">
              <label className="pick">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
                <span className="answer-text">{c.text}</span>
              </label>
              <span className="answer-meta">
                {c.owner}
                {c.tag ? `. Hentet fra ${c.tag}` : ''}
              </span>
              <span className="answer-meta">
                <select className="link-select" value={c.goal_id || ''} onChange={(e) => act({ action: 'link', id: c.id, link_id: e.target.value })}>
                  {goals.map((x) => (
                    <option key={x.id} value={x.id}>
                      Flytt til {x.label}
                    </option>
                  ))}
                </select>
                {c.cluster && (
                  <button className="link-btn" onClick={() => act({ action: 'uncluster', id: c.id })}>
                    Ta ut av gruppe
                  </button>
                )}
                <button className="link-btn" onClick={() => remove(c.id)}>
                  Slett
                </button>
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
              <ul>{mine.filter((c) => !c.cluster).map(Card)}</ul>
              {!mine.length && <p className="muted small-note">Ingen kort ennå.</p>}
            </div>
          );
        })}
      </div>
    </>
  );
}

export const CARD_LABELS = [
  ['first_step', 'Første steg'],
  ['first_step_date', 'Dato for første steg'],
  ['done_when', 'Ferdig når'],
  ['spread', 'Spredning'],
  ['hours', 'Timer per uke'],
  ['due', 'Frist'],
];

export function CardFields({ c }) {
  return (
    <dl className="plan-fields">
      {CARD_LABELS.map(([k, l]) =>
        c.fields[k] ? (
          <div key={k} className="pf-row">
            <dt>{l}</dt>
            <dd>{k.includes('date') || k === 'due' ? fmtDue(c.fields[k]) : c.fields[k]}</dd>
          </div>
        ) : null
      )}
    </dl>
  );
}

export function ActionCardsHost({ q, data, reload }) {
  const { goals, cards } = actionCards(q, ctxOf(data));
  async function remove(id) {
    if (!confirm('Vil du slette tiltakskortet?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
    reload();
  }
  return (
    <>
      <p className="ready">
        Mål tatt: {goals.filter((g) => cards.some((c) => c.goal_id === g.id)).map((g) => g.label).join(', ') || 'ingen ennå'}.
      </p>
      <ul className="plan-edit">
        {cards.map((c) => (
          <li key={c.id}>
            <p className="goal-label">
              {c.goal?.label || 'Uten mål'}, {c.owner}
            </p>
            <p className="plan-task">{c.fields.tiltak || c.text}</p>
            <CardFields c={c} />
            <button className="link-btn" onClick={() => remove(c.id)}>
              Slett kortet
            </button>
          </li>
        ))}
      </ul>
      {!cards.length && <p className="muted">Ingen tiltakskort ennå.</p>}
    </>
  );
}

export function OwnershipHost({ q, data, reload }) {
  const rows = ownershipRows(q, ctxOf(data));
  const turn = data.state?.turn_name || '';
  const people = WORKSHOP.participants || [];
  const max = q.config?.max_per_person || 2;
  const countFor = (n) => rows.filter((r) => r.owner === n).length;

  return (
    <>
      <div className="present-bar">
        <span className="answer-meta">Hvem velger nå:</span>
        <select
          value={turn}
          onChange={async (e) => {
            await post('/api/host/state', { turn_name: e.target.value || null });
            reload();
          }}
        >
          <option value="">Alle kan velge</option>
          {people.map((p) => (
            <option key={p} value={p}>
              {p} ({countFor(p)} av {max})
            </option>
          ))}
        </select>
        {turn && people.indexOf(turn) < people.length - 1 && (
          <button
            className="btn btn-secondary"
            onClick={async () => {
              await post('/api/host/state', { turn_name: people[people.indexOf(turn) + 1] });
              reload();
            }}
          >
            Neste person
          </button>
        )}
        <button
          className={`btn ${q.locked ? 'btn-secondary' : 'btn-primary'}`}
          onClick={async () => {
            if (!q.locked && !confirm('Låse listen? Tiltak uten eier får status Parkert.')) return;
            await post('/api/host/question', { id: q.id, locked: !q.locked });
            reload();
          }}
        >
          {q.locked ? 'Lås opp listen' : 'Lås listen'}
        </button>
      </div>
      <div className="plan-scroll">
        <table className="plan-table">
          <thead>
            <tr>
              <th>Tiltak</th>
              <th>Eier</th>
              <th>Første steg</th>
              <th>Frist</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.status === 'parked' ? 'parked' : ''}>
                <td>
                  <strong>{r.tiltak}</strong>
                  {r.goal && <span className="answer-meta">{r.goal}</span>}
                </td>
                <td>
                  <select
                    value={r.owner}
                    onChange={async (e) => {
                      const owner = e.target.value || '';
                      await post('/api/host/plan', { response_id: r.id, owner, status: q.locked ? (owner ? 'active' : 'parked') : '' });
                      reload();
                    }}
                  >
                    <option value="">{r.status === 'parked' ? 'Parkert' : 'Ingen'}</option>
                    {[...new Set([...people, r.owner].filter(Boolean))].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{r.first_step}</td>
                <td>{fmtDue(r.due)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {q.config?.rules && <p className="rules-note">Regler: {q.config.rules}</p>}
    </>
  );
}
