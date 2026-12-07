'use client';

import { useEffect, useState } from 'react';
import { ReportView } from '@/components/Engine';
import { report } from '@/lib/kinds';

// Sluttrapporten: skriv ut som PDF eller last ned som JSON
export default function ReportPage() {
  const [rep, setRep] = useState(null);
  useEffect(() => {
    fetch('/api/host/data', { cache: 'no-store' })
      .then((r) => {
        if (r.status === 401) window.location.replace('/');
        return r.json();
      })
      .then((d) => {
        if (!d?.questions) return;
        setRep(report({ ...d, votes: d.votes || [], plan: d.plan || [], volunteers: d.volunteers || [], kv: d.kv || [] }));
      })
      .catch(() => {});
  }, []);
  return (
    <main className="report-page">
      <div className="report-actions no-print">
        <button className="btn btn-primary" onClick={() => window.print()}>
          Skriv ut eller lagre som PDF
        </button>
        <a className="btn btn-secondary" href="/api/host/export?format=json">
          Last ned JSON
        </a>
      </div>
      <img src="/bdo-logo.svg" alt="BDO" className="logo report-logo" />
      {!rep ? <p className="muted">Henter ...</p> : <ReportView rep={rep} />}
    </main>
  );
}
