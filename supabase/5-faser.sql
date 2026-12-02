-- STEG 5: Faser, rød tråd, handlingsplan og styring av fremdrift.
-- Lim inn hele filen i Supabase > SQL Editor og trykk Run. Trygt å kjøre flere ganger.
-- Eksisterende data beholdes.

-- Spørsmålstyper og koblinger mellom spørsmål
alter table questions add column if not exists kind text not null default 'text';
alter table questions add column if not exists source_question_id bigint references questions(id) on delete set null;
alter table questions add column if not exists link_question_id bigint references questions(id) on delete set null;
alter table questions add column if not exists context_question_ids bigint[] not null default '{}';
alter table questions add column if not exists votes_per_person int;
alter table questions add column if not exists select_hint text;
alter table questions add column if not exists summary_label text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'questions_kind_check') then
    alter table questions add constraint questions_kind_check check (kind in ('text', 'vote', 'plan'));
  end if;
end $$;

-- Svar kan knyttes til et mål eller tiltak, slås sammen, velges ut og bekreftes
alter table responses add column if not exists link_response_id bigint references responses(id) on delete set null;
alter table responses add column if not exists merged_into bigint references responses(id) on delete set null;
alter table responses add column if not exists selected boolean not null default false;
alter table responses add column if not exists confirmed boolean not null default false;
alter table responses add column if not exists edited_at timestamptz;

-- Hvilket steg alle deltakerne følger
create table if not exists workshop_state (
  id                 int primary key default 1 check (id = 1),
  view               text check (view in ('question', 'summary', 'final')),
  active_question_id bigint references questions(id) on delete set null,
  active_category_id bigint references categories(id) on delete set null,
  updated_at         timestamptz not null default now()
);
insert into workshop_state (id) values (1) on conflict (id) do nothing;

-- Handlingsplanen: én rad per oppgave
create table if not exists action_plan (
  response_id     bigint primary key references responses(id) on delete cascade,
  owner           text,
  owner_confirmed boolean not null default false,
  contributors    text,
  first_step      text,
  due_date        date,
  outcome         text,
  updated_at      timestamptz not null default now()
);

-- Deltakere som melder seg som ansvarlig eller bidragsyter
create table if not exists plan_volunteers (
  id          bigint generated always as identity primary key,
  response_id bigint not null references responses(id) on delete cascade,
  voter_id    text not null,
  name        text not null,
  role        text not null check (role in ('owner', 'contributor')),
  group_name  text,
  created_at  timestamptz not null default now(),
  unique (response_id, voter_id, role)
);

alter table workshop_state  enable row level security;
alter table action_plan     enable row level security;
alter table plan_volunteers enable row level security;

-- Gir appen tilgang til de nye tabellene
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
