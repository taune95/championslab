// Par og arbeidsform. Brukes både på serveren og i nettleseren.
import { WORKSHOP } from '@/lib/config';

export function pairOf(name) {
  if (!name) return null;
  const n = name.trim().toLowerCase();
  for (const [pair, members] of Object.entries(WORKSHOP.pairs || {})) {
    if (members.some((m) => m.toLowerCase() === n)) return pair;
  }
  return null;
}

export function pairMembers(pair) {
  return (WORKSHOP.pairs || {})[pair] || [];
}

export function pairLabel(pair) {
  const m = pairMembers(pair);
  return m.length ? `${pair} (${m.join(', ')})` : pair;
}

export const isPairQuestion = (q) => q?.work_mode === 'pair';

// Hvem et svar tilhører: paret på parspørsmål, ellers personen
export function ownerFor(q, session) {
  if (isPairQuestion(q)) {
    const p = pairOf(session.n);
    if (p) return p;
  }
  return session.n || session.g;
}

// Alle "eiere" en deltaker kan ha svar under
export function ownersOf(session) {
  return [session.n, pairOf(session.n), session.g].filter(Boolean);
}

// Hvem som stemmer: paret stemmer samlet på parspørsmål
export function voterKey(q, session, voterId) {
  if (isPairQuestion(q)) {
    const p = pairOf(session.n);
    if (p) return `pair:${p}`;
  }
  return voterId;
}

// Hvem vi venter på: parene på parspørsmål, ellers deltakerne (eller gruppene)
export function expectedOwners(q) {
  if (isPairQuestion(q) && Object.keys(WORKSHOP.pairs || {}).length) return Object.keys(WORKSHOP.pairs);
  if ((WORKSHOP.participants || []).length && WORKSHOP.groups.length === 1) return WORKSHOP.participants;
  return WORKSHOP.groups;
}

export function ownerLabel(owner) {
  return (WORKSHOP.pairs || {})[owner] ? pairLabel(owner) : owner;
}
