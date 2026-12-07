-- STEG 11: Justeringer av forventninger, områder, workshop 3 og 30-dagersplanen.
-- Svar på steget som fjernes, slettes. Andre svar beholdes.

do $$
declare
  q_area bigint;
  task_free jsonb := '{"key":"task","label":"Hvilken arbeidsoppgave vil vi forbedre?","type":"textarea","max":160,"placeholder":"Prosjektplan og fremdriftsplan ved oppstart av et oppdrag","card_label":"Arbeidsoppgave"}';
  what_field jsonb := '{"key":"what_why","label":"Hva og hvorfor vil du teste dette?","type":"textarea","max":300,"placeholder":"Om Cowork kan lage et godt første utkast til prosjektplan fra tilbud og notater fra oppstartsmøtet","card_label":"Hva og hvorfor"}';
  how_field jsonb := '{"key":"how_measure","label":"Hvordan vet vi om det fungerer?","type":"textarea","max":300,"placeholder":"Tid brukt sammenlignet med i dag, og om prosjektleder ville brukt utkastet","card_label":"Slik vet vi om det fungerer"}';
  tool_field jsonb := '{"key":"tool","label":"Hvilket verktøy vil vi teste?","type":"text","max":60,"placeholder":"For eksempel Claude, Copilot eller Cowork","card_label":"Verktøy"}';
begin
  update workshop_state set view = null, active_question_id = null, active_category_id = null, present_index = 0, timer_started_at = null where id = 1;

  -- 1. Forventninger: uten hjelpetekster og uten timer per uke
  update questions
  set config = (config - 'report_hours') || jsonb_build_object('fields', jsonb_build_array(
        '{"key":"expect_from","label":"Hva forventer jeg av laben?","type":"textarea","max":300,"card_label":"Forventer av laben"}'::jsonb,
        '{"key":"expect_to","label":"Hva kan laben forvente av meg?","type":"textarea","max":300,"card_label":"Laben kan forvente av meg"}'::jsonb))
  where text = 'Skriv forventningene dine';

  -- 3. Workshop 2: nye områder
  update questions
  set config = jsonb_set(config, '{fields,1}',
        '{"key":"area","label":"Område","type":"select","options":["Risk","Tech","CFO","Bærekraft","Strategi og organisasjon"]}'::jsonb)
  where text = 'Hvilke arbeidsoppgaver bør laben jobbe med?';

  -- Stemming per område: der et område har flere forslag, stemmer alle på ett
  select id into q_area from questions where kind = 'areaboard' limit 1;
  update questions
  set text = 'Stem på én arbeidsoppgave per område',
      help_text = 'Der et område har flere forslag, stemmer du på ett av dem. Områder med bare ett forslag er valgt automatisk.',
      phase = 'answer', locked = false,
      config = config - 'choose_task'
  where id = q_area;
  delete from votes where question_id = q_area;
  delete from workshop_kv where question_id = q_area;

  -- Fjern «Hvilken arbeidsoppgave vil du jobbe med?»
  delete from questions where text = 'Hvilken arbeidsoppgave vil du jobbe med?';

  -- Runde A og B: arbeidsoppgaven skrives fritt
  update questions
  set config = jsonb_build_object('step', '{"n":1,"mode":"Alene","minutes":10}'::jsonb, 'answer_field', 'task',
        'fields', jsonb_build_array(task_free, what_field, how_field))
  where text = 'Runde A: Copilot Cowork';
  update questions
  set config = jsonb_build_object('step', '{"n":2,"mode":"Alene","minutes":10}'::jsonb, 'answer_field', 'task',
        'fields', jsonb_build_array(task_free, tool_field, what_field, how_field))
  where text = 'Runde B: Andre verktøy';
  update questions
  set config = '{"step":{"n":3,"mode":"Plenum","minutes":15}}'::jsonb
  where text = 'Alle presenterer sine tanker';

  -- 30-dagersplanen kan fylles ut av alle
  update questions
  set config = config || '{"participant_edit":true}'::jsonb, locked = false
  where kind = 'plan30';
end $$;

-- Kontroll
select c.sort_order as modul, c.title as kategori, q.sort_order as nr, q.kind as type, q.text as steg
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
