-- 0095 · Quita la portada del libro en «El rastro de tu sangre en la nieve»
-- (dic 2026). Era una imagen decorativa en el texto de las preguntas lc-001,
-- lc-002 y lc-003 de Lectura crítica. El banco ya no la trae
-- (scripts/banco-preguntas/media_alta.py, SIN_IMAGEN) y el archivo se borró
-- de public/preguntas/lectura/. Aquí se quita de las rondas ya guardadas en
-- course_modules (la ronda 1 de Lectura trae lc-001) y de las clases en vivo
-- abiertas. Solo toca el campo `images` del texto de esas preguntas.
-- Idempotente: correrla dos veces no cambia nada.

create or replace function pg_temp.sin_portada(qs jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(
           case when (q->'passage'->'images')::text ~ '/preguntas/lectura/lct-00[123]\.jpg'
                then jsonb_set(q, '{passage}', (q->'passage') - 'images')
                else q end
           order by ord), '[]'::jsonb)
    from jsonb_array_elements(qs) with ordinality as t(q, ord)
$$;

update public.course_modules
   set challenge_data = jsonb_set(challenge_data, '{questions}', pg_temp.sin_portada(challenge_data->'questions'))
 where jsonb_typeof(challenge_data->'questions') = 'array'
   and (challenge_data->'questions')::text ~ '/preguntas/lectura/lct-00[123]\.jpg';

update public.live_sessions
   set questions = pg_temp.sin_portada(questions)
 where status <> 'ended'
   and jsonb_typeof(questions) = 'array'
   and questions::text ~ '/preguntas/lectura/lct-00[123]\.jpg';

-- Verificación: debe dar 0.
select count(*) as rondas_con_portada
  from public.course_modules
 where (challenge_data->'questions')::text ~ '/preguntas/lectura/lct-00[123]\.jpg';
