import { NextResponse } from 'next/server';

export function json(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function fail(error, status = 500) {
  return json({ error: typeof error === 'string' ? error : error?.message || 'Ukjent feil' }, status);
}
