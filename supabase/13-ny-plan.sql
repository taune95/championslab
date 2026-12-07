-- STEG 13: Nullstiller «Plan for de neste 30 dagene» og bygger den opp på nytt.
-- Tre kolonner: Eksperiment, Eier og Første leveranse. Alle kan fylle ut.

do $$
declare
  cat_id bigint; ord int;
begin
  select category_id, sort_order into cat_id, ord from questions where kind = 'plan30' limit 1;
  if cat_id is null then
    select id into cat_id from categories where title like '5.%' limit 1;
    ord := 1;
  end if;

  update workshop_state set view = null, active_question_id = null, active_category_id = null where id = 1;
  delete from questions where kind = 'plan30';  -- fjerner også alt som var fylt ut

  insert into questions (category_id, sort_order, kind, work_mode, text, help_text, config)
  values (cat_id, ord, 'plan30', 'individual', 'Plan for de neste 30 dagene',
          'Fyll inn eksperimentet, velg eier og skriv første leveranse.',
          '{"step":{"n":1,"mode":"Plenum","minutes":15},"rows":3,"show_due":false,"meta":[],"participant_edit":true,
            "owners":["Kaja","Ingrid","Perparim","Iver","Jonas","Steffen"]}');
end $$;

-- Kontroll
select c.title as kategori, q.sort_order as nr, q.kind as type, q.text as steg, q.config->'owners' as eiere
from categories c
join questions q on q.category_id = c.id
where q.kind = 'plan30';
