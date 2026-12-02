import crypto from 'crypto';

// Enkel innlogging med signert informasjonskapsel (cookie).
// r = rolle (h = vert, p = deltaker), g = gruppe, n = navn, v = anonym stemme-id.

const COOKIE = 'ws_session';
const MAX_AGE = 60 * 60 * 24 * 3; // tre døgn

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET mangler eller er for kort i Vercel.');
  return s;
}

function hmac(data) {
  return crypto.createHmac('sha256', secret()).update(data).digest('base64url');
}

function sign(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${hmac(data)}`;
}

function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = hmac(data);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!p.iat || Date.now() - p.iat > MAX_AGE * 1000) return null;
    return p;
  } catch {
    return null;
  }
}

export function getSession(req) {
  return verify(req.cookies.get(COOKIE)?.value);
}

export function isHost(req) {
  return getSession(req)?.r === 'h';
}

export function setSessionCookie(res, payload) {
  res.cookies.set(COOKIE, sign({ ...payload, iat: Date.now() }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export function clearSessionCookie(res) {
  res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
}

export function newVoterId() {
  return crypto.randomUUID();
}

// Deltakere som logget inn før prioritering fantes, mangler stemme-id. Den legges til her.
export function attachVoter(res, session, voterId) {
  if (session && !session.v) setSessionCookie(res, { r: session.r, g: session.g, n: session.n, v: voterId });
  return res;
}
