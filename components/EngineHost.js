'use client';

import { useEffect, useRef, useState } from 'react';
import { WORKSHOP } from '@/lib/config';
import { visible } from '@/lib/flow';
import { cardFields, presentCards, sortBoard, areaBoard, plan30 } from '@/lib/kinds';
import { Blocks, PresentCard, AreaColumns } from '@/components/Engine';
import { PresentControls } from '@/components/HostKinds';
import { ownerLabel } from '@/lib/pairs';

// Vertens verktøy for modulene

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) alert(d.error || 'Noe gikk galt');
  return r.ok;
}
const kvSet = (qid, entries) => post('/api/host/kv', { question_id: qid, entries });
export const ctxOf = (data) => ({
  categories: data.categories,
  questions: data.questions,
  responses: data.responses,
  votes: data.votes || [],
  plan: data.plan || [],
  volunteers: data.volunteers || [],
  state: data.state,
  kv: data.kv || [],
});

// Tekst som lagres fortløpende
export function Live({ value, onSave, rows = 2, placeholder, max, input = false, disabled = false }) {
  const [v, setV] = useState(value || '');
  const [state, setState] = useState('');
  const t = useRef(null);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(value || '');
  }, [value]);
  const change = (next) => {
    setV(next);
    setState('Lagrer ...');
    clearTimeout(t.current);
    t.current = setTimeout(async () => {
      await onSave(next);
      setState('Lagret');
    }, 700);
  };
  const props = {
    value: v,
    placeholder,
    maxLength: max,
    disabled,
    onFocus: () => (focused.current = true),
    onBlur: () => (focused.current = false),
    onChange: (e) => change(e.target.value),
  };
  return (
    <span className="live-text">
      {input ? <input {...props} /> : <textarea rows={rows} {...props} />}
      <span className="answer-meta">
        {state || (disabled ? 'Låst' : 'Oppdateres live for alle')}
        {max ? ` · ${v.length}/${max}` : ''}
      </span>
    </span>
  );
}

export function FormHost({ q, data, reload }) {
  const rs = visible(data.responses, q.id);
  const defs = q.config?.fields || [];
  async function remove(id) {
    if (!confirm('Vil du slette svaret?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
    reload();
  }
  if (!defs.length) return <p className="muted">Parene ser forslagene sine på mobilen. Ingenting å fylle ut her.</p>;
  return (
    <ul className="plan-edit">
      {rs.map((r) => (
        <li key={r.id}>
          <p className="goal-label">{ownerLabel(r.group_name) === r.group_name && r.author ? r.author : ownerLabel(r.group_name)}</p>
          <Blocks blocks={cardFields(q, r)} />
          <button className="link-btn" onClick={() => remove(r.id)}>
            Slett
          </button>
        </li>
      ))}
      {!rs.length && <p className="muted">Ingen svar ennå.</p>}
    </ul>
  );
}

export function PresentHost({ q, data, active, reload }) {
  const ctx = ctxOf(data);
  const cards = presentCards(q, ctx);
  const idx = Math.min(data.state?.present_index || 0, Math.max(0, cards.length - 1));
  const ff = q.config?.facilitator_field;
  return (
    <>
      <PresentControls count={cards.length} state={data.state} active={active} timer={q.config?.timer} reload={reload} />
      {active && cards[idx] && <PresentCard card={cards[idx]} />}
      {!active && <p className="muted small-note">{cards.length} kort klare.</p>}
      {ff && (
        <div className="polished host">
          <p className="polished-label">
            {ff.label} (bare du kan redigere{q.locked ? ', låst' : ''})
          </p>
          <Live
            value={q.facilitator_text}
            rows={4}
            disabled={q.locked}
            placeholder="Skriv mandat og ambisjon mens parene presenterer ..."
            onSave={async (t) => {
              await post('/api/host/question', { id: q.id, facilitator_text: t });
              reload();
            }}
          />
          <button
            className={`btn ${q.locked ? 'btn-secondary' : 'btn-primary'}`}
            onClick={async () => {
              await post('/api/host/question', { id: q.id, locked: !q.locked });
              reload();
            }}
          >
            {q.locked ? 'Lås opp' : 'Lås mandatet'}
          </button>
        </div>
      )}
    </>
  );
}

export function InfoHost({ q, reload }) {
  return (
    <div className="polished host">
      <p className="polished-label">{q.config?.title || 'Fast kort'} (legg inn teksten på forhånd)</p>
      <Live
        value={q.facilitator_text}
        rows={5}
        onSave={async (t) => {
          await post('/api/host/question', { id: q.id, facilitator_text: t });
          reload();
        }}
      />
    </div>
  );
}

export function SortBoardHost({ q, data, reload }) {
  const board = sortBoard(q, ctxOf(data));
  const [picked, setPicked] = useState([]);
  const toggle = (k, on) => setPicked((p) => (on ? [...p, k] : p.filter((x) => x !== k)));
  async function group() {
    const name = prompt('Gi gruppen et navn');
    if (!name || !name.trim()) return;
    await kvSet(q.id, picked.map((k) => ({ key: `cl:${k}`, value: { name: name.trim() } })));
    setPicked([]);
    reload();
  }
  async function ungroup(items) {
    await kvSet(q.id, items.map((i) => ({ key: `cl:${i.key}`, value: null })));
    reload();
  }
  async function mark(col, u) {
    if (!u.marked && col.markedCount >= board.max) {
      alert(`Du kan markere maks ${board.max} per kolonne.`);
      return;
    }
    await kvSet(q.id, [{ key: `mk:${col.field}:${u.unit}`, value: u.marked ? null : { on: true } }]);
    reload();
  }
  return (
    <>
      {picked.length > 0 && (
        <div className="merge-bar">
          <span>{picked.length} valgt</span>
          <button className="btn btn-primary" onClick={group}>
            Grupper og gi navn
          </button>
          <button className="btn btn-quiet" onClick={() => setPicked([])}>
            Avbryt
          </button>
        </div>
      )}
      <div className="board two">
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
                    <label key={i.key} className="pick">
                      <input type="checkbox" checked={picked.includes(i.key)} onChange={(e) => toggle(i.key, e.target.checked)} />
                      <span className="answer-text">
                        {i.text} <span className="answer-meta">{i.author}</span>
                      </span>
                    </label>
                  ))}
                  <span className="answer-meta">
                    <button className={`btn ${u.marked ? 'btn-primary' : 'btn-secondary'} vote-btn`} onClick={() => mark(col, u)}>
                      {u.marked ? 'Markert som viktigst' : 'Marker som viktigst'}
                    </button>
                    {u.name && (
                      <button className="link-btn" onClick={() => ungroup(u.items)}>
                        Løs opp gruppen
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}

export function AreaBoardHost({ q, data, reload }) {
  const board = areaBoard(q, ctxOf(data));
  const people = WORKSHOP.participants || [];
  const prio = board.areas.filter((a) => a.prioritized);
  const min = q.config?.min_prior || 3;
  const max = q.config?.max_prior || 5;
  const info = (a, patch) => ({ winner_id: a.winner_id, representative: a.representative, prioritized: a.prioritized, ...patch });

  if (board.chooseTask) {
    const missing = people.filter((n) => !board.choices[n]);
    return (
      <>
        <div className="present-bar">
          <span className="answer-meta">
            {Object.keys(board.choices).length} av {people.length} har valgt arbeidsoppgave.
            {missing.length ? ` Mangler: ${missing.join(', ')}.` : ''}
          </span>
          <button
            className={`btn ${q.locked ? 'btn-secondary' : 'btn-primary'}`}
            onClick={async () => {
              await post('/api/host/question', { id: q.id, locked: !q.locked });
              reload();
            }}
          >
            {q.locked ? 'Lås opp valgene' : 'Lås valgene'}
          </button>
        </div>
        <AreaColumns board={board} />
      </>
    );
  }

  return (
    <>
      <div className="present-bar">
        {board.phase === 'answer' && (
          <button
            className="btn btn-primary"
            onClick={async () => {
              await post('/api/host/question', { id: q.id, phase: 'vote' });
              reload();
            }}
          >
            Åpne stemming der det er flere forslag
          </button>
        )}
        {board.phase === 'vote' && (
          <button
            className="btn btn-primary"
            onClick={async () => {
              await post('/api/host/question', { id: q.id, lock_areas: true });
              reload();
            }}
          >
            Avslutt og lås ett forslag per område
          </button>
        )}
        {board.phase !== 'answer' && (
          <button
            className="btn btn-quiet"
            onClick={async () => {
              await post('/api/host/question', { id: q.id, phase: board.phase === 'result' ? 'vote' : 'answer' });
              reload();
            }}
          >
            Gå et steg tilbake
          </button>
        )}
        <span className="answer-meta">
          Prioritert: {prio.length} (mål: {min} til {max})
        </span>
        <button
          className={`btn ${q.locked ? 'btn-secondary' : 'btn-primary'}`}
          onClick={async () => {
            await post('/api/host/question', { id: q.id, locked: !q.locked });
            reload();
          }}
        >
          {q.locked ? 'Lås opp' : 'Lås områder og deltakere'}
        </button>
      </div>

      <div className="board">
        {board.areas.map((a) => (
          <div key={a.name} className={`board-col${a.prioritized ? ' prio' : ''}`}>
            <p className="goal-label">{a.name}</p>
            <label className="check small">
              <input
                type="checkbox"
                checked={a.prioritized}
                disabled={q.locked || (!a.prioritized && prio.length >= max)}
                onChange={async (e) => {
                  await kvSet(q.id, [{ key: `area:${a.name}`, value: info(a, { prioritized: e.target.checked }) }]);
                  reload();
                }}
              />
              Prioritert område
            </label>
            <ul>
              {a.proposals.map((p) => (
                <li key={p.id} className={`idea${a.winner_id === p.id && board.phase === 'result' ? ' marked' : ''}`}>
                  <span className="answer-text">{p.text}</span>
                  <span className="answer-meta">
                    {p.author}
                    {p.other ? `. ${p.other}` : ''}
                    {a.needsVote ? `. ${p.votes} ${p.votes === 1 ? 'stemme' : 'stemmer'}` : ''}
                  </span>
                  {board.phase === 'result' && a.needsVote && a.winner_id !== p.id && !q.locked && (
                    <button
                      className="link-btn"
                      onClick={async () => {
                        await kvSet(q.id, [{ key: `area:${a.name}`, value: info(a, { winner_id: p.id, representative: p.text }) }]);
                        reload();
                      }}
                    >
                      Velg denne i stedet
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {(a.prioritized || board.phase === 'result') && (
              <>
                <p className="goal-ms-label">Representativ oppgave</p>
                <Live
                  value={a.representative}
                  rows={2}
                  disabled={q.locked}
                  onSave={async (t) => {
                    await kvSet(q.id, [{ key: `area:${a.name}`, value: info(a, { representative: t }) }]);
                    reload();
                  }}
                />
              </>
            )}
          </div>
        ))}
      </div>

      {prio.length > 0 && (
        <>
          <p className="side-label">Område per deltaker</p>
          <div className="plan-scroll">
            <table className="plan-table compact">
              <tbody>
                {people.map((n) => (
                  <tr key={n}>
                    <td>{n}</td>
                    <td>
                      <select
                        value={board.assignments[n] || ''}
                        disabled={q.locked}
                        onChange={async (e) => {
                          await kvSet(q.id, [{ key: `person:${n}`, value: e.target.value ? { area: e.target.value } : null }]);
                          reload();
                        }}
                      >
                        <option value="">Ikke tildelt</option>
                        {prio.map((a) => (
                          <option key={a.name} value={a.name}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

export function Plan30Host({ q, data, reload }) {
  const p = plan30(q, ctxOf(data));
  const people = q.config?.owners || WORKSHOP.participants || [];
  const setRow = async (r, patch) => {
    await kvSet(q.id, [{ key: `exp:${r.id}`, value: { title: r.title || '', owner: r.owner || '', deliverable: r.deliverable || '', due: r.due || '', ...patch } }]);
    reload();
  };
  const setMeta = async (patch) => {
    await kvSet(q.id, [{ key: 'meta', value: { ...p.meta, ...patch } }]);
    reload();
  };
  return (
    <>
      <div className="plan-scroll">
        <table className="plan-table">
          <thead>
            <tr>
              <th>Eksperiment</th>
              <th>Eier</th>
              <th>Første leveranse</th>
              {p.showDue && <th>Frist</th>}
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r) => (
              <tr key={r.id}>
                <td>
                  {p.free ? (
                    <Live value={r.title} input max={80} placeholder={r.label} disabled={q.locked} onSave={(t) => setRow(r, { title: t })} />
                  ) : (
                    <>
                      <strong>{r.title}</strong>
                      <span className="answer-meta">{r.label}</span>
                    </>
                  )}
                </td>
                <td>
                  <select value={r.owner || ''} disabled={q.locked} onChange={(e) => setRow(r, { owner: e.target.value })}>
                    <option value="">Velg eier</option>
                    {people.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <Live value={r.deliverable} input max={120} disabled={q.locked} onSave={(t) => setRow(r, { deliverable: t })} />
                </td>
                {p.showDue && (
                  <td>
                    <input type="date" value={r.due || ''} disabled={q.locked} onChange={(e) => setRow(r, { due: e.target.value })} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!p.rows.length && <p className="muted">Ingen eksperimenter ennå.</p>}
      <div className="plan-grid">
        <label className="plan-field" style={{ display: p.metaFields.includes('next_meeting') ? undefined : 'none' }}>
          <span>Neste møte</span>
          <input type="date" value={p.meta.next_meeting || ''} disabled={q.locked} onChange={(e) => setMeta({ next_meeting: e.target.value })} />
        </label>
        <label className="plan-field" style={{ display: p.metaFields.includes('demo') ? undefined : 'none' }}>
          <span>Demo av resultater</span>
          <input type="date" value={p.meta.demo || ''} disabled={q.locked} onChange={(e) => setMeta({ demo: e.target.value })} />
        </label>
        {p.metaFields.includes('share') && (
          <label className="plan-field wide-field">
            <span>Hvordan deler vi med Consulting?</span>
            <Live value={p.meta.share} rows={2} max={200} disabled={q.locked} onSave={(t) => setMeta({ share: t })} />
          </label>
        )}
      </div>
      <button
        className={`btn ${q.locked ? 'btn-secondary' : 'btn-primary'}`}
        onClick={async () => {
          await post('/api/host/question', { id: q.id, locked: !q.locked });
          reload();
        }}
      >
        {q.locked ? 'Lås opp planen' : 'Lås planen'}
      </button>
    </>
  );
}

export { AreaColumns };
