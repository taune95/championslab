'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header, { logout } from '@/components/Header';
import { WORKSHOP } from '@/lib/config';
import { ContextBlocks, SummaryView } from '@/components/Flow';
import { StoryForm, FieldsForm, MilestonesView, BoardView, ActionCardForm, OwnershipView } from '@/components/Kinds';
import { FormCard, PresentView, InfoCard, SortBoardView, AreaBoardView, Plan30View, CategoryRef, PinnedBanner, ReportView } from '@/components/Engine';
import { createContext, useContext } from 'react';

const Me = createContext({ name: null, pair: null, pairMembers: [] });

const time = (iso) => new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });

export default function WorkshopPage() {
  const [data, setData] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [browse, setBrowse] = useState(false); // deltakeren ser på alle spørsmål selv om verten styrer
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/content', { cache: 'no-store' });
      if (r.status === 401) {
        window.location.replace('/');
        return;
      }
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setData(d);
      setError('');
    } catch (err) {
      setError(`Fikk ikke hentet innholdet. Feilmelding: ${err.message || 'ukjent'}. Vi prøver igjen automatisk.`);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000); // henter nye kategorier, svar og prioriteringer
    return () => clearInterval(t);
  }, [load]);

  const byQuestion = useMemo(() => {
    const m = {};
    for (const r of data?.responses || []) (m[r.question_id] ||= []).push(r);
    return m;
  }, [data]);

  const active = data?.categories.find((c) => c.id === activeId);

  // Når verten bytter steg, sendes alle tilbake til det aktive steget
  const flowKey = data?.flow ? `${data.flow.view}-${data.flow.question?.id || data.flow.category?.id || ''}` : '';
  useEffect(() => {
    setBrowse(false);
  }, [flowKey]);
  const following = Boolean(data?.flow) && !browse;

  // Spørsmål der prioriteringen er åpen akkurat nå
  const voting = useMemo(() => {
    const list = [];
    for (const c of data?.categories || []) {
      for (const q of c.questions) if (q.phase === 'vote') list.push({ cat: c, q });
    }
    return list;
  }, [data]);

  function goToQuestion(catId, qId) {
    setActiveId(catId);
    setTimeout(() => document.getElementById(`q-${qId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  return (
    <div className="page">
      <Header>
        {(data?.name || data?.group) && <span className="group-pill">{WORKSHOP.groups.length === 1 && data?.name ? data.name : data.group}</span>}
        <button className="btn btn-quiet" onClick={logout}>
          Logg ut
        </button>
      </Header>

      <Me.Provider value={{ name: data?.name || null, pair: data?.pair || null, pairMembers: data?.pairMembers || [] }}>
      <main className="content">
        {error && <p className="notice">{error}</p>}
        {!data && !error && <p className="muted">Henter innhold ...</p>}

        {following && (
          <>
            <button
              className="back"
              onClick={() => {
                setBrowse(true);
                setActiveId(null);
                window.scrollTo(0, 0);
              }}
            >
              Se alle spørsmål
            </button>
            <FlowView data={data} byQuestion={byQuestion} onChange={load} />
          </>
        )}

        {data && !following && data.flow && (
          <div className="vote-banner now-banner">
            <div>
              <p className="vote-banner-label">Verten viser nå</p>
              <p className="vote-banner-text">
                {data.flow.view === 'question'
                  ? `Spørsmål ${data.flow.number}: ${data.flow.question?.text || ''}`
                  : data.flow.view === 'summary'
                    ? `Oppsummering av ${data.flow.category?.title || ''}`
                    : 'Resultat av workshopen'}
              </p>
            </div>
            <button
              className="btn btn-primary"
              onClick={() => {
                setBrowse(false);
                window.scrollTo(0, 0);
              }}
            >
              Gå dit
            </button>
          </div>
        )}

        {data && !following && !active && (
          <>
            <h1>{WORKSHOP.title}</h1>
            <p className="lead">{WORKSHOP.subtitle}</p>
            {!data.flow && voting.map(({ cat, q }) => {
              const done = data.ballots?.[q.id]?.confirmed;
              return (
                <div key={q.id} className={`vote-banner${done ? ' done' : ''}`}>
                  <div>
                    <p className="vote-banner-label">{done ? 'Valgene dine er sendt' : 'Prioritering er åpen'}</p>
                    <p className="vote-banner-text">{q.text}</p>
                  </div>
                  <button
                    className={`btn ${done ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => goToQuestion(cat.id, q.id)}
                  >
                    {done ? 'Se valgene' : 'Prioriter nå'}
                  </button>
                </div>
              );
            })}
            <div className="tiles">
              {data.categories.map((c) => {
                const answered = c.questions.filter((q) => byQuestion[q.id]?.length).length;
                const isVoting = c.questions.some((q) => q.phase === 'vote');
                return (
                  <button
                    key={c.id}
                    className={`tile${c.is_open ? '' : ' locked'}`}
                    disabled={!c.is_open}
                    onClick={() => {
                      setActiveId(c.id);
                      window.scrollTo(0, 0);
                    }}
                  >
                    <span className="tile-title">{c.title}</span>
                    {c.description && <span className="tile-desc">{c.description}</span>}
                    <span className="tile-meta">
                      {!c.is_open
                        ? 'Åpnes av verten underveis'
                        : isVoting
                          ? 'Prioritering pågår'
                          : `${answered} av ${c.questionCount} spørsmål besvart`}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {data && !following && active && (
          <>
            <button className="back" onClick={() => setActiveId(null)}>
              Til oversikten
            </button>
            <h1>{active.title}</h1>
            {active.description && <p className="lead">{active.description}</p>}
            <PinnedBanner pinned={data.pinned} category={active} />
            <CategoryRef category={active} />
            {!active.is_open && (
              <p className="notice">Verten har stengt denne kategorien. Svarene dere har sendt, er lagret.</p>
            )}
            {active.questions.map((q, i) => (
              <div key={q.id} className="q-wrap">
                <ContextBlocks blocks={data.contexts?.[q.id]} />
                <QuestionCard
                  index={data.numbers?.[q.id] || i + 1}
                  question={q}
                  responses={byQuestion[q.id] || []}
                  ballot={data.ballots?.[q.id]}
                  linkOptions={data.links?.[q.id] || []}
                  extras={data.extras?.[q.id]}
                  onChange={load}
                />
              </div>
            ))}
          </>
        )}
      </main>
      </Me.Provider>
    </div>
  );
}

function QuestionCard({ index, question, responses, ballot, onChange, linkOptions, extras }) {
  const k = question.kind;
  const common = { index, question, onChange, extras, responses, modeNote: <ModeNote question={question} /> };
  if (k === 'form') return <FormCard {...common} />;
  if (k === 'present') return <PresentView {...common} />;
  if (k === 'info') return <InfoCard {...common} />;
  if (k === 'sortboard') return <SortBoardView {...common} />;
  if (k === 'areaboard') return <AreaBoardView {...common} />;
  if (k === 'plan30') return <Plan30View {...common} />;
  if (k === 'story') return <StoryForm {...common} />;
  if (k === 'milestones') return <MilestonesView {...common} />;
  if (k === 'board') return <BoardView {...common} />;
  if (k === 'actioncard') return <ActionCardForm {...common} />;
  if (k === 'ownership') return <OwnershipView {...common} />;
  if (k === 'text' && question.config?.fields?.length) return <FieldsForm {...common} />;
  if (ballot?.phase === 'vote') return <VoteCard index={index} question={question} ballot={ballot} onChange={onChange} />;
  if (ballot?.phase === 'result') return <ResultCard index={index} question={question} ballot={ballot} extras={extras} />;
  if (question.kind === 'vote') return <WaitingCard index={index} question={question} ballot={ballot} />;
  if (question.kind === 'plan')
    return (
      <section className="question" id={`q-${question.id}`}>
        <p className="q-index">Spørsmål {index}</p>
        <h2>{question.text}</h2>
        <p className="muted">Handlingsplanen vises her når verten aktiverer den.</p>
      </section>
    );
  return <AnswerCard index={index} question={question} responses={responses} onChange={onChange} linkOptions={linkOptions} />;
}

// Følg verten: viser steget verten har aktivert for alle
function FlowView({ data, byQuestion, onChange }) {
  const f = data.flow;
  const q = f.question;
  return (
    <div className="flow">
      <div className="flow-head">
        {f.category && <p className="flow-phase">{f.category.title}</p>}
        {f.view === 'question' && f.number && (
          <p className="flow-step">
            Spørsmål {f.number} av {f.totalQuestions}
          </p>
        )}
      </div>
      {f.view === 'question' && (
        <>
          <PinnedBanner pinned={data.pinned} category={f.category} />
          {q && (q.sort_order === 1 || q.sort_order === undefined) && <CategoryRef category={f.category} />}
        </>
      )}

      {f.view === 'question' && q && (
        <>
          <ContextBlocks blocks={f.context} />
          {q.kind === 'plan' ? (
            <PlanCard question={q} rows={f.plan || []} name={data.name} onChange={onChange} />
          ) : (
            <QuestionCard
              index={f.number}
              question={q}
              responses={byQuestion[q.id] || []}
              ballot={data.ballots?.[q.id]}
              linkOptions={f.linkOptions}
              extras={data.extras?.[q.id]}
              onChange={onChange}
            />
          )}
        </>
      )}

      {f.view === 'summary' && <SummaryView title={`Oppsummering av ${f.category?.title || ''}`} sections={f.summary} />}
      {f.view === 'final' && (f.report ? <ReportView rep={f.report} /> : <SummaryView title="Resultat av workshopen" sections={f.summary} />)}
    </div>
  );
}

// Avstemmingen er ikke åpnet ennå: viser forslagene som skal prioriteres
function WaitingCard({ index, question, ballot }) {
  return (
    <section className="question" id={`q-${question.id}`}>
      <p className="q-index">Spørsmål {index}</p>
      <h2>{question.text}</h2>
      {question.help_text && <p className="muted">{question.help_text}</p>}
      <div className="waiting-box">
        <p className="confirmed-title">Avstemmingen åpner snart</p>
        <p>Verten rydder i forslagene og slår sammen like innspill. Du får beskjed her når du kan stemme.</p>
      </div>
      {ballot?.options?.length > 0 && (
        <ul className="ranking">
          {ballot.options.map((o) => (
            <li key={o.id}>
              <span className="rank-body">
                <span className="answer-text">{o.answer}</span>
                <span className="answer-meta">
                  {o.group_name}
                  {o.link ? `. Støtter: ${o.link}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Handlingsplan: deltakeren kan melde seg som ansvarlig eller bidragsyter
function PlanCard({ question, rows, name, onChange }) {
  const [myName, setMyName] = useState(name || '');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  async function volunteer(row, role, on) {
    setError('');
    let n = myName.trim();
    if (on && !n) {
      n = (window.prompt('Skriv navnet ditt') || '').trim();
      if (!n) return;
      setMyName(n);
    }
    setBusy(`${row.id}-${role}`);
    try {
      const r = await fetch('/api/plan/volunteer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ response_id: row.id, role, on, name: n }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      await onChange();
    } catch (err) {
      setError(err.message || 'Noe gikk galt. Prøv igjen.');
    } finally {
      setBusy(null);
    }
  }

  const fmtDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' }) : '');

  return (
    <section className="question" id={`q-${question.id}`}>
      <h2>{question.text}</h2>
      {question.help_text && <p className="muted">{question.help_text}</p>}
      {error && <p className="error">{error}</p>}
      {!rows.length && <p className="muted">Oppgavene fra forrige spørsmål vises her når verten har bekreftet dem.</p>}
      <ul className="plan-cards">
        {rows.map((row) => {
          const owners = row.volunteers.filter((v) => v.role === 'owner');
          const helpers = row.volunteers.filter((v) => v.role === 'contributor');
          const iOwn = owners.some((v) => v.mine);
          const iHelp = helpers.some((v) => v.mine);
          return (
            <li key={row.id} className="plan-card">
              <p className="plan-task">{row.task}</p>
              {row.link && <p className="answer-meta">Tiltak: {row.link}</p>}
              <dl className="plan-fields">
                <dt>Ansvarlig</dt>
                <dd>
                  {row.owner || 'Ikke fordelt'}
                  {row.owner && !row.owner_confirmed ? ' (ikke bekreftet)' : ''}
                </dd>
                {row.first_step && (
                  <>
                    <dt>Første steg</dt>
                    <dd>{row.first_step}</dd>
                  </>
                )}
                {row.due_date && (
                  <>
                    <dt>Frist</dt>
                    <dd>{fmtDate(row.due_date)}</dd>
                  </>
                )}
                {row.outcome && (
                  <>
                    <dt>Ønsket resultat</dt>
                    <dd>{row.outcome}</dd>
                  </>
                )}
              </dl>
              {(owners.length > 0 || helpers.length > 0) && (
                <p className="answer-meta">
                  {owners.length > 0 && `Vil være ansvarlig: ${owners.map((v) => v.name).join(', ')}. `}
                  {helpers.length > 0 && `Vil bidra: ${helpers.map((v) => v.name).join(', ')}.`}
                </p>
              )}
              <div className="plan-actions">
                <button
                  className={`btn ${iOwn ? 'btn-secondary' : 'btn-primary'}`}
                  disabled={busy !== null}
                  onClick={() => volunteer(row, 'owner', !iOwn)}
                >
                  {iOwn ? 'Trekk meg som ansvarlig' : 'Jeg tar ansvar'}
                </button>
                <button className="btn btn-secondary" disabled={busy !== null} onClick={() => volunteer(row, 'contributor', !iHelp)}>
                  {iHelp ? 'Trekk meg som bidragsyter' : 'Jeg bidrar'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Viser om spørsmålet løses alene eller i par
function ModeNote({ question }) {
  const me = useContext(Me);
  if (question.work_mode === 'pair' && me.pair) {
    const others = me.pairMembers.filter((m) => m !== me.name);
    return (
      <p className="mode-note pair">
        <strong>I par:</strong> {me.pair} sammen med {others.join(' og ')}. Dere ser og sender inn svar sammen.
      </p>
    );
  }
  return (
    <p className="mode-note">
      <strong>Alene:</strong> Svar for deg selv.
    </p>
  );
}

function AnswerCard({ index, question, responses, onChange, linkOptions = [] }) {
  const me = useContext(Me);
  const asPair = question.work_mode === 'pair' && me.pair;
  const owner = asPair ? me.pair : me.name;
  if (owner) responses = responses.filter((r) => !r.group_name || r.group_name === owner || r.author === me.name);
  const prefix = question.config?.prefix || '';
  const [draft, setDraft] = useState(prefix);
  const [linkId, setLinkId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question_id: question.id, answer: draft, link_response_id: linkId || null }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setDraft(prefix);
      setSent(true);
      setTimeout(() => setSent(false), 2500);
      await onChange();
    } catch (err) {
      setError(err.message || 'Svaret ble ikke sendt. Prøv igjen.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
    if (!confirm('Vil du fjerne dette svaret?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
    await onChange();
  }

  return (
    <section className="question" id={`q-${question.id}`}>
      <p className="q-index">Spørsmål {index}</p>
      <h2>{question.text}</h2>
      {question.help_text && <p className="muted">{question.help_text}</p>}
      <ModeNote question={question} />

      <form onSubmit={submit}>
        {linkOptions.length > 0 && (
          <div className="link-pick">
            <label htmlFor={`l-${question.id}`}>Knytt svaret til</label>
            <select id={`l-${question.id}`} value={linkId} onChange={(e) => setLinkId(e.target.value)}>
              <option value="">Velg ...</option>
              {linkOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.text.length > 90 ? o.text.slice(0, 88) + ' ...' : o.text}
                </option>
              ))}
            </select>
          </div>
        )}
        <label className="sr-only" htmlFor={`a-${question.id}`}>
          Svar på spørsmål {index}
        </label>
        <textarea
          id={`a-${question.id}`}
          rows={4}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={asPair ? 'Skriv parets svar her. Dere kan sende inn flere svar.' : 'Skriv svaret ditt her. Du kan sende inn flere svar.'}
          maxLength={4000}
        />
        {error && <p className="error">{error}</p>}
        <div className="q-actions">
          <button className="btn btn-primary" disabled={busy || !draft.trim() || draft.trim() === prefix.trim() || (linkOptions.length > 0 && !linkId)}>
            {busy ? 'Sender ...' : 'Send inn'}
          </button>
          {sent && <span className="ok">Sendt til verten</span>}
        </div>
      </form>

      {responses.length > 0 && (
        <div className="my-answers">
          <p className="q-index">
            {asPair ? `${me.pair} sine svar` : 'Dine svar'} ({responses.length})
          </p>
          <ul>
            {responses.map((r) => (
              <li key={r.id}>
                <span className="answer-text">{r.answer}</span>
                {r.link && <span className="answer-meta">Knyttet til: {r.link}</span>}
                <span className="answer-meta">
                  {r.author ? `${r.author}, ` : ''}
                  {time(r.created_at)}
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

// Prioritering: deltakeren velger de viktigste tiltakene
function VoteCard({ index, question, ballot, onChange }) {
  const [mine, setMine] = useState(ballot.myVotes);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const serverKey = ballot.myVotes.join(',');
  const [confirmed, setConfirmed] = useState(ballot.confirmed);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!confirmBusy) setConfirmed(ballot.confirmed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ballot.confirmed]);

  async function setDone(value) {
    setError('');
    if (value && mine.length < ballot.limit) {
      const ok = confirm(
        `Du har valgt ${mine.length} av ${ballot.limit} tiltak. Vil du bekrefte likevel?`
      );
      if (!ok) return;
    }
    setConfirmBusy(true);
    try {
      const r = await fetch('/api/votes/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question_id: question.id, confirmed: value }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setConfirmed(d.confirmed);
      if (value) setTimeout(() => document.getElementById(`q-${question.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (err) {
      setError(err.message || 'Noe gikk galt. Prøv igjen.');
    } finally {
      setConfirmBusy(false);
      onChange();
    }
  }

  // Oppdater fra serveren når ingen klikk er underveis
  useEffect(() => {
    if (!busy.current) setMine(ballot.myVotes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey]);

  const full = mine.length >= ballot.limit;

  async function toggle(id) {
    setError('');
    if (confirmed) return;
    const selected = mine.includes(id);
    if (!selected && full) {
      setError(`Du har valgt ${ballot.limit}. Trykk på et valgt tiltak for å fjerne det.`);
      return;
    }
    busy.current = true;
    setBusyId(id);
    setMine((m) => (selected ? m.filter((x) => x !== id) : [...m, id]));
    try {
      const r = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ response_id: id, question_id: question.id }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setMine(d.myVotes);
    } catch (err) {
      setError(err.message || 'Valget ble ikke lagret. Prøv igjen.');
    } finally {
      busy.current = false;
      setBusyId(null);
      onChange();
    }
  }

  return (
    <section className={`question voting${confirmed ? ' is-confirmed' : ''}`} id={`q-${question.id}`}>
      <div className="vote-head">
        <p className="q-index">Spørsmål {index}: prioritering</p>
        <span className={`vote-counter${full ? ' done' : ''}`}>
          {mine.length} av {ballot.limit} valgt
        </span>
      </div>
      <h2>{question.text}</h2>
      <ModeNote question={question} />
      {confirmed ? (
        <div className="confirmed-box" role="status">
          <p className="confirmed-title">Takk, valgene dine er sendt</p>
          <p>Resultatet vises når verten avslutter prioriteringen.</p>
          <button className="link-btn" onClick={() => setDone(false)} disabled={confirmBusy}>
            Endre valgene
          </button>
        </div>
      ) : (
        <p className="muted">
          Trykk på de {ballot.limit} {ballot.limit === 1 ? 'forslaget' : 'forslagene'} du mener er viktigst. Trykk deretter «Bekreft valgene» nederst.
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <ul className="options">
        {ballot.options.map((o) => {
          const selected = mine.includes(o.id);
          return (
            <li key={o.id}>
              <button
                className={`option${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                disabled={busyId !== null || confirmed}
                onClick={() => toggle(o.id)}
              >
                <span className="option-check" aria-hidden>
                  {selected ? '\u2713' : ''}
                </span>
                <span className="option-body">
                  <span className="answer-text">{o.answer}</span>
                  <span className="answer-meta">
                    {o.group_name}
                    {o.link ? `. Støtter: ${o.link}` : ''}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!confirmed && (
        <div className="confirm-bar">
          <button
            className="btn btn-primary btn-wide"
            disabled={mine.length === 0 || confirmBusy || busyId !== null}
            onClick={() => setDone(true)}
          >
            {confirmBusy ? 'Sender ...' : `Bekreft valgene (${mine.length} av ${ballot.limit})`}
          </button>
        </div>
      )}
    </section>
  );
}

// Resultat: tiltakene rangert etter antall stemmer
function ResultCard({ index, question, ballot, extras }) {
  const max = Math.max(1, ...ballot.options.map((o) => o.votes));
  return (
    <section className="question" id={`q-${question.id}`}>
      <p className="q-index">Spørsmål {index}: resultat</p>
      <h2>{question.text}</h2>
      {extras?.polished !== undefined && (
        <div className="polished">
          <p className="polished-label">{extras.polishedLabel}</p>
          <p className="polished-text">{extras.polished || 'Fasilitator pusser på formuleringen ...'}</p>
        </div>
      )}
      <p className="muted">
        {ballot.voters} har stemt.
      </p>
      <ol className="ranking">
        {ballot.options.map((o, i) => (
          <li key={o.id} className={ballot.myVotes.includes(o.id) ? 'mine' : ''}>
            <span className="rank">{i + 1}</span>
            <span className="rank-body">
              <span className="answer-text">
                {o.answer}
                {o.selected && <span className="chosen-tag">Tas med videre</span>}
              </span>
              <span className="bar">
                <span className="bar-fill" style={{ width: `${(o.votes / max) * 100}%` }} />
              </span>
              <span className="answer-meta">
                {o.votes} {o.votes === 1 ? 'stemme' : 'stemmer'}, {o.group_name}
                {ballot.myVotes.includes(o.id) ? '. Du stemte på dette.' : ''}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
