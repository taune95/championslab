-- STEG 12: Legger inn «Runde A: Copilot Cowork» foran runde B, og åpner 30-dagersplanen for utfylling.
-- Trygt å kjøre flere ganger.

do $$
declare
  cat_id bigint; b_order int; a_id bigint;
  fields jsonb := jsonb_build_array(
    '{"key":"task","label":"Hvilken arbeidsoppgave vil vi forbedre?","type":"textarea","max":160,"placeholder":"Prosjektplan og fremdriftsplan ved oppstart av et oppdrag","card_label":"Arbeidsoppgave"}'::jsonb,
    '{"key":"what_why","label":"Hva og hvorfor vil du teste dette?","type":"textarea","max":300,"placeholder":"Om Cowork kan lage et godt første utkast til prosjektplan fra tilbud og notater fra oppstartsmøtet","card_label":"Hva og hvorfor"}'::jsonb,
    '{"key":"how_measure","label":"Hvordan vet vi om det fungerer?","type":"textarea","max":300,"placeholder":"Tid brukt sammenlignet med i dag, og om prosjektleder ville brukt utkastet","card_label":"Slik vet vi om det fungerer"}'::jsonb);
begin
  select category_id, sort_order into cat_id, b_order from questions where text = 'Runde B: Andre verktøy' limit 1;
  if cat_id is null then
    raise exception 'Fant ikke «Runde B: Andre verktøy». Send skjermbilde av kontrolltabellen.';
  end if;

  select id into a_id from questions where text = 'Runde A: Copilot Cowork' limit 1;

  if a_id is null then
    -- Flytt runde B og stegene etter den ett hakk ned, og legg runde A foran
    update questions set sort_order = sort_order + 1 where category_id = cat_id and sort_order >= b_order;
    insert into questions (category_id, sort_order, kind, work_mode, text, config)
    values (cat_id, b_order, 'form', 'individual', 'Runde A: Copilot Cowork',
            jsonb_build_object('step', '{"n":1,"mode":"Alene","minutes":10}'::jsonb, 'answer_field', 'task', 'fields', fields));
  else
    -- Finnes allerede: sørg for riktige felt og plassering foran runde B
    update questions
    set kind = 'form', phase = 'answer', locked = false, category_id = cat_id,
        config = jsonb_build_object('step', '{"n":1,"mode":"Alene","minutes":10}'::jsonb, 'answer_field', 'task', 'fields', fields)
    where id = a_id;
    update questions set sort_order = sort_order + 1 where category_id = cat_id and sort_order >= b_order and id <> a_id;
    update questions set sort_order = b_order where id = a_id;
  end if;

  update questions set config = config || '{"step":{"n":2,"mode":"Alene","minutes":10}}'::jsonb where text = 'Runde B: Andre verktøy';
  update questions set config = config || '{"step":{"n":3,"mode":"Plenum","minutes":15}}'::jsonb where text = 'Alle presenterer sine tanker';

  -- 30-dagersplanen: tre rader som alle kan fylle ut
  update questions
  set locked = false,
      config = '{"step":{"n":1,"mode":"Plenum","minutes":15},"rows":3,"show_due":false,"meta":["next_meeting","demo"],"participant_edit":true}'::jsonb
  where kind = 'plan30';
end $$;

-- Kontroll
select c.sort_order as modul, c.title as kategori, q.sort_order as nr, q.kind as type, q.text as steg
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
