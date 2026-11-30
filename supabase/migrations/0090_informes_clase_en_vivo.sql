-- =============================================
-- 0090 — Informes de la Clase en Vivo, ranking semanal por colegio y acudientes
-- (nov 2026)
-- =============================================
-- 1. live_answers guarda también question_id y componente (rejilla CEINFES,
--    hoy solo Matemáticas). Se copian AL RESPONDER, igual que la evidencia
--    (0086): editar la ruta después no cambia el informe de una clase ya dada.
--    Se rellenan las respuestas anteriores desde el módulo (lo mejor posible:
--    si el módulo ya cambió, lo que tenga hoy).
-- 2. student_guardians: correo del acudiente de cada estudiante (lo carga el
--    admin por Excel; el docente de su colegio lo ve y lo corrige). Tabla
--    aparte y no columna de profiles: "update own profile" deja al estudiante
--    editar su perfil y no debe poder redirigir los informes de su familia.
-- 3. school_weekly_ranking: puntos de la Clase en Vivo sumados en TODAS las
--    materias, por estudiante de un colegio, en una semana (lunes a domingo,
--    hora de Colombia). Los 3 primeros de la semana anterior = mención de honor.
-- 4. school_live_report: informe general del colegio en un rango de fechas
--    (aciertos por materia, evidencia y componente; clases; estudiantes).
--
-- Solo cuentan los participantes con cuenta (clase guiada): los del PIN son
-- anónimos y no tienen colegio. El colegio es profiles.institution_id.
--
-- Aditiva e idempotente. EJECUTAR en el SQL Editor ANTES de desplegar el
-- frontend (el informe del docente ya lee live_answers.componente).
-- Probada con scripts/test-migraciones/run-informes.mjs.
-- =============================================

-- ── 1. Componente e id de la pregunta en cada respuesta ──────────────────
alter table public.live_answers
  add column if not exists question_id text,
  add column if not exists componente  text;

update public.live_answers a
   set question_id = cm.challenge_data->'questions'->a.question_index->>'id',
       componente  = cm.challenge_data->'questions'->a.question_index->>'componente'
  from public.course_modules cm
 where cm.id = a.module_id and a.question_id is null;

-- Igual que 0086 + question_id y componente.
create or replace function public.submit_live_answer(
  p_session uuid, p_participant uuid, p_index int, p_answer int, p_token uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sess public.live_sessions; v_part public.live_participants;
  v_key jsonb; v_correct int; v_base int; v_limit int;
  v_elapsed numeric; v_frac numeric; v_points int; v_ok boolean; v_existing public.live_answers;
  v_evidencia text; v_bank text; v_qid text; v_componente text;
begin
  select * into v_sess from public.live_sessions where id = p_session;
  if v_sess.id is null then raise exception 'Sesión inválida'; end if;
  if v_sess.phase <> 'question' or v_sess.current_index <> p_index then
    raise exception 'La pregunta no está abierta';
  end if;

  select * into v_part from public.live_participants
   where id = p_participant and session_id = p_session;
  if v_part.id is null then raise exception 'Participante inválido'; end if;
  if v_part.claim_token is not null and v_part.claim_token is distinct from p_token then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select * into v_existing from public.live_answers
   where participant_id = p_participant and question_index = p_index
     and module_id is not distinct from v_sess.module_id;
  if v_existing.id is not null then
    return jsonb_build_object('already', true, 'points', v_existing.points, 'is_correct', v_existing.is_correct);
  end if;

  select answer_key->p_index into v_key from public.live_session_keys where session_id = p_session;
  v_correct := (v_key->>'correct')::int;  -- NULL en encuestas: sin respuesta correcta
  v_base    := coalesce((v_key->>'points')::int, 1000);
  v_limit   := coalesce(nullif(v_sess.questions->p_index->>'time_limit_s','')::int,
                         (v_key->>'time_limit_s')::int, v_sess.time_limit_s, 20);
  v_elapsed := extract(epoch from (now() - coalesce(v_sess.question_started_at, now())));

  if v_correct is null then
    v_ok := null;
    v_points := 0;
  else
    v_ok := (p_answer = v_correct);
    if v_ok then
      v_frac   := least(1.0, greatest(0.0, v_elapsed / nullif(v_limit, 0)));
      v_points := round(v_base * (1 - 0.5 * v_frac));
    else
      v_points := 0;
    end if;
  end if;

  select challenge_data->'questions'->p_index->>'evidencia', challenge_data->>'bank',
         challenge_data->'questions'->p_index->>'id', challenge_data->'questions'->p_index->>'componente'
    into v_evidencia, v_bank, v_qid, v_componente
    from public.course_modules where id = v_sess.module_id;

  insert into public.live_answers(session_id, participant_id, question_index, answer_index, is_correct, response_ms, points,
                                  module_id, evidencia, bank, question_id, componente)
  values (p_session, p_participant, p_index, p_answer, v_ok, round(v_elapsed * 1000), v_points,
          v_sess.module_id, v_evidencia, v_bank, v_qid, v_componente);

  update public.live_participants
     set score = score + v_points,
         streak = case when v_correct is null then streak
                       when v_ok then streak + 1 else 0 end,
         last_seen = now()
   where id = p_participant;

  return jsonb_build_object('already', false, 'is_correct', v_ok, 'points', v_points);
end; $$;

grant execute on function public.submit_live_answer(uuid, uuid, int, int, uuid) to anon, authenticated;

-- ── 2. Acudientes ─────────────────────────────────────────────────────────
create table if not exists public.student_guardians (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  email      text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name       text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.student_guardians enable row level security;

-- ¿El usuario actual puede ver los datos de este colegio? Admin, quien es de
-- ese colegio (estudiante o docente) o el docente asignado a él.
create or replace function public.can_see_institution(p_inst uuid)
returns boolean language sql security definer stable set search_path = public as $$
  -- coalesce: sin sesión my_institution() es NULL y "NULL = p_inst" es NULL,
  -- que en un `if not …` dejaría pasar. Tiene que ser false.
  select coalesce(p_inst is not null and (
    public.is_admin()
    or public.my_institution() = p_inst
    or exists (select 1 from public.instructor_institutions ii
                where ii.instructor_id = auth.uid() and ii.institution_id = p_inst)
  ), false);
$$;
grant execute on function public.can_see_institution(uuid) to authenticated;

-- Docente del colegio del estudiante (o admin).
create or replace function public.can_manage_student(p_student uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_admin() or (
    public.is_instructor()
    and public.can_see_institution((select institution_id from public.profiles where id = p_student))
  );
$$;
grant execute on function public.can_manage_student(uuid) to authenticated;

drop policy if exists sg_select on public.student_guardians;
drop policy if exists sg_write  on public.student_guardians;
create policy sg_select on public.student_guardians for select
  using (student_id = auth.uid() or public.can_manage_student(student_id));
create policy sg_write on public.student_guardians for all
  using (public.can_manage_student(student_id))
  with check (public.can_manage_student(student_id));

-- ── 3. Ranking semanal por colegio ────────────────────────────────────────
-- p_week: cualquier fecha de la semana (por defecto, hoy en Colombia).
create or replace function public.school_weekly_ranking(p_institution uuid, p_week date default null)
returns table (student_id uuid, name text, points bigint, classes bigint, subjects bigint, rank bigint, week_start date)
language plpgsql security definer stable set search_path = public as $$
declare
  v_start date := date_trunc('week', coalesce(p_week, (now() at time zone 'America/Bogota')::date))::date;
begin
  if not public.can_see_institution(p_institution) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  with pts as (
    select lp.user_id, sum(lp.score)::bigint as points, count(distinct s.id)::bigint as classes,
           count(distinct s.course_id)::bigint as subjects
      from public.live_participants lp
      join public.live_sessions s on s.id = lp.session_id
      join public.profiles p on p.id = lp.user_id
     where s.status = 'ended'
       and p.institution_id = p_institution and p.role = 'student'
       and (s.ended_at at time zone 'America/Bogota')::date >= v_start
       and (s.ended_at at time zone 'America/Bogota')::date <  v_start + 7
     group by lp.user_id
  )
  select pts.user_id, p.name, pts.points, pts.classes, pts.subjects,
         rank() over (order by pts.points desc), v_start
    from pts join public.profiles p on p.id = pts.user_id
   where pts.points > 0
   order by pts.points desc, p.name
   limit 100;
end; $$;
grant execute on function public.school_weekly_ranking(uuid, date) to authenticated;

-- ── 4. Informe general del colegio ────────────────────────────────────────
-- Aciertos por materia (bank) · evidencia · componente, las clases dadas y el
-- resumen por estudiante, en [p_from, p_to] (fechas de Colombia, inclusivas).
create or replace function public.school_live_report(p_institution uuid, p_from date, p_to date)
returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare v jsonb;
begin
  if not public.can_see_institution(p_institution) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  with ses as (
    select distinct s.id, s.title, s.course_id, c.name as course_name, s.ended_at
      from public.live_sessions s
      join public.live_participants lp on lp.session_id = s.id
      join public.profiles p on p.id = lp.user_id
      left join public.courses c on c.id = s.course_id
     where s.status = 'ended' and p.institution_id = p_institution
       and (s.ended_at at time zone 'America/Bogota')::date between p_from and p_to
  ), ans as (
    select a.*, lp.user_id
      from public.live_answers a
      join public.live_participants lp on lp.id = a.participant_id
      join public.profiles p on p.id = lp.user_id
     where a.session_id in (select id from ses) and p.institution_id = p_institution
       and a.is_correct is not null
  )
  select jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', ses.id, 'title', ses.title, 'course_name', ses.course_name, 'ended_at', ses.ended_at,
        'participants', (select count(*) from public.live_participants lp join public.profiles p on p.id = lp.user_id
                          where lp.session_id = ses.id and p.institution_id = p_institution))
        order by ses.ended_at) from ses), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('bank', bank, 'evidencia', evidencia, 'componente', componente,
                                                           'total', total, 'correct', correct))
        from (select bank, evidencia, componente, count(*) as total, count(*) filter (where is_correct) as correct
                from ans group by bank, evidencia, componente) t), '[]'::jsonb),
    'students', coalesce((select jsonb_agg(jsonb_build_object('name', st.name, 'points', st.points, 'classes', st.classes,
                                                              'total', st.total, 'correct', st.correct) order by st.points desc)
        from (select p.name,
                     (select coalesce(sum(lp2.score), 0) from public.live_participants lp2
                       where lp2.user_id = p.id and lp2.session_id in (select id from ses)) as points,
                     (select count(distinct lp2.session_id) from public.live_participants lp2
                       where lp2.user_id = p.id and lp2.session_id in (select id from ses)) as classes,
                     count(ans.id) as total, count(ans.id) filter (where ans.is_correct) as correct
                from public.profiles p
                join public.live_participants lp on lp.user_id = p.id and lp.session_id in (select id from ses)
                left join ans on ans.participant_id = lp.id
               where p.institution_id = p_institution
               group by p.id, p.name) st), '[]'::jsonb)
  ) into v;
  return v;
end; $$;
grant execute on function public.school_live_report(uuid, date, date) to authenticated;
