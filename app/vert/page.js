'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header, { logout } from '@/components/Header';
import { WORKSHOP } from '@/lib/config';

const clock = (d) => d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const time = (iso) => new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });

export default function HostPage() {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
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
      setSelected((s) => s ?? d.categories[0]?.id ?? null);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000); // live: henter nye svar hvert tredje sekund
    return () => clearInterval(t);
  }, [load]);

  const groups = useMemo(() => {
    const extra = (data?.responses || []).map((r) => r.group_name).filter((g) => !WORKSHOP.groups.includes(g));
    return [...WORKSHOP.groups, ...new Set(extra)];
  }, [data]);

  const byQuestion = useMemo(() => {
    const m = {};
    for (const r of data?.responses || []) (m[r.question_id] ||= []).push(r);
    return m;
  }, [data]);

  // Stemmer per tiltak og antall personer som har stemt per spørsmål
  const voteStats = useMemo(() => {
    const perResponse = {};
    const votersPerQ = {};
    const confirmedPerQ = {};
    for (const c of data?.confirmations || []) confirmedPerQ[c.question_id] = (confirmedPerQ[c.question_id] || 0) + 1;
    for (const v of data?.votes || []) {
      perResponse[v.response_id] = (perResponse[v.response_id] || 0) + 1;
      (votersPerQ[v.question_id] ||= new Set()).add(v.voter_id);
    }
    return { perResponse, votersPerQ, confirmedPerQ };
  }, [data]);

  const countFor = (cat) => cat.questions.reduce((sum, q) => sum + (byQuestion[q.id]?.length || 0), 0);
  const activeGroups = new Set((data?.responses || []).map((r) => r.group_name)).size;
  const cat = data?.categories.find((c) => c.id === selected);

  async function toggle(c) {
    await fetch('/api/host/category', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: c.id, is_open: !c.is_open }),
    });
    load();
  }

  async function setPhase(q, phase) {
    await fetch('/api/host/question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: q.id, phase }),
    });
    load();
  }

  async function resetVotes(q) {
    if (!confirm('Vil du slette alle stemmer på dette spørsmålet?')) return;
    await fetch('/api/host/question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: q.id, resetVotes: true }),
    });
    load();
  }

  async function remove(id) {
    if (!confirm('Vil du slette dette svaret for alle?')) return;
    await fetch(`/api/responses?id=${id}`, { method: 'DELETE' });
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
        responses: data.responses,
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
    const answer = prompt('Dette sletter ALLE svar fra alle grupper. Skriv SLETT for å bekrefte.');
    if (answer !== 'SLETT') return;
    await fetch('/api/host/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'SLETT' }),
    });
    load();
  }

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
                <strong>{data.responses.length}</strong>
                <span>svar totalt</span>
              </div>
              <div>
                <strong>
                  {activeGroups}/{WORKSHOP.groups.length}
                </strong>
                <span>grupper har svart</span>
              </div>
            </div>

            <p className="side-label">Kategorier</p>
            <ul className="cat-list">
              {data.categories.map((c) => (
                <li key={c.id} className={c.id === selected ? 'active' : ''}>
                  <button className="cat-select" onClick={() => setSelected(c.id)}>
                    <span>{c.title}</span>
                    <span className="count">{countFor(c)}</span>
                  </button>
                  <label className="switch">
                    <input type="checkbox" checked={c.is_open} onChange={() => toggle(c)} />
                    <span>{c.is_open ? 'Åpen' : 'Stengt'}</span>
                  </label>
                </li>
              ))}
            </ul>

            <p className="side-label">Last ned svar</p>
            <button className="btn btn-primary btn-wide" onClick={downloadPptx} disabled={pptBusy || !data.responses.length}>
              {pptBusy ? 'Lager PowerPoint ...' : 'PowerPoint (BDO-mal)'}
            </button>
            <a className="btn btn-secondary btn-wide" href="/api/host/export?format=csv">
              Excel (CSV)
            </a>
            <a className="btn btn-secondary btn-wide" href="/api/host/export?format=md">
              Tekst til Claude (Markdown)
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
            {!cat && <p className="muted">Ingen kategorier ennå. Legg dem inn i Supabase.</p>}
            {cat && (
              <>
                <div className="cat-head">
                  <h1>{cat.title}</h1>
                  <span className={`status${cat.is_open ? ' open' : ''}`}>
                    {cat.is_open ? 'Åpen for deltakerne' : 'Stengt for deltakerne'}
                  </span>
                </div>
                {cat.description && <p className="lead">{cat.description}</p>}

                {cat.questions.map((q, i) => {
                  const rs = byQuestion[q.id] || [];
                  const byGroup = {};
                  for (const r of rs) (byGroup[r.group_name] ||= []).push(r);
                  const waiting = WORKSHOP.groups.filter((g) => !byGroup[g]);
                  const phase = q.phase || 'answer';
                  const allAnswered = rs.length > 0 && waiting.length === 0;
                  const voters = voteStats.votersPerQ[q.id]?.size || 0;
                  const confirmedCount = voteStats.confirmedPerQ[q.id] || 0;
                  const ranked = [...rs].sort(
                    (a, b) => (voteStats.perResponse[b.id] || 0) - (voteStats.perResponse[a.id] || 0)
                  );
                  const max = Math.max(1, ...rs.map((r) => voteStats.perResponse[r.id] || 0));
                  return (
                    <section key={q.id} className={`h-question phase-${phase}`}>
                      <div className="h-qhead">
                        <p className="q-index">
                          Spørsmål {i + 1}
                          <span className={`phase-tag ${phase}`}>
                            {phase === 'answer' ? 'Svarrunde' : phase === 'vote' ? 'Prioritering pågår' : 'Resultat vises'}
                          </span>
                        </p>
                        <span className="count">
                          {rs.length} svar
                          {phase !== 'answer' ? `, ${voters} har stemt, ${confirmedCount} har bekreftet` : ''}
                        </span>
                      </div>
                      <h2>{q.text}</h2>

                      <div className="phase-actions">
                        {phase === 'answer' && (
                          <button
                            className={`btn ${allAnswered ? 'btn-primary' : 'btn-secondary'}`}
                            disabled={rs.length < 2}
                            onClick={() => setPhase(q, 'vote')}
                          >
                            Start prioritering
                          </button>
                        )}
                        {phase === 'vote' && (
                          <button className="btn btn-primary" onClick={() => setPhase(q, 'result')}>
                            Avslutt og vis resultat
                          </button>
                        )}
                        {phase === 'result' && (
                          <button className="btn btn-secondary" onClick={() => setPhase(q, 'vote')}>
                            Åpne prioriteringen igjen
                          </button>
                        )}
                        {phase !== 'answer' && (
                          <>
                            <a
                              className="btn btn-secondary"
                              href={`/vert/prioritering?q=${q.id}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Vis på storskjerm
                            </a>
                            <button className="btn btn-quiet" onClick={() => setPhase(q, 'answer')}>
                              Tilbake til svarrunden
                            </button>
                            {voters > 0 && (
                              <button className="link-btn danger" onClick={() => resetVotes(q)}>
                                Nullstill stemmer
                              </button>
                            )}
                          </>
                        )}
                        {phase === 'answer' && allAnswered && (
                          <span className="ready">Alle grupper har svart. Slett eventuelle duplikater før dere prioriterer.</span>
                        )}
                      </div>

                      {phase === 'answer' && (
                        <div className="h-groups">
                          {groups
                            .filter((g) => byGroup[g])
                            .map((g) => (
                              <div key={g} className="h-group">
                                <h3>{g}</h3>
                                <ul>
                                  {byGroup[g].map((r) => (
                                    <li key={r.id} className={fresh.has(r.id) ? 'fresh' : ''}>
                                      <span className="answer-text">{r.answer}</span>
                                      <span className="answer-meta">
                                        {r.author ? `${r.author}, ` : ''}
                                        {time(r.created_at)}
                                        <button className="link-btn" onClick={() => remove(r.id)}>
                                          Slett
                                        </button>
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                        </div>
                      )}

                      {phase !== 'answer' && (
                        <ol className="ranking">
                          {ranked.map((r, k) => {
                            const n = voteStats.perResponse[r.id] || 0;
                            return (
                              <li key={r.id}>
                                <span className="rank">{k + 1}</span>
                                <span className="rank-body">
                                  <span className="answer-text">{r.answer}</span>
                                  <span className="bar">
                                    <span className="bar-fill" style={{ width: `${(n / max) * 100}%` }} />
                                  </span>
                                  <span className="answer-meta">
                                    {n} {n === 1 ? 'stemme' : 'stemmer'}, {r.group_name}
                                    <button className="link-btn" onClick={() => remove(r.id)}>
                                      Slett
                                    </button>
                                  </span>
                                </span>
                              </li>
                            );
                          })}
                        </ol>
                      )}

                      {phase === 'answer' && waiting.length > 0 && (
                        <p className="waiting">Venter på svar fra {waiting.join(', ')}</p>
                      )}
                    </section>
                  );
                })}
              </>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
