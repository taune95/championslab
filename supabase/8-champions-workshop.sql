-- STEG 8: Nye spørsmålstyper og hele opplegget for AI Champions Lab.
-- Kjøres etter 5-faser.sql og 7-arbeidsform.sql.
-- OBS: Del 2 sletter dagens spørsmål med svar, stemmer og handlingsplan.

-- ===== Del 1: Nye kolonner og typer (trygt å kjøre flere ganger) =====
alter table questions add column if not exists config jsonb not null default '{}';
alter table questions add column if not exists facilitator_text text;
alter table questions add column if not exists locked boolean not null default false;

alter table responses add column if not exists fields jsonb not null default '{}';
alter table responses add column if not exists milestone text;
alter table responses add column if not exists cluster text;
alter table responses add column if not exists rank int;

alter table action_plan add column if not exists status text;

alter table workshop_state add column if not exists present_index int not null default 0;
alter table workshop_state add column if not exists timer_started_at timestamptz;
alter table workshop_state add column if not exists turn_name text;

alter table questions drop constraint if exists questions_kind_check;
alter table questions add constraint questions_kind_check
  check (kind in ('text', 'vote', 'plan', 'story', 'milestones', 'board', 'actioncard', 'ownership'));

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ===== Del 2: Opplegget (erstatter dagens spørsmål) =====
do $$
declare
  f0 bigint; f1 bigint; f2 bigint; f3 bigint;
  q_amb bigint; q_ambv bigint; q_goal bigint; q_goalv bigint; q_card bigint;
begin
  update workshop_state set view = null, active_question_id = null, active_category_id = null,
         present_index = 0, timer_started_at = null, turn_name = null where id = 1;
  delete from categories;

  insert into categories (title, description, sort_order, is_open) values
    ('Oppvarming: Framtidssak', 'En rask oppvarming. Tenk stort før vi setter mål. Skriv alene, så leser vi sakene i plenum, én om gangen. Ingen diskusjon.', 1, true)
    returning id into f0;
  insert into categories (title, description, sort_order, is_open) values
    ('WS1: Ambisjon og mål', 'Vi stemmer fram én ambisjon og tre mål. Det er dem vi lager tiltak til.', 2, false)
    returning id into f1;
  insert into categories (title, description, sort_order, is_open) values
    ('WS2: Milepæler, ideer og tiltak', 'Fra mål til konkrete tiltak som kan gjennomføres de neste tre månedene.', 3, false)
    returning id into f2;
  insert into categories (title, description, sort_order, is_open) values
    ('WS3: Eierskap', 'Hvert tiltak får en eier. Det som ikke får eier, parkeres.', 4, false)
    returning id into f3;

  -- Oppvarming
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, summary_label, config) values
    (f0, 1, 'story', 'individual', 'Desember 2027. Hva står på intranettet om laben?',
     'Skriv saken slik den kunne stått på intranettet i Consulting.', 'Framtidssakene',
     '{"fields":[{"key":"title","label":"Overskrift","hint":"Maks én setning","max_sentences":1},{"key":"lead","label":"Ingress","hint":"Maks to setninger","max_sentences":2}],"present":"carousel"}');

  -- WS1 Ambisjon
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, config) values
    (f1, 1, 'text', 'pair', 'Ambisjonen i én setning',
     'Fullfør setningen sammen i paret.',
     '{"prefix":"AI Champions Lab skal "}')
    returning id into q_amb;
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, source_question_id, votes_per_person, select_hint, summary_label, config) values
    (f1, 2, 'vote', 'individual', 'Hvilken ambisjon skal vi gå for?',
     'Én stemme per person. Vinneren låses, og fasilitator pusser på formuleringen.',
     q_amb, 1, 'én ambisjon', 'Ambisjonen',
     '{"lock_top":1,"lock_label":"Ambisjon","polished":true,"polished_label":"Pusset versjon"}')
    returning id into q_ambv;

  -- WS1 Mål
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, context_question_ids, config) values
    (f1, 3, 'text', 'pair', 'Hvilke mål skal laben nå?',
     'Fyll inn hva, hvor mye og innen når. Kryss av sjekklisten før dere sender inn.',
     array[q_ambv],
     '{"fields":[{"key":"what","label":"Hva","placeholder":"Konsulenter i Consulting bruker minst én skill eller arbeidsmåte fra laben i egne oppdrag"},{"key":"amount","label":"Hvor mye","placeholder":"Minst 30 konsulenter"},{"key":"due","label":"Innen når","type":"date"}],"checklist":["Konkret","Målbart","Har frist","Vi kan påvirke det"]}')
    returning id into q_goal;
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, source_question_id, votes_per_person, select_hint, summary_label, config) values
    (f1, 4, 'vote', 'individual', 'Hvilke tre mål skal vi gå for?',
     'Tre stemmer per person. De tre øverste låses som Mål 1 til 3.',
     q_goal, 3, '3 mål', 'Målene',
     '{"lock_top":3,"lock_label":"Mål"}')
    returning id into q_goalv;

  -- WS2
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, source_question_id, summary_label) values
    (f2, 1, 'milestones', 'individual', 'Hva må være på plass om tre måneder for at dette målet skal være i rute?',
     'Fasilitator skriver milepælen for hvert mål. Alle ser teksten mens den skrives.',
     q_goalv, 'Milepæler');
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, link_question_id, summary_label, config) values
    (f2, 2, 'board', 'pair', 'Hva vil vi teste eller lage?',
     'Legg kort under målet dere vil bidra til. Én setning per kort.',
     q_goalv, 'Ideer',
     '{"tags":["Runden rundt bordet","Gjentakende oppgaver","Cowork-piloten","Pilot-backlogen"]}');
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, link_question_id, summary_label, config) values
    (f2, 3, 'actioncard', 'pair', 'Tiltakskort',
     'Velg ett mål per par. Et mål kan bare tas av ett par.',
     q_goalv, 'Tiltakene',
     '{"checklist":["Konkret","Lite nok for tre måneder","Koblet til et mål","Når ut til flere"],"timer":60}')
    returning id into q_card;

  -- WS3
  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, source_question_id, summary_label, config) values
    (f3, 1, 'ownership', 'individual', 'Hvem tar eierskap?',
     'Trykk «Ta eierskap» på tiltaket du vil eie. Fasilitator styrer rekkefølgen.',
     q_card, 'Eierskap',
     '{"max_per_person":2,"rules":"Du kan eie maks to tiltak. Fasilitator bestemmer hvem som velger når. Tiltak uten eier parkeres når listen låses."}');
end $$;

-- Kontroll
select c.sort_order as del, c.title as kategori, q.sort_order as nr, q.kind as type, q.work_mode as arbeidsform, q.text as sporsmal
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
