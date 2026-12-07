'use client';

// Felles visninger for den røde tråden: kontekst, oppsummering og handlingsplan

const fmtDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function ContextBlocks({ blocks }) {
  if (!blocks?.length) return null;
  return (
    <div className="context">
      {blocks.map((b) => (
        <section key={b.id} className="context-block">
          <p className="context-title">{b.title}</p>
          {b.provisional && b.items.length > 0 && <p className="context-note">Foreløpig, etter antall stemmer</p>}
          {b.items.length ? (
            <ul>
              {b.items.map((i) => (
                <li key={i.id}>{i.text}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">Ingenting ennå.</p>
          )}
        </section>
      ))}
    </div>
  );
}

export function PlanTable({ rows, compact = false }) {
  if (!rows?.length) return <p className="muted">Ingen oppgaver ennå.</p>;
  return (
    <div className="plan-scroll">
      <table className={`plan-table${compact ? ' compact' : ''}`}>
        <thead>
          <tr>
            <th>Oppgave</th>
            <th>Ansvarlig</th>
            <th>Bidragsytere</th>
            <th>Første steg</th>
            <th>Frist</th>
            <th>Ønsket resultat</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>{p.task}</strong>
                {p.link && <span className="answer-meta">Tiltak: {p.link}</span>}
              </td>
              <td>
                {p.owner || <span className="muted">Ikke fordelt</span>}
                {p.owner && !p.owner_confirmed && <span className="answer-meta">Ikke bekreftet</span>}
              </td>
              <td>{p.contributors}</td>
              <td>{p.first_step}</td>
              <td>{fmtDate(p.due_date)}</td>
              <td>{p.outcome}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SummaryView({ sections, title }) {
  return (
    <div className="summary">
      {title && <h1>{title}</h1>}
      {!sections?.length && <p className="muted">Ingenting å oppsummere ennå.</p>}
      {sections?.map((s) => (
        <section key={s.id} className="summary-section">
          <h2>{s.title}</h2>
          {s.type === 'ownership' ? (
            <div className="plan-scroll">
              <table className="plan-table compact">
                <thead>
                  <tr>
                    <th>Tiltak</th>
                    <th>Eier</th>
                    <th>Første steg</th>
                    <th>Frist</th>
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((r) => (
                    <tr key={r.id} className={r.status === 'parked' ? 'parked' : ''}>
                      <td>
                        <strong>{r.tiltak}</strong>
                        {r.goal && <span className="answer-meta">{r.goal}</span>}
                      </td>
                      <td>{r.status === 'parked' ? 'Parkert' : r.owner}</td>
                      <td>{r.first_step}</td>
                      <td>{fmtDate(r.due)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : s.type === 'plan' ? (
            <PlanTable rows={s.rows} compact />
          ) : (
            <>
              {s.provisional && s.items.length > 0 && (
                <p className="context-note">Foreløpig rangering etter stemmer. Verten har ikke bekreftet utvalget.</p>
              )}
              {s.items.length ? (
                <ul className="summary-list">
                  {s.items.map((i) => (
                    <li key={i.id}>
                      <span className="answer-text">{i.text}</span>
                      {i.note && <span className="answer-meta">{i.note}</span>}
                      {(i.link || typeof i.votes === 'number') && (
                        <span className="answer-meta">
                          {i.link ? `Støtter: ${i.link}` : ''}
                          {i.link && typeof i.votes === 'number' ? '. ' : ''}
                          {typeof i.votes === 'number' ? `${i.votes} ${i.votes === 1 ? 'stemme' : 'stemmer'}` : ''}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Ingenting ennå.</p>
              )}
            </>
          )}
        </section>
      ))}
    </div>
  );
}
