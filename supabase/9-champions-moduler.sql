-- STEG 9: Byggeklosser og modulene for AI Champions Lab.
-- Del 1 er trygt å kjøre flere ganger. Del 2 SLETTER dagens spørsmål med svar og stemmer.

-- ===== Del 1: Nye tabeller og typer =====
create table if not exists workshop_kv (
  question_id bigint not null references questions(id) on delete cascade,
  key         text   not null,
  value       jsonb,
  updated_at  timestamptz not null default now(),
  primary key (question_id, key)
);
alter table workshop_kv enable row level security;

alter table categories add column if not exists config jsonb not null default '{}';

alter table questions drop constraint if exists questions_kind_check;
alter table questions add constraint questions_kind_check check (kind in (
  'text', 'vote', 'plan', 'story', 'milestones', 'board', 'actioncard', 'ownership',
  'form', 'present', 'info', 'sortboard', 'areaboard', 'plan30'));

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ===== Del 2: Modulene =====
do $$
declare
  c1 bigint; c2 bigint; c3 bigint; c4 bigint; c5 bigint;
  q1a bigint; q2a bigint; q2b bigint; q3a bigint; q3c bigint; q4a bigint; q4c bigint; q4e bigint; q5b bigint;
  areas jsonb := '["Effektivisering av konsulenthverdagen","Bedre kundeprosjekter og leveranser","Research og analyse","Skills og felles arbeidsmåter","Automatisering og AI-agenter","Nye AI-baserte tjenester"]';
  card_fields jsonb;
begin
  update workshop_state set view = null, active_question_id = null, active_category_id = null,
         present_index = 0, timer_started_at = null, turn_name = null where id = 1;
  delete from categories;

  -- 1. Forventninger
  insert into categories (title, description, sort_order, is_open, config) values
    ('1. Forventninger', 'Forventningene går begge veier: fra deg til laben, og fra laben til deg.', 1, true,
     '{"minutes":"15 min","result":"Felles forventninger begge veier","reference":"Champions tester aktivt på reelle oppgaver, deler det som fungerer og ikke fungerer, og finner gode use cases."}')
    returning id into c1;

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, config) values
    (c1, 1, 'form', 'individual', 'Skriv forventningene dine', null,
     '{"step":{"n":1,"mode":"Alene","minutes":3},"answer_field":"expect_from","report_hours":"hours",
       "fields":[
        {"key":"expect_from","label":"Hva forventer jeg av laben?","help":"Hva må laben, Kaja og EDGE gi meg for at dette skal være verdt tiden?","type":"textarea","max":300,"card_label":"Forventer av laben"},
        {"key":"expect_to","label":"Hva kan laben forvente av meg?","help":"Hva bidrar jeg med, og hvor mye tid kan jeg realistisk sette av?","type":"textarea","max":300,"card_label":"Laben kan forvente av meg"},
        {"key":"hours","label":"Timer per uke jeg kan sette av","type":"number","min":0,"max":20,"card_label":"Timer per uke"}]}')
    returning id into q1a;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c1, 2, 'present', 'individual', 'Alle leser opp sine svar',
     jsonb_build_object('step', '{"n":2,"mode":"Plenum","minutes":5}'::jsonb, 'source', q1a, 'per', 'response'));

  insert into questions (category_id, sort_order, kind, work_mode, text, facilitator_text, config) values
    (c1, 3, 'info', 'individual', 'Kaja deler hva laben forventer',
     'Skriv inn det Kaja skal dele her før workshopen. Du endrer teksten i vertspanelet.',
     '{"step":{"n":3,"mode":"Plenum","minutes":2},"title":"Dette forventer laben"}');

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, summary_label, config) values
    (c1, 4, 'sortboard', 'individual', 'Grupper og velg det viktigste',
     'Fasilitator grupperer forventningene og markerer de viktigste.', null,
     jsonb_build_object('step', '{"n":4,"mode":"Plenum","minutes":5}'::jsonb, 'source', q1a, 'max_marked', 3,
       'columns', '[{"field":"expect_from","label":"Til laben"},{"field":"expect_to","label":"Fra laben"}]'::jsonb));

  -- 2. Workshop 1
  insert into categories (title, description, sort_order, is_open, config) values
    ('2. Workshop 1: Hva skal AI Champions Lab være?', 'Vi lager et felles mandat og en ambisjon for laben.', 2, false,
     '{"minutes":"20 min","result":"Felles mandat og ambisjon","reference":"Å gå fra enkeltstående AI-forsøk til arbeidsmåter som fungerer i konsulenthverdagen, og som flere i Consulting enkelt kan ta i bruk."}')
    returning id into c2;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c2, 1, 'form', 'individual', 'Hva skal vi ha oppnådd om seks måneder?',
     '{"step":{"n":1,"mode":"Alene","minutes":5},
       "fields":[{"key":"six_months","label":"Hva skal vi ha oppnådd om seks måneder?","type":"textarea","prefix":"Om seks måneder har vi ","max":400}]}')
    returning id into q2a;

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, config) values
    (c2, 2, 'form', 'pair', 'Diskuter svarene i paret', 'Begge svarene vises under. Skriv gjerne en felles versjon.',
     jsonb_build_object('step', '{"n":2,"mode":"Par","minutes":10}'::jsonb, 'pair_view', q2a, 'optional', true,
       'fields', '[{"key":"pair_version","label":"Parets versjon","type":"textarea","max":400}]'::jsonb))
    returning id into q2b;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c2, 3, 'present', 'individual', 'Parene presenterer',
     jsonb_build_object('step', '{"n":3,"mode":"Plenum","minutes":5}'::jsonb, 'source', q2b, 'fallback', q2a, 'per', 'pair',
       'pin', true, 'pin_label', 'Mandat og ambisjon', 'facilitator_field', '{"label":"Mandat og ambisjon"}'::jsonb));

  -- 3. Workshop 2
  insert into categories (title, description, sort_order, is_open, config) values
    ('3. Workshop 2: Hva skal vi jobbe med?', 'Vi samler arbeidsoppgaver og velger områdene laben skal jobbe med.', 3, false,
     '{"minutes":"25 min","result":"3 til 5 prioriterte arbeidsområder"}')
    returning id into c3;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c3, 1, 'form', 'individual', 'Hvilke arbeidsoppgaver bør laben jobbe med?',
     jsonb_build_object('step', '{"n":1,"mode":"Alene","minutes":5}'::jsonb, 'max_submissions', 2, 'answer_field', 'task',
       'fields', jsonb_build_array(
         '{"key":"task","label":"Arbeidsoppgave","help":"Én setning","type":"text","max":160}'::jsonb,
         jsonb_build_object('key','area','label','Område','type','select','options',areas,'other',true))))
    returning id into q3a;

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, config) values
    (c3, 2, 'form', 'pair', 'Diskuter forslagene dere sendte inn', 'Her er parets forslag samlet.',
     jsonb_build_object('step', '{"n":2,"mode":"Par","minutes":10}'::jsonb, 'pair_view', q3a, 'fields', '[]'::jsonb));

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, source_question_id, votes_per_person, config) values
    (c3, 3, 'areaboard', 'individual', 'Samle forslagene og velg én arbeidsoppgave per område',
     'Der et område har flere forslag, stemmer alle én gang per område.', q3a, 1,
     '{"step":{"n":3,"mode":"Plenum","minutes":10},"group_field":"area","text_field":"task","min_prior":3,"max_prior":5}')
    returning id into q3c;

  -- 4. Workshop 3
  insert into categories (title, description, sort_order, is_open, config) values
    ('4. Workshop 3: Hvilke verktøy og oppgaver vil vi teste?', 'To runder: først Copilot Cowork, så andre verktøy.', 4, false,
     '{"minutes":"2 × 40 min","result":"Tre konkrete eksperimenter. Eksperiment 1 er gitt: skills-grunnmur for Consulting.","reference":"Rammer: Verktøyet er godkjent i BDO. Vi har tilgang. Vi kan vise noe om 30 dager."}')
    returning id into c4;

  card_fields := jsonb_build_array(
    '{"key":"task","label":"Hvilken arbeidsoppgave vil vi forbedre?","help":"Velg fra ditt område, eller skriv selv. Flere eksempler: markedsresearch, kunnskapsdeling, møtereferater.","type":"combo","max":160,"placeholder":"Prosjektplan og fremdriftsplan ved oppstart av et oppdrag","card_label":"Arbeidsoppgave"}'::jsonb,
    '{"key":"tool","label":"Hvilket verktøy vil vi teste?","type":"text","max":60,"placeholder":"Copilot Cowork","card_label":"Verktøy"}'::jsonb,
    '{"key":"what_why","label":"Hva og hvorfor vil du teste dette?","type":"textarea","max":300,"placeholder":"Om Cowork kan lage et godt første utkast til prosjektplan fra tilbud og notater fra oppstartsmøtet","card_label":"Hva og hvorfor"}'::jsonb,
    '{"key":"how_measure","label":"Hvordan vet vi om det fungerer?","type":"textarea","max":300,"placeholder":"Tid brukt sammenlignet med i dag, og om prosjektleder ville brukt utkastet","card_label":"Slik vet vi om det fungerer"}'::jsonb,
    '{"key":"rammer","label":"Rammer","type":"checklist","options":["Verktøyet er godkjent i BDO","Vi har tilgang","Vi kan vise noe om 30 dager"]}'::jsonb);

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c4, 1, 'form', 'individual', 'Runde A: Copilot Cowork',
     jsonb_build_object('answer_field', 'task', 'area_board', q3c,
       'steps', '["Steg 1 · Alene · 5 min: Velg en arbeidsoppgave fra ditt område","Steg 2 · Par · 20 min: Fyll ut kortet, og diskuter med partneren din"]'::jsonb,
       'fields', jsonb_set(card_fields, '{1}', (card_fields->1) || '{"locked_value":"Copilot Cowork"}'::jsonb)))
    returning id into q4a;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c4, 2, 'present', 'individual', 'Runde A: Alle presenterer sitt kort',
     jsonb_build_object('step', '{"n":3,"mode":"Plenum","minutes":15}'::jsonb, 'source', q4a, 'per', 'response', 'timer', 60));

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c4, 3, 'form', 'individual', 'Runde B: Andre verktøy',
     jsonb_build_object('answer_field', 'task', 'area_board', q3c,
       'steps', '["Steg 1 · Alene · 5 min: Velg en arbeidsoppgave fra ditt område","Steg 2 · Par · 20 min: Fyll ut kortet, og diskuter med partneren din"]'::jsonb,
       'fields', card_fields))
    returning id into q4c;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c4, 4, 'present', 'individual', 'Runde B: Alle presenterer sitt kort',
     jsonb_build_object('step', '{"n":3,"mode":"Plenum","minutes":15}'::jsonb, 'source', q4c, 'per', 'response', 'timer', 60));

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, votes_per_person, select_hint, config) values
    (c4, 5, 'vote', 'individual', 'Hvilke eksperimenter går vi for?',
     'Eksperiment 1 ligger inne. Du har 2 stemmer på tvers av alle kortene. Fasilitator kan overstyre.', 2, '2 eksperimenter',
     jsonb_build_object('step', '{"n":4,"mode":"Plenum","minutes":5}'::jsonb, 'sources', jsonb_build_array(q4a, q4c), 'lock_top', 2, 'lock_label', 'Eksperiment'))
    returning id into q4e;

  -- Eksperiment 1 er gitt
  insert into responses (question_id, group_name, author, answer, fields, selected, rank)
  values (q4e, 'Gitt', null, 'Skills-grunnmur for Consulting',
          '{"fixed":true,"title":"Skills-grunnmur for Consulting","description":"Gitt på forhånd."}', true, 0);

  -- 5. Workshop 4
  insert into categories (title, description, sort_order, is_open, config) values
    ('5. Workshop 4: Hva gjør vi de neste 30 dagene?', 'Eier, første leveranse og frist for hvert eksperiment.', 5, false,
     '{"minutes":"25 min","result":"Tre eksperimenter med eier, første leveranse og frist, pluss én forpliktelse per person."}')
    returning id into c5;

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, config) values
    (c5, 1, 'plan30', 'individual', 'Plan for de neste 30 dagene', 'Fasilitator fyller ut tabellen mens vi snakker.',
     jsonb_build_object('step', '{"n":1,"mode":"Plenum","minutes":15}'::jsonb, 'source', q4e));

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c5, 2, 'form', 'individual', 'Én konkret ting jeg gjør før neste møte',
     '{"step":{"n":2,"mode":"Alene","minutes":5},"report_commitment":true,
       "fields":[{"key":"commitment","label":"Én konkret ting jeg gjør før neste møte","type":"text","max":160}]}')
    returning id into q5b;

  insert into questions (category_id, sort_order, kind, work_mode, text, config) values
    (c5, 3, 'present', 'individual', 'Del forpliktelsen i en runde',
     jsonb_build_object('step', '{"n":3,"mode":"Plenum","minutes":5}'::jsonb, 'source', q5b, 'per', 'response'));
end $$;

-- Kontroll
select c.sort_order as modul, c.title as kategori, q.sort_order as nr, q.kind as type, q.work_mode as arbeidsform, q.text as steg
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
