import { NextResponse } from 'next/server';
import { setSessionCookie, newVoterId } from '@/lib/session';
import { WORKSHOP } from '@/lib/config';

export const dynamic = 'force-dynamic';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.code || '').trim();
  const group = String(body.group || '').trim();
  const name = String(body.name || '').trim().slice(0, 60);

  const hostCode = (process.env.HOST_CODE || '').trim();
  const participantCode = (process.env.PARTICIPANT_CODE || 'BDOADV').trim();

  if (hostCode && code === hostCode) {
    const res = NextResponse.json({ role: 'host' });
    setSessionCookie(res, { r: 'h' });
    return res;
  }

  if (code && code.toUpperCase() === participantCode.toUpperCase()) {
    if (!group) return NextResponse.json({ step: 'group' });
    if (WORKSHOP.requireName && !name) {
      return NextResponse.json({ error: 'Skriv navnet ditt.' }, { status: 400 });
    }
    if (!WORKSHOP.groups.includes(group)) {
      return NextResponse.json({ error: 'Velg en gruppe fra listen.' }, { status: 400 });
    }
    const res = NextResponse.json({ role: 'participant' });
    setSessionCookie(res, { r: 'p', g: group, n: name, v: newVoterId() });
    return res;
  }

  await wait(700); // gjør det tregere å gjette koder
  return NextResponse.json({ error: 'Koden stemmer ikke. Sjekk stavingen og prøv igjen.' }, { status: 401 });
}
