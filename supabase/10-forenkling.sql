-- STEG 10: Forenkler modulene. Fjerner stegene som tas muntlig, og bygger om workshop 3 og 4.
-- Svar på stegene som fjernes, slettes. Andre svar beholdes.

do $$
declare
  q_area bigint; q_pick bigint; q_a bigint; q_b bigint; q_pres bigint; q_plan bigint; q_vote bigint;
  task_field jsonb := '{"key":"task","label":"Hvilken arbeidsoppgave vil vi forbedre?","help":"Valgt fra forrige steg. Du kan endre den.","type":"combo","max":160,"placeholder":"Prosjektplan og fremdriftsplan ved oppstart av et oppdrag","card_label":"Arbeidsoppgave"}';
  what_field jsonb := '{"key":"what_why","label":"Hva og hvorfor vil du teste dette?","type":"textarea","max":300,"placeholder":"Om Cowork kan lage et godt første utkast til prosjektplan fra tilbud og notater fra oppstartsmøtet","card_label":"Hva og hvorfor"}';
  how_field jsonb := '{"key":"how_measure","label":"Hvordan vet vi om det fungerer?","type":"textarea","max":300,"placeholder":"Tid brukt sammenlignet med i dag, og om prosjektleder ville brukt utkastet","card_label":"Slik vet vi om det fungerer"}';
  tool_field jsonb := '{"key":"tool","label":"Hvilket verktøy vil vi teste?","type":"text","max":60,"placeholder":"For eksempel Claude, Copilot eller Cowork","card_label":"Verktøy"}';
begin
  update workshop_state set view = null, active_question_id = null, active_category_id = null, present_index = 0, timer_started_at = null where id = 1;

  -- Stegene som tas muntlig
  delete from questions where text in (
    'Alle leser opp sine svar',
    'Kaja deler hva laben forventer',
    'Diskuter svarene i paret',
    'Parene presenterer',
    'Diskuter forslagene dere sendte inn',
    'Hvilke eksperimenter går vi for?',
    'Del forpliktelsen i en runde');

  -- Workshop 2: alle velger én arbeidsoppgave fra oversikten
  select id into q_area from questions where kind = 'areaboard' limit 1;
  update questions
  set text = 'Velg arbeidsoppgaven du skal jobbe med',
      help_text = 'Her er alt som er sendt inn, sortert per område. Trykk «Velg denne» på oppgaven du vil jobbe med.',
      phase = 'answer',
      config = config || '{"choose_task":true}'::jsonb
  where id = q_area;

  -- Workshop 3, steg 1: velg arbeidsoppgave
  select id into q_pick from questions where text = 'Runde A: Copilot Cowork';
  update questions
  set text = 'Hvilken arbeidsoppgave vil du jobbe med?',
      config = jsonb_build_object('step', '{"n":1,"mode":"Alene","minutes":5}'::jsonb, 'answer_field', 'task', 'area_board', q_area,
        'fields', jsonb_build_array('{"key":"task","label":"Arbeidsoppgave","help":"Velg fra listen, eller skriv selv.","type":"combo","max":160,"card_label":"Arbeidsoppgave"}'::jsonb))
  where id = q_pick;

  -- Workshop 3, steg 2: Copilot Cowork
  select id into q_a from questions where text = 'Runde A: Alle presenterer sitt kort';
  update questions
  set kind = 'form', text = 'Runde A: Copilot Cowork', phase = 'answer',
      config = jsonb_build_object('step', '{"n":2,"mode":"Alene","minutes":10}'::jsonb, 'answer_field', 'task', 'area_board', q_area, 'prefill_from', q_pick,
        'fields', jsonb_build_array(task_field, what_field, how_field))
  where id = q_a;

  -- Workshop 3, steg 3: andre verktøy
  select id into q_b from questions where text = 'Runde B: Andre verktøy';
  update questions
  set phase = 'answer',
      config = jsonb_build_object('step', '{"n":3,"mode":"Alene","minutes":10}'::jsonb, 'answer_field', 'task', 'area_board', q_area, 'prefill_from', q_pick,
        'fields', jsonb_build_array(task_field, tool_field, what_field, how_field))
  where id = q_b;

  -- Workshop 3, steg 4: bare overskrift
  select id into q_pres from questions where text = 'Runde B: Alle presenterer sitt kort';
  update questions
  set kind = 'info', text = 'Alle presenterer sine tanker', help_text = null, facilitator_text = null,
      config = '{"step":{"n":4,"mode":"Plenum","minutes":15}}'::jsonb
  where id = q_pres;

  -- Workshop 4: plan med tre rader som fasilitator fyller ut
  select id into q_plan from questions where kind = 'plan30' limit 1;
  update questions
  set config = '{"step":{"n":1,"mode":"Plenum","minutes":15},"rows":3,"show_due":false,"meta":["next_meeting","demo"]}'::jsonb
  where id = q_plan;
end $$;

-- Kontroll
select c.sort_order as modul, c.title as kategori, q.sort_order as nr, q.kind as type, q.text as steg
from categories c
join questions q on q.category_id = c.id
order by c.sort_order, q.sort_order;
