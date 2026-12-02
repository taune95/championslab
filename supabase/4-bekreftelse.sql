-- STEG 4: Lar deltakerne bekrefte at de er ferdige med å prioritere.
-- Lim inn hele filen i Supabase > SQL Editor og trykk Run. Trygt å kjøre flere ganger.

create table if not exists vote_confirmations (
  id          bigint generated always as identity primary key,
  question_id bigint not null references questions(id) on delete cascade,
  voter_id    text   not null,
  created_at  timestamptz not null default now(),
  unique (question_id, voter_id)
);

alter table vote_confirmations enable row level security;
