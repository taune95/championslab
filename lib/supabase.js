import { createClient } from '@supabase/supabase-js';

// Kobler til databasen. Nøkkelen brukes kun på serveren og når aldri nettleseren.
export function db() {
  const raw = (process.env.SUPABASE_URL || '').trim();
  const url = raw ? new URL(raw).origin : ''; // tåler /rest/v1/ og skråstrek på slutten
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY mangler i Vercel.');
  }
  return createClient(url, key, { auth: { persistSession: false } });
}
