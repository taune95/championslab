-- STEG 6: Legger inn de tre fasene og de åtte spørsmålene for AI Champions Lab.
-- Kjøres etter 5-faser.sql. Lager ingenting hvis fasene allerede finnes.
-- Eksisterende kategorier beholdes, men stenges og flyttes bakerst.

do $$
declare
  f1 bigint; f2 bigint; f3 bigint;
  q1 bigint; q2 bigint; q3 bigint; q4 bigint; q5 bigint; q6 bigint; q7 bigint; q8 bigint;
begin
  if exists (select 1 from categories where title like 'Fase 1:%') then
    raise notice 'Fasene finnes allerede. Ingenting ble endret.';
    return;
  end if;

  update categories set is_open = false, sort_order = sort_order + 100;

  insert into categories (title, description, sort_order, is_open)
  values ('Fase 1: Sette retning',
          'Formålet er å etablere en felles forståelse av hva Laben skal være, hva vi ønsker å oppnå, og hva vi ønsker å utforske.',
          1, true)
  returning id into f1;

  insert into categories (title, description, sort_order, is_open)
  values ('Fase 2: Konkretisere tiltak',
          'Formålet er å omsette den valgte retningen til konkrete og gjennomførbare tiltak.',
          2, false)
  returning id into f2;

  insert into categories (title, description, sort_order, is_open)
  values ('Fase 3: Fra ord til handling',
          'Formålet er å sikre at vi går ut av workshopen med konkrete oppgaver, tydelig eierskap og en plan for gjennomføring.',
          3, false)
  returning id into f3;

  insert into questions (category_id, sort_order, kind, text, help_text, summary_label)
  values (f1, 1, 'text', 'Hva ønsker vi at Laben skal være?',
          'Hvilken rolle skal Laben ha, hvilken verdi skal den skape, og hvordan ønsker vi at den skal fungere i praksis?',
          'Dette skal Laben være')
  returning id into q1;

  insert into questions (category_id, sort_order, kind, text, help_text, summary_label)
  values (f1, 2, 'text', 'Hva ønsker vi å oppnå med Laben for Champions og EDGE?',
          'Hvilke resultater, gevinster og muligheter ønsker vi at Laben skal bidra til?',
          'Dette ønsker vi å oppnå')
  returning id into q2;

  insert into questions (category_id, sort_order, kind, text, help_text, summary_label)
  values (f1, 3, 'text', 'Hva ønsker vi å bruke Laben til å teste og utforske?',
          'Hvilke ideer, teknologier, konsepter, løsninger eller arbeidsmetoder ønsker vi å teste i praksis?',
          'Dette ønsker vi å teste')
  returning id into q3;

  insert into questions (category_id, sort_order, kind, text, help_text, source_question_id, votes_per_person, select_hint, summary_label)
  values (f1, 4, 'vote', 'Hvilke mål skal vi prioritere?',
          'Stem på målene du mener er viktigst. Verten bekrefter hvilke 2 til 3 mål vi tar med videre.',
          q2, 3, '2 til 3 mål', 'Dette skal vi prioritere: mål')
  returning id into q4;

  insert into questions (category_id, sort_order, kind, text, help_text, link_question_id, context_question_ids)
  values (f2, 1, 'text', 'Hvilke konkrete tiltak kan vi gjennomføre for å nå målene våre?',
          'Med utgangspunkt i retningen og målene vi har valgt, hva kan vi konkret gjøre for å realisere ambisjonene våre?',
          q4, array[q4, q3])
  returning id into q5;

  insert into questions (category_id, sort_order, kind, text, help_text, source_question_id, votes_per_person, select_hint, summary_label)
  values (f2, 2, 'vote', 'Hvilke tiltak skal vi prioritere å gjennomføre først?',
          'Hvilke tiltak vil gi størst verdi og bidra mest til at vi når målene våre?',
          q5, 3, '3 til 5 tiltak', 'Dette skal vi prioritere: tiltak')
  returning id into q6;

  insert into questions (category_id, sort_order, kind, text, help_text, link_question_id, context_question_ids, summary_label)
  values (f3, 1, 'text', 'Hva må vi konkret gjøre for å gjennomføre de prioriterte tiltakene?',
          'Bryt ned tiltakene i konkrete oppgaver og aktiviteter som vi kan begynne å jobbe med.',
          q6, array[q6], 'Dette skal vi gjøre')
  returning id into q7;

  insert into questions (category_id, sort_order, kind, text, help_text, source_question_id, summary_label)
  values (f3, 2, 'plan', 'Hvem gjør hva, og innen når?',
          'Meld deg som ansvarlig eller bidragsyter på oppgavene. Verten bekrefter fordelingen.',
          q7, 'Hvem gjør hva, og innen når')
  returning id into q8;
end $$;

-- Kontroll
select c.sort_order as fase, c.title as kategori, q.sort_order as nr, q.kind as type, q.text as sporsmal
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
