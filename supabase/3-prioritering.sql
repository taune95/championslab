-- STEG 3: Legger til prioritering (stemming på tiltak).
-- Lim inn hele filen i Supabase > SQL Editor og trykk Run. Trygt å kjøre flere ganger.

-- Hvert spørsmål får en fase: answer (gruppene svarer), vote (alle prioriterer), result (resultatet vises)
alter table questions add column if not exists phase text not null default 'answer';
alter table questions add column if not exists phase_changed_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'questions_phase_check') then
    alter table questions add constraint questions_phase_check check (phase in ('answer', 'vote', 'result'));
  end if;
end $$;

-- Én rad per stemme. Samme person kan bare stemme én gang på samme tiltak.
create table if not exists votes (
  id          bigint generated always as identity primary key,
  response_id bigint not null references responses(id) on delete cascade,
  question_id bigint not null references questions(id) on delete cascade,
  voter_id    text   not null,
  group_name  text,
  created_at  timestamptz not null default now(),
  unique (response_id, voter_id)
);

create index if not exists votes_question_idx on votes(question_id);

alter table votes enable row level security;
