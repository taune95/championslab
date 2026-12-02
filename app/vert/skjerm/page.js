'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { WORKSHOP } from '@/lib/config';

// Denne siden viser du på storskjermen når deltakerne skal logge inn
export default function ScreenPage() {
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [host, setHost] = useState('');

  useEffect(() => {
    fetch('/api/host/info')
      .then((r) => {
        if (r.status === 401) window.location.replace('/');
        return r.json();
      })
      .then(async (d) => {
        if (!d?.participantCode) return;
        const url = `${window.location.origin}/?kode=${encodeURIComponent(d.participantCode)}`;
        setCode(d.participantCode);
        setHost(window.location.host);
        setQr(await QRCode.toDataURL(url, { width: 800, margin: 1, color: { dark: '#333333', light: '#ffffff' } }));
      })
      .catch(() => {});
  }, []);

  return (
    <main className="screen">
      <img src="/cornerstone.svg" alt="BDO" className="cornerstone" />
      <div className="screen-inner">
        <div className="screen-text">
          <h1>{WORKSHOP.title}</h1>
          <p className="screen-step">Skann koden med kameraet på mobilen.</p>
          <p className="screen-step">
            Eller gå til <strong>{host}</strong> og skriv inn koden <strong className="screen-code">{code}</strong>
          </p>
          <p className="screen-step">Velg gruppen din, så er du i gang.</p>
        </div>
        <div className="screen-qr">{qr ? <img src={qr} alt="QR-kode for å bli med" /> : <p>Lager QR-kode ...</p>}</div>
      </div>
    </main>
  );
}
