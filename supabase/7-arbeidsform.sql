-- STEG 7: Arbeidsform per spørsmål (alene eller i par).
-- Trygt å kjøre flere ganger. Verten kan også bytte arbeidsform i vertspanelet.

alter table questions add column if not exists work_mode text not null default 'individual';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'questions_work_mode_check') then
    alter table questions add constraint questions_work_mode_check check (work_mode in ('individual', 'pair'));
  end if;
end $$;

-- Arbeidsform for spørsmålene i Champions Lab
update questions set work_mode = 'individual' where text = 'Desember 2027: Hva står det om laben?';
update questions set work_mode = 'pair'       where text = 'Hva forventer jeg av laben?';
update questions set work_mode = 'individual' where text = 'Hva kan laben forvente av meg?';
update questions set work_mode = 'pair'       where text = 'Hva er ambisjonen for laben, i én setning?';
update questions set work_mode = 'pair'       where text = 'Hvilken ambisjon skal vi gå for?';
update questions set work_mode = 'pair'       where text = 'Hvilke mål skal laben nå?';
update questions set work_mode = 'individual' where text = 'Hvilke tre mål skal vi gå for?';

-- Kontroll
select c.sort_order as fase, q.sort_order as nr, q.work_mode as arbeidsform, q.text as sporsmal
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
