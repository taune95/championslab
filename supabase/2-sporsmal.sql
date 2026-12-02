-- STEG 2: Legger inn kategorier og spørsmål.
-- Bytt ut tekstene under med deres egne før du trykker Run.
-- Vil du starte på nytt? Kjør først linjen under (fjern de to bindestrekene foran):
-- delete from categories;

-- Mal for én kategori med spørsmål. Kopier blokken for å lage flere.
-- sort_order styrer rekkefølgen. is_open = true betyr at kategorien er åpen fra start.

with k as (
  insert into categories (title, description, sort_order, is_open)
  values ('Hvor står vi i dag', 'Et ærlig blikk på utgangspunktet vårt.', 1, true)
  returning id
)
insert into questions (category_id, text, help_text, sort_order)
select k.id, q.text, q.help, q.ord from k, (values
  ('Hva er vi best på i dag, sett fra klientenes side?', 'Tenk på konkrete saker og tilbakemeldinger.', 1),
  ('Hva hindrer oss mest i å vokse?', null, 2)
) as q(text, help, ord);

with k as (
  insert into categories (title, description, sort_order, is_open)
  values ('KI i advokatarbeidet', 'Hvordan tar vi i bruk KI på en trygg og lønnsom måte?', 2, false)
  returning id
)
insert into questions (category_id, text, help_text, sort_order)
select k.id, q.text, q.help, q.ord from k, (values
  ('Hvilke oppgaver i vår praksis bør KI ta først?', 'Nevn gjerne konkrete arbeidsprosesser.', 1),
  ('Hva må på plass for at advokatene skal stole på verktøyene?', null, 2)
) as q(text, help, ord);

with k as (
  insert into categories (title, description, sort_order, is_open)
  values ('Kunder og vekst', 'Hvor skal veksten komme fra de neste årene?', 3, false)
  returning id
)
insert into questions (category_id, text, help_text, sort_order)
select k.id, q.text, q.help, q.ord from k, (values
  ('Hvilke kundesegmenter bør vi satse mer på?', null, 1),
  ('Hvordan samarbeider vi bedre med resten av BDO om felles kunder?', null, 2)
) as q(text, help, ord);

with k as (
  insert into categories (title, description, sort_order, is_open)
  values ('Prioriteringer og eierskap', 'Fra gode ideer til beslutninger med navn og frist.', 4, false)
  returning id
)
insert into questions (category_id, text, help_text, sort_order)
select k.id, q.text, q.help, q.ord from k, (values
  ('Hvilke tre tiltak skal vi prioritere det neste året?', 'Skriv ett tiltak per svar.', 1),
  ('Hvem eier hvert tiltak, og når skal det være gjennomført?', null, 2)
) as q(text, help, ord);
