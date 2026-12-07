'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header, { logout } from '@/components/Header';
import { WORKSHOP } from '@/lib/config';
import { SummaryView } from '@/components/Flow';
import { buildSteps, stepKey, summary, visible, voteCounts, linkOptions, planRows } from '@/lib/flow';
import { expectedOwners, ownerLabel } from '@/lib/pairs';
import { PresentControls, PolishedEditor, MilestoneEditor, BoardHost, ActionCardsHost, OwnershipHost } from '@/components/HostKinds';
import { actionCards } from '@/lib/flow';
import { FormHost, PresentHost, InfoHost, SortBoardHost, AreaBoardHost, Plan30Host } from '@/components/EngineHost';
import { StepBadge, ReportView } from '@/components/Engine';
import { report, experiments } from '@/lib/kinds';

const clock = (d) => d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const time = (iso) => new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) alert(d.error || 'Noe gikk galt');
  return r.ok;
}

export default function HostPage() {
  const [data, setData] = useState(null);
  const [view, setView] = useState(null); // { type: 'cat' | 'summary' | 'final', id }
  const [updated, setUpdated] = useState(null);
  const [online, setOnline] = useState(true);
  const [big, setBig] = useState(false);
  const [fresh, setFresh] = useState(() => new Set());
  const [pptBusy, setPptBusy] = useState(false);
  const seen = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/host/data', { cache: 'no-store' });
      if (r.status === 401) {
        window.location.replace('/');
        return;
      }
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);

      // Marker svar som er kommet inn siden forrige oppdatering
      if (seen.current) {
        const newIds = d.responses.filter((x) => !seen.current.has(x.id)).map((x) => x.id);
        if (newIds.length) {
          setFresh((prev) => new Set([...prev, ...newIds]));
          setTimeout(() => {
            setFresh((prev) => {
              const s = new Set(prev);
              newIds.forEach((id) => s.delete(id));
              return s;
            });
          }, 8000);
        }
      }
      seen.current = new Set(d.responses.map((x) => x.id));

      setData(d);
      setUpdated(new Date());
      setOnline(true);
      setView((v) => v ?? (d.categories[0] ? { type: 'cat', id: d.categories[0].id } : null));
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000); // live: henter nye svar hvert tredje sekund
    return () => clearInterval(t);
  }, [load]);

  const ctx = useMemo(
    () =>
      data && {
        categories: data.categories,
        questions: data.questions,
        responses: data.responses,
        votes: data.votes || [],
        plan: data.plan || [],
        kv: data.kv || [],
        state: data.state,
        volunteers: data.volunteers || [],
      },
    [data]
  );
  const flow = useMemo(() => (data ? buildSteps(data.categories, data.questions) : { steps: [], totalQuestions: 0 }), [data]);
  const activeKey = stepKey(data?.state);
  const activeIndex = flow.steps.findIndex((s) => s.key === activeKey);
  const numberOf = (qid) => flow.steps.find((s) => s.question_id === qid)?.number;

  const single = WORKSHOP.groups.length === 1;
  const activeGroups = single
    ? new Set((data?.responses || []).map((r) => r.author).filter(Boolean)).size
    : new Set((data?.responses || []).map((r) => r.group_name)).size;
  const groupTotal = single ? (WORKSHOP.participants || []).length || '?' : WORKSHOP.groups.length;
  const countFor = (cat) =>
    cat.questions.reduce((sum, q) => sum + (data?.responses || []).filter((r) => r.question_id === q.id && !r.merged_into).length, 0);

  async function go(step) {
    if (!step) return;
    await post('/api/host/state', { view: step.view, question_id: step.question_id, category_id: step.category_id });
    setView(step.view === 'final' ? { type: 'final' } : step.view === 'summary' ? { type: 'summary', id: step.category_id } : { type: 'cat', id: step.category_id });
    load();
  }

  async function stopFlow() {
    if (!confirm('Vil du slutte å styre deltakerne? De kan da navigere fritt mellom åpne kategorier.')) return;
    await post('/api/host/state', { view: null });
    load();
  }

  async function toggle(c) {
    await post('/api/host/category', { id: c.id, is_open: !c.is_open });
    load();
  }

  // Lager PowerPoint i nettleseren, bygget på BDOs offisielle mal
  async function downloadPptx() {
    if (!data) return;
    setPptBusy(true);
    try {
      const [{ default: JSZip }, { buildDeck }, tpl] = await Promise.all([
        import('jszip'),
        import('@/lib/pptx-export'),
        fetch('/bdo-mal.pptx').then((r) => {
          if (!r.ok) throw new Error('Fant ikke malfilen bdo-mal.pptx');
          return r.arrayBuffer();
        }),
      ]);
      const now = new Date();
      const blob = await buildDeck(JSZip, tpl, {
        title: WORKSHOP.title,
        dateText: now.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }),
        groups: WORKSHOP.groups,
        categories: data.categories,
        responses: data.responses.filter((r) => !r.merged_into),
        votes: data.votes || [],
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workshop-svar-${now.toISOString().slice(0, 10)}.pptx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      alert(`Klarte ikke å lage PowerPoint: ${err.message || err}`);
    } finally {
      setPptBusy(false);
    }
  }

  async function resetAll() {
    const answer = prompt('Dette sletter ALLE svar, stemmer og handlingsplanen. Skriv SLETT for å bekrefte.');
    if (answer !== 'SLETT') return;
    await post('/api/host/reset', { confirm: 'SLETT' });
    load();
  }

  const cat = view?.type !== 'final' ? data?.categories.find((c) => c.id === view?.id) : null;
  const activeStep = flow.steps[activeIndex];

  return (
    <div className={`page host${big ? ' big' : ''}`}>
      <Header title="Vertspanel">
        <span className={`live${online ? '' : ' offline'}`}>
          <span className="dot" aria-hidden />
          {online ? `Live, oppdatert ${updated ? clock(updated) : ''}` : 'Mistet kontakt, prøver igjen'}
        </span>
        <a className="btn btn-secondary" href="/vert/skjerm" target="_blank" rel="noreferrer">
          Vis QR-kode
        </a>
        <a className="btn btn-secondary" href="/vert/prioritering" target="_blank" rel="noreferrer">
          Storskjerm
        </a>
        <button className="btn btn-quiet" onClick={logout}>
          Logg ut
        </button>
      </Header>

      {!data && <p className="content muted">Henter data ...</p>}

      {data && (
        <div className="host-layout">
          <aside className="sidebar">
            <div className="stats">
              <div>
                <strong>{data.responses.filter((r) => !r.merged_into).length}</strong>
                <span>svar totalt</span>
              </div>
              <div>
                <strong>
                  {activeGroups}/{groupTotal}
                </strong>
                <span>{single ? 'personer har svart' : 'grupper har svart'}</span>
              </div>
            </div>

            <p className="side-label">Faser og kategorier</p>
            <ul className="cat-list">
              {data.categories.map((c) => (
                <li key={c.id} className={view?.type === 'cat' && c.id === view.id ? 'active' : ''}>
                  <div className="cat-col">
                    <button className="cat-select" onClick={() => setView({ type: 'cat', id: c.id })}>
                      <span>{c.title}</span>
                      <span className="count">{countFor(c)}</span>
                    </button>
                    {c.questions.some((q) => q.summary_label) && (
                      <button
                        className={`cat-sub${view?.type === 'summary' && view.id === c.id ? ' on' : ''}`}
                        onClick={() => setView({ type: 'summary', id: c.id })}
                      >
                        Oppsummering
                      </button>
                    )}
                  </div>
                  <label className="switch">
                    <input type="checkbox" checked={c.is_open} onChange={() => toggle(c)} />
                    <span>{c.is_open ? 'Åpen' : 'Stengt'}</span>
                  </label>
                </li>
              ))}
              <li className={view?.type === 'final' ? 'active' : ''}>
                <button className="cat-select" onClick={() => setView({ type: 'final' })}>
                  <span>Sluttrapport</span>
                </button>
              </li>
            </ul>

            <p className="side-label">Last ned</p>
            <button className="btn btn-primary btn-wide" onClick={downloadPptx} disabled={pptBusy || !data.responses.length}>
              {pptBusy ? 'Lager PowerPoint ...' : 'PowerPoint (BDO-mal)'}
            </button>
            <a className="btn btn-secondary btn-wide" href="/api/host/export?format=plan">
              Handlingsplan (Excel)
            </a>
            <a className="btn btn-secondary btn-wide" href="/api/host/export?format=csv">
              Alle svar (Excel)
            </a>
            <a className="btn btn-secondary btn-wide" href="/api/host/export?format=md">
              Resultat til Claude (Markdown)
            </a>
            <a className="btn btn-secondary btn-wide" href="/vert/rapport" target="_blank" rel="noreferrer">
              Sluttrapport (PDF og JSON)
            </a>

            <p className="side-label">Visning</p>
            <label className="check">
              <input type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} />
              Stor tekst for storskjerm
            </label>

            <button className="link-btn danger reset" onClick={resetAll}>
              Slett alle svar (etter testing)
            </button>
          </aside>

          <main className="host-main">
            <div className="flowbar">
              <div className="flowbar-now">
                <p className="side-label">Deltakerne følger</p>
                <strong>{activeStep ? activeStep.label : 'Ingen styring. Deltakerne velger selv blant åpne kategorier.'}</strong>
              </div>
              <div className="flowbar-actions">
                <button className="btn btn-secondary" disabled={activeIndex <= 0} onClick={() => go(flow.steps[activeIndex - 1])}>
                  Forrige
                </button>
                <select
                  value={activeKey || ''}
                  onChange={(e) => go(flow.steps.find((s) => s.key === e.target.value))}
                  aria-label="Velg steg"
                >
                  <option value="" disabled>
                    Velg steg ...
                  </option>
                  {flow.steps.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label.length > 70 ? s.label.slice(0, 68) + ' ...' : s.label}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn-primary"
                  disabled={activeIndex >= flow.steps.length - 1}
                  onClick={() => go(flow.steps[activeIndex + 1])}
                >
                  {activeIndex < 0 ? 'Start' : 'Neste'}
                </button>
                {activeKey && (
                  <button className="btn btn-quiet" onClick={stopFlow}>
                    Stopp styring
                  </button>
                )}
              </div>
            </div>

            {view?.type === 'final' && (
              <>
                <StepButton active={activeKey === 'final'} onClick={() => go(flow.steps.find((s) => s.key === 'final'))} />
                {data.questions.some((x) => ['sortboard', 'areaboard', 'plan30'].includes(x.kind)) ? (
                  <ReportView rep={report(ctx)} />
                ) : (
                  <SummaryView title="Resultat av workshopen" sections={summary(ctx, null)} />
                )}
              </>
            )}

            {view?.type === 'summary' && cat && (
              <>
                <StepButton active={activeKey === `s-${cat.id}`} onClick={() => go(flow.steps.find((s) => s.key === `s-${cat.id}`))} />
                <SummaryView title={`Oppsummering av ${cat.title}`} sections={summary(ctx, cat.id)} />
              </>
            )}

            {view?.type === 'cat' && !cat && <p className="muted">Ingen kategorier ennå. Legg dem inn i Supabase.</p>}
            {view?.type === 'cat' && cat && (
              <>
                <div className="cat-head">
                  <h1>{cat.title}</h1>
                  <span className={`status${cat.is_open ? ' open' : ''}`}>
                    {cat.is_open ? 'Åpen for deltakerne' : 'Stengt for deltakerne'}
                  </span>
                </div>
                {cat.description && <p className="lead">{cat.description}</p>}
                {cat.questions.map((q) => (
                  <HostQuestion
                    key={q.id}
                    q={q}
                    number={numberOf(q.id)}
                    data={data}
                    ctx={ctx}
                    fresh={fresh}
                    active={activeKey === `q-${q.id}`}
                    onActivate={() => go(flow.steps.find((s) => s.key === `q-${q.id}`))}
                    reload={load}
                  />
                ))}
              </>
            )}
          </main>
        </div>
      )}
    </div>
  );
}

function StepButton({ active, onClick }) {
  return active ? (
    <p className="active-tag">Vises for deltakerne nå</p>
  ) : (
    <button className="btn btn-secondary step-btn" onClick={onClick}>
      Vis for deltakerne
    </button>
  );
}

function HostQuestion({ q, number, data, ctx, fresh, active, onActivate, reload }) {
  const phase = q.phase || 'answer';
  const kind = q.kind || 'text';
  const feedsVote = data.questions.some((x) => x.kind === 'vote' && x.source_question_id === q.id);
  const feedsPlan = data.questions.some((x) => x.kind === 'plan' && x.source_question_id === q.id);
  // Når workshopen har egne avstemmingsspørsmål, stemmer man ikke direkte på fritekstspørsmålene
  const structured = data.questions.some((x) => x.kind && x.kind !== 'text');
  const inlineVote = kind === 'text' && !feedsVote && !structured;
  const isVote = kind === 'vote' || (inlineVote && phase !== 'answer');
  const multi = kind === 'vote' && q.config?.sources?.length;
  const srcId = kind === 'vote' ? q.source_question_id : q.id;
  const srcQ = multi ? null : data.questions.find((x) => x.id === srcId);
  const items = (multi ? q.config.sources.flatMap((id) => visible(data.responses, id)) : visible(data.responses, srcId))
    .filter((r) => !r.fields?.fixed)
    .map((r) => (r.fields?.task && kind === 'vote' ? { ...r, answer: r.fields.task } : r));
  const fixedExp = multi ? experiments(q, ctx).filter((e) => e.fixed) : [];
  const counts = voteCounts(data.votes || [], q.id);
  const voters = new Set((data.votes || []).filter((v) => v.question_id === q.id).map((v) => v.voter_id)).size;
  const confirmedCount = (data.confirmations || []).filter((c) => c.question_id === q.id).length;
  const expected = expectedOwners(q);
  const waiting = !['text', 'story', 'board', 'form'].includes(kind) || isVote || (kind === 'form' && !(q.config?.fields || []).length) ? [] : expected.filter((o) => !items.some((r) => r.group_name === o || r.author === o));
  const links = srcQ ? linkOptions(srcQ, data.questions, data.responses, data.votes || []) : [];

  async function setPhase(p) {
    await post('/api/host/question', { id: q.id, phase: p });
    reload();
  }
  async function setMode(m) {
    await post('/api/host/question', { id: q.id, work_mode: m });
    reload();
  }
  async function resetVotes() {
    if (!confirm('Vil du slette alle stemmer på dette spørsmålet?')) return;
    await post('/api/host/question', { id: q.id, resetVotes: true });
    reload();
  }

  const tagText =
    { story: 'Framtidssak', milestones: 'Milepæler', board: 'Idétavle', actioncard: 'Tiltakskort', ownership: q.locked ? 'Låst' : 'Eierskap', form: 'Skjema', present: 'Karusell', info: 'Fast kort', sortboard: 'Tavle', areaboard: { answer: 'Områdetavle', vote: 'Stemming pågår', result: 'Forslag låst' }[phase], plan30: q.locked ? 'Låst' : 'Plan' }[kind] ||
    (kind === 'plan' ? 'Handlingsplan' : phase === 'vote' ? 'Avstemming pågår' : phase === 'result' ? 'Resultat vises' : kind === 'vote' ? 'Klargjør forslag' : 'Svarrunde');

  return (
    <section className={`h-question phase-${phase}${active ? ' is-active' : ''}`}>
      <div className="h-qhead">
        <p className="q-index">
          Spørsmål {number}
          <span className={`phase-tag ${phase}`}>{tagText}</span>
        </p>
        <span className="count">
          {kind === 'vote' || isVote
            ? `${items.length} forslag, ${voters} har stemt, ${confirmedCount} har bekreftet`
            : kind === 'plan'
              ? ''
              : `${items.length} svar`}
        </span>
      </div>
      <h2>{q.text}</h2>
      <StepBadge question={q} />
      {fixedExp.map((e) => (
        <p key={e.id} className="ready">
          {e.label} er gitt: {e.title}
        </p>
      ))}
      {kind === 'vote' && srcQ && <p className="muted">Forslagene hentes fra: {srcQ.text}</p>}
      {['text', 'vote', 'form'].includes(kind) && Object.keys(WORKSHOP.pairs || {}).length > 0 && (
        <div className="mode-toggle" role="radiogroup" aria-label="Arbeidsform">
          <span className="answer-meta">Arbeidsform:</span>
          <button className={`mode-btn${q.work_mode !== 'pair' ? ' on' : ''}`} role="radio" aria-checked={q.work_mode !== 'pair'} onClick={() => setMode('individual')}>
            Alene
          </button>
          <button className={`mode-btn${q.work_mode === 'pair' ? ' on' : ''}`} role="radio" aria-checked={q.work_mode === 'pair'} onClick={() => setMode('pair')}>
            I par
          </button>
        </div>
      )}

      <div className="phase-actions">
        {active ? <span className="active-tag">Vises for deltakerne nå</span> : <button className="btn btn-secondary" onClick={onActivate}>Vis for deltakerne</button>}
        {(kind === 'vote' || inlineVote) && (
          <>
            {phase === 'answer' && (
              <button className="btn btn-primary" disabled={items.length < 2} onClick={() => setPhase('vote')}>
                Start avstemming
              </button>
            )}
            {phase === 'vote' && !q.config?.lock_top && (
              <button className="btn btn-primary" onClick={() => setPhase('result')}>
                Avslutt og vis resultat
              </button>
            )}
            {phase === 'vote' && q.config?.lock_top && (
              <button
                className="btn btn-primary"
                onClick={async () => {
                  await post('/api/host/question', { id: q.id, lock_winners: true });
                  reload();
                }}
              >
                {q.config.lock_top === 1 ? 'Avslutt og lås vinneren' : `Avslutt og lås de ${q.config.lock_top} øverste`}
              </button>
            )}
            {phase === 'result' && (
              <button className="btn btn-secondary" onClick={() => setPhase('vote')}>
                Åpne avstemmingen igjen
              </button>
            )}
            {phase !== 'answer' && (
              <button className="btn btn-quiet" onClick={() => setPhase('answer')}>
                {kind === 'vote' ? 'Tilbake til klargjøring' : 'Tilbake til svarrunden'}
              </button>
            )}
            {voters > 0 && (
              <button className="link-btn danger" onClick={resetVotes}>
                Nullstill stemmer
              </button>
            )}
          </>
        )}
      </div>

      {kind === 'plan' && <PlanEditor q={q} data={data} reload={reload} />}
      {kind === 'story' && <PresentControls count={items.length} state={data.state} active={active} reload={reload} />}
      {kind === 'milestones' && <MilestoneEditor q={q} data={data} reload={reload} />}
      {kind === 'board' && <BoardHost q={q} data={data} reload={reload} />}
      {kind === 'actioncard' && (
        <>
          <PresentControls count={actionCards(q, { ...ctx }).cards.length} state={data.state} active={active} timer={q.config?.timer} reload={reload} />
          <ActionCardsHost q={q} data={data} reload={reload} />
        </>
      )}
      {kind === 'ownership' && <OwnershipHost q={q} data={data} reload={reload} />}
      {kind === 'form' && <FormHost q={q} data={data} reload={reload} />}
      {kind === 'present' && <PresentHost q={q} data={data} active={active} reload={reload} />}
      {kind === 'info' && <InfoHost q={q} reload={reload} />}
      {kind === 'sortboard' && <SortBoardHost q={q} data={data} reload={reload} />}
      {kind === 'areaboard' && <AreaBoardHost q={q} data={data} reload={reload} />}
      {kind === 'plan30' && <Plan30Host q={q} data={data} reload={reload} />}
      {kind === 'vote' && q.config?.polished && phase === 'result' && <PolishedEditor q={q} reload={reload} />}

      {['text', 'story'].includes(kind) && !isVote && (
        <ItemList
          items={items}
          data={data}
          fresh={fresh}
          links={links}
          canConfirm={feedsPlan}
          grouped
          order={expected}
          reload={reload}
        />
      )}

      {kind === 'vote' && phase === 'answer' && (
        <>
          <p className="ready">Slå sammen og rediger like forslag før du starter avstemmingen.</p>
          <ItemList items={items} data={data} fresh={fresh} links={links} reload={reload} />
        </>
      )}

      {isVote && (kind !== 'vote' || phase !== 'answer') && (
        <Ranking items={items} counts={counts} q={q} canSelect={kind === 'vote'} reload={reload} />
      )}

      {kind === 'text' && phase === 'answer' && waiting.length > 0 && (
        <p className="waiting">Venter på svar fra {waiting.join(', ')}</p>
      )}
    </section>
  );
}

// Liste over svar med vertens verktøy: rediger, slå sammen, slett, koble og bekreft
function ItemList({ items, data, fresh, links, canConfirm, grouped, order = [], reload }) {
  const [picked, setPicked] = useState([]);
  const children = (id) => data.responses.filter((r) => r.merged_into === id).length;
  const linkText = (id) => data.responses.find((r) => r.id === id)?.answer;

  async function edit(r) {
    const text = prompt('Rediger svaret', r.answer);
    if (text === null || !text.trim()) return;
    await post('/api/host/response', { action: 'edit', id: r.id, text });
    reload();
  }
  async function merge() {
    const chosen = items.filter((r) => picked.includes(r.id));
    const text = prompt('Slå sammen til ett forslag. Rediger teksten om du vil:', chosen.map((r) => r.answer).join(' / '));
    if (text === null || !text.trim()) return;
    if (await post('/api/host/response', { action: 'merge', ids: chosen.map((r) => r.id), text })) setPicked([]);
    reload();
  }
  async function unmerge(r) {
    if (!confirm('Vil du angre sammenslåingen? Svarene vises hver for seg igjen.')) return;
    await post('/api/host/response', { action: 'unmerge', id: r.id });
    reload();
  }
  async function remove(r) {
    if (!confirm('Vil du slette dette svaret for alle?')) return;
    await fetch(`/api/responses?id=${r.id}`, { method: 'DELETE' });
    reload();
  }

  const groups = grouped
    ? [...new Set([...order, ...WORKSHOP.groups, ...items.map((r) => r.group_name)])].filter((g) => items.some((r) => r.group_name === g))
    : [null];

  return (
    <>
      {picked.length > 0 && (
        <div className="merge-bar">
          <span>{picked.length} valgt</span>
          <button className="btn btn-primary" disabled={picked.length < 2} onClick={merge}>
            Slå sammen valgte
          </button>
          <button className="btn btn-quiet" onClick={() => setPicked([])}>
            Avbryt
          </button>
        </div>
      )}
      <div className={grouped ? 'h-groups' : ''}>
        {groups.map((g) => (
          <div key={g || 'all'} className={grouped ? 'h-group' : 'h-flat'}>
            {g && <h3>{ownerLabel(g)}</h3>}
            <ul>
              {items
                .filter((r) => !g || r.group_name === g)
                .map((r) => (
                  <li key={r.id} className={`${fresh.has(r.id) ? 'fresh' : ''}${r.confirmed ? ' is-confirmed' : ''}`}>
                    <label className="pick">
                      <input
                        type="checkbox"
                        checked={picked.includes(r.id)}
                        onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))}
                        aria-label="Velg for sammenslåing"
                      />
                      <span className="answer-text">{r.answer}</span>
                    </label>
                    {r.link_response_id && !links.length && <span className="answer-meta">Knyttet til: {linkText(r.link_response_id)}</span>}
                    {links.length > 0 && (
                      <select
                        className="link-select"
                        value={r.link_response_id || ''}
                        onChange={async (e) => {
                          await post('/api/host/response', { action: 'link', id: r.id, link_id: e.target.value || null });
                          reload();
                        }}
                      >
                        <option value="">Ikke knyttet</option>
                        {links.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.text.length > 70 ? o.text.slice(0, 68) + ' ...' : o.text}
                          </option>
                        ))}
                      </select>
                    )}
                    <span className="answer-meta">
                      {!g && `${ownerLabel(r.group_name)}, `}
                      {r.author ? `${r.author}, ` : ''}
                      {time(r.created_at)}
                      {children(r.id) > 0 && (
                        <>
                          {`, slått sammen av ${children(r.id) + 1}`}
                          <button className="link-btn" onClick={() => unmerge(r)}>
                            Angre
                          </button>
                        </>
                      )}
                      <button className="link-btn" onClick={() => edit(r)}>
                        Rediger
                      </button>
                      <button className="link-btn" onClick={() => remove(r)}>
                        Slett
                      </button>
                    </span>
                    {canConfirm && (
                      <label className="check small">
                        <input
                          type="checkbox"
                          checked={r.confirmed}
                          onChange={async (e) => {
                            await post('/api/host/response', { action: 'confirm', id: r.id, value: e.target.checked });
                            reload();
                          }}
                        />
                        Bekreftet oppgave
                      </label>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}

// Rangering etter stemmer, med mulighet for å velge hva som tas med videre
function Ranking({ items, counts, q, canSelect, reload }) {
  const ranked = [...items].sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));
  const max = Math.max(1, ...items.map((r) => counts[r.id] || 0));
  const chosen = items.filter((r) => r.selected).length;
  return (
    <>
      {canSelect && (
        <p className="ready">
          Huk av det som skal tas med videre{q.select_hint ? ` (${q.select_hint})` : ''}. Valgt nå: {chosen}.
        </p>
      )}
      <ol className="ranking">
        {ranked.map((r, k) => {
          const n = counts[r.id] || 0;
          return (
            <li key={r.id} className={r.selected ? 'mine' : ''}>
              <span className="rank">{k + 1}</span>
              <span className="rank-body">
                <span className="answer-text">{r.answer}</span>
                <span className="bar">
                  <span className="bar-fill" style={{ width: `${(n / max) * 100}%` }} />
                </span>
                <span className="answer-meta">
                  {n} {n === 1 ? 'stemme' : 'stemmer'}, {r.group_name}
                </span>
                {canSelect && (
                  <label className="check small">
                    <input
                      type="checkbox"
                      checked={r.selected}
                      onChange={async (e) => {
                        await post('/api/host/response', { action: 'select', id: r.id, value: e.target.checked });
                        reload();
                      }}
                    />
                    Ta med videre
                  </label>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

// Handlingsplanen: verten fyller ut og bekrefter fordelingen
function PlanEditor({ q, data, reload }) {
  const rows = planRows(q, data.responses, data.plan || [], data.volunteers || []);
  const [drafts, setDrafts] = useState({});
  const val = (row, f) => (drafts[row.id]?.[f] ?? row[f] ?? '');
  const setDraft = (row, f, v) => setDrafts((d) => ({ ...d, [row.id]: { ...(d[row.id] || {}), [f]: v } }));

  async function save(row, f, v) {
    await post('/api/host/plan', { response_id: row.id, [f]: v });
    await reload();
    setDrafts((d) => {
      const next = { ...d, [row.id]: { ...(d[row.id] || {}) } };
      delete next[row.id][f];
      return next;
    });
  }
  async function removeVolunteer(v) {
    await post('/api/host/plan', { remove_volunteer: v.id });
    reload();
  }

  if (!rows.length) return <p className="muted">Oppgavene fra spørsmålet før vises her. Bekreft oppgavene der, eller la alle stå.</p>;

  const field = (row, f, label, type = 'text') => (
    <label className="plan-field">
      <span>{label}</span>
      <input
        type={type}
        value={val(row, f)}
        onChange={(e) => (type === 'date' ? save(row, f, e.target.value) : setDraft(row, f, e.target.value))}
        onBlur={(e) => type !== 'date' && drafts[row.id]?.[f] !== undefined && save(row, f, e.target.value)}
      />
    </label>
  );

  return (
    <ul className="plan-edit">
      {rows.map((row) => (
        <li key={row.id}>
          <p className="plan-task">{row.task}</p>
          {row.link && <p className="answer-meta">Tiltak: {row.link}</p>}
          <div className="plan-grid">
            <div className="plan-field">
              {field(row, 'owner', 'Hovedansvarlig')}
              <label className="check small">
                <input type="checkbox" checked={row.owner_confirmed} onChange={(e) => save(row, 'owner_confirmed', e.target.checked)} />
                Bekreftet
              </label>
            </div>
            {field(row, 'contributors', 'Bidragsytere')}
            {field(row, 'first_step', 'Første steg')}
            {field(row, 'due_date', 'Frist', 'date')}
            {field(row, 'outcome', 'Ønsket resultat')}
          </div>
          {row.volunteers.length > 0 && (
            <div className="chips">
              <span className="answer-meta">Har meldt seg:</span>
              {row.volunteers.map((v) => (
                <span key={v.id} className="chip">
                  <button
                    className="chip-main"
                    title={v.role === 'owner' ? 'Sett som hovedansvarlig' : 'Legg til som bidragsyter'}
                    onClick={() =>
                      v.role === 'owner'
                        ? save(row, 'owner', v.name)
                        : save(row, 'contributors', [row.contributors, v.name].filter(Boolean).join(', '))
                    }
                  >
                    {v.name} ({v.role === 'owner' ? 'ansvarlig' : 'bidrar'})
                  </button>
                  <button className="chip-x" aria-label="Fjern" onClick={() => removeVolunteer(v)}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
