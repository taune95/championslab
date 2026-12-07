'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WORKSHOP } from '@/lib/config';
import { ownerLabel } from '@/lib/pairs';
import { SummaryView, PlanTable } from '@/components/Flow';
import { sourceId, visible, summary, planRows, buildSteps, goalsOf, goalVoteFor, boardData, actionCards, ownershipRows, fmtDue } from '@/lib/flow';
import { BoardColumns } from '@/components/Kinds';
import { CardFields } from '@/components/HostKinds';
import { PresentCard, SortColumns, AreaColumns, Plan30Table, ReportView, PinnedBanner } from '@/components/Engine';
import { presentCards, sortBoard, areaBoard, plan30, report, pinned, sourcesOf } from '@/lib/kinds';

// Storskjerm. Når verten styrer fremdriften, viser skjermen steget deltakerne følger.
// Ellers følger den spørsmålet verten sist startet eller avsluttet prioritering på (eller ?q=).
export default function PriorityScreen() {
  const [data, setData] = useState(null);
  const [fixedId, setFixedId] = useState(null);
  const [showLive, setShowLive] = useState(true);
  const fitRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/host/data', { cache: 'no-store' });
      if (r.status === 401) {
        window.location.replace('/');
        return;
      }
      const d = await r.json();
      if (r.ok) setData(d);
    } catch {}
  }, []);

  useEffect(() => {
    const q = Number(new URLSearchParams(window.location.search).get('q'));
    if (q) setFixedId(q);
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const ctx = { ...data, votes: data.votes || [], plan: data.plan || [], volunteers: data.volunteers || [], kv: data.kv || [] };
    const structured = data.questions?.some((x) => ['sortboard', 'areaboard', 'plan30'].includes(x.kind));
    const all = data.categories.flatMap((c) => c.questions.map((q) => ({ ...q, category: c })));
    const st = data.state;
    if (!fixedId && st?.view === 'summary') {
      const c = data.categories.find((x) => x.id === st.active_category_id);
      return { summaryTitle: `Oppsummering av ${c?.title || ''}`, sections: summary(ctx, st.active_category_id) };
    }
    if (!fixedId && st?.view === 'final') return structured ? { report: report(ctx) } : { summaryTitle: 'Resultat av workshopen', sections: summary(ctx, null) };
    let q = fixedId ? all.find((x) => x.id === fixedId) : null;
    if (!q && st?.view === 'question') q = all.find((x) => x.id === st.active_question_id);
    if (!q) {
      const active = all
        .filter((x) => x.phase === 'vote' || x.phase === 'result')
        .sort((a, b) => {
          if (a.phase !== b.phase) return a.phase === 'vote' ? -1 : 1;
          return String(b.phase_changed_at || '').localeCompare(String(a.phase_changed_at || ''));
        });
      q = active[0];
    }
    if (!q) return { empty: true };

    const number = buildSteps(data.categories, data.questions || all).steps.find((s) => s.question_id === q.id)?.number;
    if (q.kind === 'plan') return { q, number, plan: planRows(q, data.responses, ctx.plan, ctx.volunteers) };
    const pin = pinned(ctx);
    if (q.kind === 'present') {
      const cards = presentCards(q, ctx);
      return {
        q, number, special: 'present', cards, pin, ff: q.config?.facilitator_field ? { label: q.config.facilitator_field.label, text: q.facilitator_text || '', locked: q.locked } : null,
        idx: Math.min(st?.present_index || 0, Math.max(0, cards.length - 1)), timer: q.config?.timer || null, started: st?.timer_started_at,
      };
    }
    if (q.kind === 'info') return { q, number, special: 'info', pin, title: q.config?.title || q.text, body: q.facilitator_text || q.config?.body || '' };
    if (q.kind === 'sortboard') return { q, number, special: 'sortboard', pin, board: sortBoard(q, ctx) };
    if (q.kind === 'areaboard') return { q, number, special: 'areaboard', pin, board: areaBoard(q, ctx) };
    if (q.kind === 'plan30') return { q, number, special: 'plan30', pin, p30: plan30(q, ctx) };
    if (q.kind === 'story') {
      const items = visible(data.responses, q.id);
      return { q, number, special: 'story', items, idx: Math.min(st?.present_index || 0, Math.max(0, items.length - 1)) };
    }
    if (q.kind === 'milestones') return { q, number, special: 'milestones', goals: goalsOf(goalVoteFor(q, ctx.questions), ctx.responses, ctx.votes) };
    if (q.kind === 'board') return { q, number, special: 'board', ...boardData(q, ctx) };
    if (q.kind === 'actioncard') {
      const { cards } = actionCards(q, ctx);
      return { q, number, special: 'actioncard', cards, idx: Math.min(st?.present_index || 0, Math.max(0, cards.length - 1)), timer: q.config?.timer || 60, started: st?.timer_started_at };
    }
    if (q.kind === 'ownership') return { q, number, special: 'ownership', rows: ownershipRows(q, ctx), turn: st?.turn_name, rules: q.config?.rules };
    const rs = sourcesOf(q)
      .flatMap((sid) => visible(data.responses, sid))
      .filter((r) => !r.fields?.fixed)
      .map((r) => (r.fields?.task ? { ...r, answer: r.fields.task } : r));
    const votes = (data.votes || []).filter((v) => v.question_id === q.id);
    const count = {};
    for (const v of votes) count[v.response_id] = (count[v.response_id] || 0) + 1;
    const voters = new Set(votes.map((v) => v.voter_id)).size;
    const confirmed = (data.confirmations || []).filter((c) => c.question_id === q.id).length;
    const order = (g) => WORKSHOP.groups.indexOf(g) + 1 || 999;
    const showCounts = q.phase === 'result' || (q.phase === 'vote' && showLive);
    // Flest stemmer øverst når stemmetallene vises. Ellers fast rekkefølge etter gruppe.
    const items = rs
      .map((r) => ({ ...r, votes: count[r.id] || 0 }))
      .sort((a, b) =>
        showCounts
          ? b.votes - a.votes || order(a.group_name) - order(b.group_name)
          : order(a.group_name) - order(b.group_name) || a.created_at.localeCompare(b.created_at)
      );
    const max = Math.max(1, ...items.map((x) => x.votes));
    const polished = q.config?.polished && q.phase === 'result' ? q.facilitator_text || '' : null;
    return { q, number, items, voters, confirmed, max, showCounts, polished };
  }, [data, fixedId, showLive]);

  // Krymper teksten til alt får plass på skjermen uten å bla
  const fit = useCallback(() => {
    const el = fitRef.current;
    if (!el) return;
    let f = 1;
    el.style.setProperty('--fit', '1');
    const avail = window.innerHeight - el.getBoundingClientRect().top - 24;
    for (let i = 0; i < 8; i++) {
      const h = el.scrollHeight;
      if (h <= avail) break;
      f = Math.max(0.45, f * (avail / h) * 0.97);
      el.style.setProperty('--fit', String(f));
      if (f === 0.45) break;
    }
  }, []);

  useLayoutEffect(() => {
    fit();
  }, [view, fit]);

  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  return (
    <main className="pscreen">
      <header className="pscreen-top">
        <img src="/bdo-logo.svg" alt="BDO" className="logo" />
        <label className="check pscreen-toggle">
          <input type="checkbox" checked={showLive} onChange={(e) => setShowLive(e.target.checked)} />
          Vis stemmer underveis
        </label>
      </header>

      <div ref={fitRef} className="pscreen-fit">
      {!view && <p className="pscreen-empty">Henter ...</p>}
      {view?.empty && (
        <div className="pscreen-empty">
          <h1>Ingen prioritering er startet ennå</h1>
          <p className="lead">Trykk «Start prioritering» på et spørsmål i vertspanelet. Denne skjermen følger etter automatisk.</p>
        </div>
      )}

      {view?.report && (
        <section className="pscreen-body pscreen-summary">
          <ReportView rep={view.report} />
        </section>
      )}

      {view?.sections && (
        <section className="pscreen-body pscreen-summary">
          <SummaryView title={view.summaryTitle} sections={view.sections} />
        </section>
      )}

      {view?.special && <Special view={view} />}

      {view?.q && view.plan && !view.special && (
        <section className="pscreen-body">
          <p className="pscreen-cat">{view.q.category.title}</p>
          <h1>{view.q.text}</h1>
          <PlanTable rows={view.plan} />
        </section>
      )}

      {view?.q && !view.plan && !view.special && (
        <section className="pscreen-body">
          <p className="pscreen-cat">
            {view.q.category.title}
            {view.number ? ` · Spørsmål ${view.number}` : ''}
          </p>
          <h1>{view.q.text}</h1>
          <p className="pscreen-status">
            {view.q.phase === 'vote' && (
              <>
                <span className="dot" aria-hidden /> Velg dine {Math.min(view.q.votes_per_person || WORKSHOP.votesPerPerson || 3, view.items.length)}{' '}
                viktigste på mobilen og trykk «Bekreft valgene». {view.confirmed}{' '}
                {view.confirmed === 1 ? 'person' : 'personer'} har bekreftet.
              </>
            )}
            {view.q.phase === 'result' && (
              <>
                Resultat. {view.voters} {view.voters === 1 ? 'person' : 'personer'} stemte.
              </>
            )}
            {view.q.phase === 'answer' && view.q.kind === 'vote' && <>Avstemmingen åpner snart. {view.items.length} forslag.</>}
            {view.q.phase === 'answer' && view.q.kind !== 'vote' && <>Gruppene sender inn forslag. {view.items.length} forslag så langt.</>}
          </p>

          {view.polished !== null && view.polished !== undefined && (
            <div className="polished on-screen">
              <p className="polished-label">{view.q.config?.polished_label || 'Pusset versjon'}</p>
              <p className="polished-text">{view.polished || 'Fasilitator pusser på formuleringen ...'}</p>
            </div>
          )}
          <ol
            className={`pscreen-list${view.q.phase === 'result' ? ' result' : ''}${view.items.length > 6 ? ' two-col' : ''}`}
            style={view.items.length > 6 ? { gridTemplateRows: `repeat(${Math.ceil(view.items.length / 2)}, auto)` } : undefined}
          >
            {view.items.map((it, i) => (
              <li key={it.id} className={view.q.phase === 'result' && i < 3 && it.votes > 0 ? 'top' : ''}>
                <span className="rank">{i + 1}</span>
                <span className="rank-body">
                  <span className="pscreen-text">{it.answer}</span>
                  {view.showCounts && (
                    <span className="bar">
                      <span className="bar-fill" style={{ width: `${(it.votes / view.max) * 100}%` }} />
                    </span>
                  )}
                  <span className="answer-meta">
                    {(WORKSHOP.pairs || {})[it.group_name] || WORKSHOP.groups.length === 1
                      ? ownerLabel(it.group_name)
                      : it.author
                        ? `${it.author}, ${it.group_name}`
                        : it.group_name}
                    {view.showCounts ? `, ${it.votes} ${it.votes === 1 ? 'stemme' : 'stemmer'}` : ''}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      </div>
    </main>
  );
}

// Storskjermvisninger for de nye spørsmålstypene
function Special({ view }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!view.started) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [view.started]);
  const head = (
    <>
      <p className="pscreen-cat">
        {view.q.category.title}
        {view.number ? ` · Spørsmål ${view.number}` : ''}
      </p>
      <h1>{view.q.text}</h1>
    </>
  );

  const pinBox = view.pin && view.pin.text && (view.q.category.sort_order ?? 0) > view.pin.after ? <PinnedBanner pinned={view.pin} category={view.q.category} /> : null;

  if (view.special === 'present') {
    const c = view.cards[view.idx];
    const started = view.started ? new Date(view.started).getTime() : null;
    const left = view.timer ? (started ? Math.max(0, view.timer - Math.floor((now - started) / 1000)) : view.timer) : null;
    return (
      <section className="pscreen-body">
        {head}
        {pinBox}
        {!c && <p className="pscreen-status">Kortene vises her når svarene er sendt inn.</p>}
        {c && (
          <>
            <div className="action-top">
              <p className="pscreen-status">
                Kort {view.idx + 1} av {view.cards.length}
              </p>
              {view.timer && <span className={`timer${started && left <= 10 ? ' low' : ''}${started && left === 0 ? ' done' : ''}`}>{left} s</span>}
            </div>
            {view.timer && started && (
              <span className="timer-bar">
                <span className="timer-fill" style={{ width: `${(left / view.timer) * 100}%` }} />
              </span>
            )}
            <PresentCard card={c} big />
          </>
        )}
        {view.ff && (
          <div className="pinned on-screen">
            <p className="pinned-label">{view.ff.label}</p>
            <p className="pinned-text">{view.ff.text || 'Skrives nå ...'}</p>
          </div>
        )}
      </section>
    );
  }

  if (view.special === 'info') {
    return (
      <section className="pscreen-body">
        {head}
        {(view.body || '').trim() && (
          <article className="info-card big">
            {view.title && view.title !== view.q.text && <p className="present-title">{view.title}</p>}
            <p className="info-body">{view.body}</p>
          </article>
        )}
      </section>
    );
  }

  if (view.special === 'sortboard') {
    return (
      <section className="pscreen-body">
        {head}
        <SortColumns board={view.board} big />
      </section>
    );
  }

  if (view.special === 'areaboard') {
    return (
      <section className="pscreen-body">
        {head}
        {pinBox}
        <AreaColumns board={view.board} showVotes big />
      </section>
    );
  }

  if (view.special === 'plan30') {
    return (
      <section className="pscreen-body">
        {head}
        {pinBox}
        <Plan30Table plan={view.p30} />
      </section>
    );
  }

  if (view.special === 'story') {
    const s = view.items[view.idx];
    return (
      <section className="pscreen-body">
        {head}
        {!s && <p className="pscreen-status">Sakene vises her når de er sendt inn.</p>}
        {s && (
          <article className="story-card big">
            <p className="story-kicker">Intranett · Consulting · desember 2027</p>
            <h2>{s.fields?.title || s.answer}</h2>
            {s.fields?.lead && <p className="story-lead">{s.fields.lead}</p>}
            <p className="answer-meta">
              {s.author || s.group_name}. Sak {view.idx + 1} av {view.items.length}
            </p>
          </article>
        )}
      </section>
    );
  }

  if (view.special === 'milestones') {
    return (
      <section className="pscreen-body">
        {head}
        <div className="goal-cards big">
          {view.goals.map((g) => (
            <article key={g.id} className="goal-card">
              <p className="goal-label">{g.label}</p>
              <p className="goal-text">{g.text}</p>
              <p className="goal-ms-label">Milepæl om tre måneder</p>
              <p className={g.milestone ? 'goal-ms' : 'goal-ms muted'}>{g.milestone || 'Skrives nå ...'}</p>
            </article>
          ))}
        </div>
      </section>
    );
  }

  if (view.special === 'board') {
    return (
      <section className="pscreen-body">
        {head}
        <BoardColumns goals={view.goals} cards={view.cards} big />
      </section>
    );
  }

  if (view.special === 'actioncard') {
    const c = view.cards[view.idx];
    const started = view.started ? new Date(view.started).getTime() : null;
    const left = started ? Math.max(0, view.timer - Math.floor((now - started) / 1000)) : view.timer;
    return (
      <section className="pscreen-body">
        {head}
        {!c && <p className="pscreen-status">Tiltakskortene vises her når de er lagret.</p>}
        {c && (
          <article className="action-card big">
            <div className="action-top">
              <p className="goal-label">
                {c.goal?.label}, {c.owner}. Kort {view.idx + 1} av {view.cards.length}
              </p>
              <span className={`timer${started && left <= 10 ? ' low' : ''}${started && left === 0 ? ' done' : ''}`}>
                {started ? `${left} s` : `${view.timer} s`}
              </span>
            </div>
            {started && (
              <span className="timer-bar">
                <span className="timer-fill" style={{ width: `${(left / view.timer) * 100}%` }} />
              </span>
            )}
            <h2>{c.fields.tiltak || c.text}</h2>
            {c.goal && (
              <p className="muted">
                Mål: {c.goal.text}
                {c.goal.milestone ? `. Milepæl: ${c.goal.milestone}` : ''}
              </p>
            )}
            <CardFields c={c} />
          </article>
        )}
      </section>
    );
  }

  if (view.special === 'ownership') {
    return (
      <section className="pscreen-body">
        {head}
        <p className="pscreen-status">{view.q.locked ? 'Listen er låst.' : view.turn ? `Nå velger ${view.turn}.` : 'Alle kan velge.'}</p>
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
              {view.rows.map((r) => (
                <tr key={r.id} className={r.status === 'parked' ? 'parked' : ''}>
                  <td>
                    <strong>{r.tiltak}</strong>
                    {r.goal && <span className="answer-meta">{r.goal}</span>}
                  </td>
                  <td>{r.status === 'parked' ? 'Parkert' : r.owner || ''}</td>
                  <td>{r.first_step}</td>
                  <td>{fmtDue(r.due)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {view.rules && <div className="rules-footer on-screen">{view.rules}</div>}
      </section>
    );
  }
  return null;
}
