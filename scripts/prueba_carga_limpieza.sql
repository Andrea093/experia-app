-- ============================================================
-- Prueba de carga de la Clase en Vivo — limpieza (dic 2026)
-- Borra lo que dejó scripts/stress-live.mjs y, al final (opcional), lo que
-- creó prueba_carga_setup.sql. Correr manual en el SQL Editor.
-- ============================================================

-- 1. Sesiones de la prueba, con sus participantes y respuestas (on delete cascade).
--    Se puede correr entre una prueba y otra.
delete from public.live_sessions where title like 'PRUEBA DE CARGA%';

-- 2. OPCIONAL, cuando ya no se vayan a hacer más pruebas: curso, cuenta y colegio.
--    Quitar los comentarios para correrlo.
-- begin;
-- delete from public.live_sessions
--  where course_id in (select id from public.courses where name = 'PRUEBA DE CARGA — Lectura crítica');
-- delete from public.courses where name = 'PRUEBA DE CARGA — Lectura crítica' and parent_course_id is null;
-- delete from auth.users where lower(email) = 'carga.profesor@prueba-experia.com'
--    or lower(email) like 'carga.est%@prueba-experia.com';
-- delete from public.institutions where name = 'PRUEBA DE CARGA (sin estudiantes)';
-- commit;
