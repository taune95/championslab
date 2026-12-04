'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WORKSHOP } from '@/lib/config';
import { ownerLabel } from '@/lib/pairs';
import { SummaryView, PlanTable } from '@/components/Flow';
import { sourceId, visible, summary, planRows, buildSteps } from '@/lib/flow';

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
    const ctx = { ...data, votes: data.votes || [], plan: data.plan || [], volunteers: data.volunteers || [] };
    const all = data.categories.flatMap((c) => c.questions.map((q) => ({ ...q, category: c })));
    const st = data.state;
    if (!fixedId && st?.view === 'summary') {
      const c = data.categories.find((x) => x.id === st.active_category_id);
      return { summaryTitle: `Oppsummering av ${c?.title || ''}`, sections: summary(ctx, st.active_category_id) };
    }
    if (!fixedId && st?.view === 'final') return { summaryTitle: 'Resultat av workshopen', sections: summary(ctx, null) };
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
    const rs = visible(data.responses, sourceId(q));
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
    return { q, number, items, voters, confirmed, max, showCounts };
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

      {view?.sections && (
        <section className="pscreen-body pscreen-summary">
          <SummaryView title={view.summaryTitle} sections={view.sections} />
        </section>
      )}

      {view?.q && view.plan && (
        <section className="pscreen-body">
          <p className="pscreen-cat">{view.q.category.title}</p>
          <h1>{view.q.text}</h1>
          <PlanTable rows={view.plan} />
        </section>
      )}

      {view?.q && !view.plan && (
        <section className="pscreen-body">
          <p className="pscreen-cat">
            {view.q.category.title}
            {view.number ? `. Spørsmål ${view.number}` : ''}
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
