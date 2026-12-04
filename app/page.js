'use client';

import { useEffect, useState } from 'react';
import { WORKSHOP } from '@/lib/config';

export default function LoginPage() {
  const [code, setCode] = useState('');
  const [step, setStep] = useState('code');
  const people = WORKSHOP.participants || [];
  const singleGroup = WORKSHOP.groups.length === 1;
  const [group, setGroup] = useState(singleGroup ? WORKSHOP.groups[0] : '');
  const [name, setName] = useState('');
  const [otherName, setOtherName] = useState(people.length === 0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function login(payload) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || 'Noe gikk galt. Prøv igjen.');
        return;
      }
      if (d.step === 'group') {
        setStep('group');
        return;
      }
      window.location.replace(d.role === 'host' ? '/vert' : '/workshop');
    } catch {
      setError('Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // Allerede innlogget? Send rett videre.
    fetch('/api/me')
      .then((r) => r.json())
      .then((d) => {
        if (d.role === 'host') window.location.replace('/vert');
        else if (d.role === 'participant') window.location.replace('/workshop');
      })
      .catch(() => {});
    // Kom personen via QR-koden, ligger koden i lenken
    const k = new URLSearchParams(window.location.search).get('kode');
    if (k) {
      setCode(k);
      login({ code: k });
    }
  }, []);

  return (
    <main className="login">
      <img src="/cornerstone.svg" alt="BDO" className="cornerstone" />
      <div className="login-inner">
        <h1>{WORKSHOP.title}</h1>

        {step === 'code' && (
          <form
            className="login-form"
            onSubmit={(e) => {
              e.preventDefault();
              login({ code });
            }}
          >
            <p className="lead">Skriv inn koden du har fått for å bli med.</p>
            <label htmlFor="code">Kode</label>
            <input
              id="code"
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              autoFocus
            />
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary btn-wide" disabled={busy || !code.trim()}>
              {busy ? 'Sjekker koden ...' : 'Logg inn'}
            </button>
          </form>
        )}

        {step === 'group' && (
          <form
            className="login-form"
            onSubmit={(e) => {
              e.preventDefault();
              login({ code, group, name });
            }}
          >
            {people.length > 0 && (
              <>
                <p className="lead group-q">Hvem er du?</p>
                <div className="group-picker" role="radiogroup" aria-label="Velg navnet ditt">
                  {people.map((p) => (
                    <button
                      type="button"
                      key={p}
                      role="radio"
                      aria-checked={!otherName && name === p}
                      className={`group-option${!otherName && name === p ? ' selected' : ''}`}
                      onClick={() => {
                        setOtherName(false);
                        setName(p);
                      }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                {!otherName && (
                  <button
                    type="button"
                    className="link-btn other-name"
                    onClick={() => {
                      setOtherName(true);
                      setName('');
                    }}
                  >
                    Står ikke navnet ditt her?
                  </button>
                )}
              </>
            )}
            {otherName && (
              <>
                <label htmlFor="name">{WORKSHOP.requireName ? 'Hva heter du?' : 'Navnet ditt (valgfritt)'}</label>
                <input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  autoComplete="given-name"
                  autoFocus={people.length > 0}
                />
              </>
            )}
            {!singleGroup && <p className="lead group-q">Hvilken gruppe sitter du i?</p>}
            {!singleGroup && <div className="group-picker" role="radiogroup" aria-label="Velg gruppe">
              {WORKSHOP.groups.map((g) => (
                <button
                  type="button"
                  key={g}
                  role="radio"
                  aria-checked={group === g}
                  className={`group-option${group === g ? ' selected' : ''}`}
                  onClick={() => setGroup(g)}
                >
                  {g}
                </button>
              ))}
            </div>}
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary btn-wide" disabled={busy || !group || (WORKSHOP.requireName && !name.trim())}>
              {busy ? 'Logger inn ...' : 'Gå til workshopen'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
