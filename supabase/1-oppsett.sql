-- STEG 1: Lager tabellene appen trenger.
-- Lim inn hele denne filen i Supabase > SQL Editor og trykk Run.

create table if not exists categories (
  id          bigint generated always as identity primary key,
  title       text not null,
  description text,
  sort_order  int  not null default 0,
  is_open     boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists questions (
  id          bigint generated always as identity primary key,
  category_id bigint not null references categories(id) on delete cascade,
  text        text not null,
  help_text   text,
  sort_order  int  not null default 0
);

create table if not exists responses (
  id          bigint generated always as identity primary key,
  question_id bigint not null references questions(id) on delete cascade,
  group_name  text not null,
  author      text,
  answer      text not null,
  created_at  timestamptz not null default now()
);

create index if not exists responses_question_idx on responses(question_id);
create index if not exists questions_category_idx on questions(category_id);

-- Låser tabellene for alle utenfra. Appen bruker den hemmelige nøkkelen
-- på serveren og kommer derfor inn. Ingen andre gjør det.
alter table categories enable row level security;
alter table questions  enable row level security;
alter table responses  enable row level security;
