-- ============================================================
-- 0091 — Clase en Vivo: el estudiante entra con el CÓDIGO de su clase,
--        siempre con sesión iniciada (dic 2026)
--
-- Por qué: un mismo curso se da en varios salones a la vez, con profesores y
-- estudiantes distintos. join_live_session_for_course(p_course_id) unía al
-- estudiante a la sesión activa MÁS RECIENTE del curso, así que los
-- estudiantes de dos salones terminaban en la clase del último profesor que
-- la abrió. No hay en la base un vínculo estudiante ↔ salón, así que el
-- estudiante dice a qué clase va escribiendo el código que proyecta su
-- profesor (live_sessions.code, ya único entre las sesiones activas).
--
-- Qué hace:
--   1. join_live_session_by_code(p_code, p_course_id): solo con sesión
--      iniciada. Busca la clase activa con ese código, comprueba que sea del
--      curso en el que está el estudiante (p_course_id, el curso efectivo:
--      la copia del colegio si existe) y que tenga acceso a él. Idempotente:
--      si ya estaba unido (recarga), devuelve su fila.
--   2. Quita la entrada sin código: join_live_session_for_course(uuid) deja
--      de poder ejecutarse (una versión vieja de la app en caché volvería a
--      mandar a todos a la última clase).
--   3. Quita la entrada anónima por PIN (join_live_session, página #/live
--      sin sesión): a pedido, todo estudiante entra con su cuenta.
--   4. has_joined_live_course(p_course_id): ¿el estudiante ya entró alguna
--      vez a una clase en vivo de este curso? Alimenta el candado de TODOS los
--      cursos: hasta entrar a su primera clase con el código, el estudiante no
--      puede usar el curso; desde ese momento queda habilitado para siempre.
--      Cuenta la familia del curso (la ruta base y sus copias por colegio),
--      porque la clase suele vivir en la copia del colegio. Basta con haber
--      ENTRADO (no hace falta que la clase termine). Reemplaza en el frontend
--      a has_completed_live_session (0063, nunca aplicada en producción).
--
-- No toca datos. Correr manual en el SQL Editor.
-- Prueba: scripts/test-migraciones/run-live-codigo.mjs
-- ============================================================

create or replace function public.join_live_session_by_code(p_code text, p_course_id uuid)
returns public.live_participants
language plpgsql security definer set search_path = public as $$
declare
  v_sess public.live_sessions; v_prof public.profiles; v_p public.live_participants;
  v_parent uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para entrar a la clase'; end if;

  select * into v_sess from public.live_sessions
   where code = trim(coalesce(p_code, '')) and status <> 'ended'
   limit 1;
  if v_sess.id is null then
    raise exception 'Ese código no corresponde a ninguna clase activa. Revísalo con tu profesor.';
  end if;

  if v_sess.course_id is distinct from p_course_id then
    raise exception 'Ese código es de una clase de otro curso. Revisa que estés en la sala correcta.';
  end if;

  -- Acceso al curso: el de la clase o su curso base (la clase suele vivir en
  -- la copia del colegio y el acceso se concede sobre el curso base).
  select parent_course_id into v_parent from public.courses where id = v_sess.course_id;
  if not (public.is_admin() or public.is_instructor() or exists (
      select 1 from public.user_courses uc
       where uc.user_id = auth.uid() and uc.is_active
         and uc.course_id in (v_sess.course_id, v_parent))) then
    raise exception 'No tienes acceso al curso de esta clase';
  end if;

  select * into v_p from public.live_participants
   where session_id = v_sess.id and user_id = auth.uid();
  if v_p.id is not null then return v_p; end if;

  select * into v_prof from public.profiles where id = auth.uid();
  insert into public.live_participants(session_id, user_id, nombre, correo, claim_token)
  values (v_sess.id, auth.uid(), coalesce(v_prof.name, 'Estudiante'), v_prof.email, gen_random_uuid())
  returning * into v_p;
  return v_p;
end; $$;

revoke all on function public.join_live_session_by_code(text, uuid) from public, anon;
grant execute on function public.join_live_session_by_code(text, uuid) to authenticated;

-- 2 y 3. Entradas que ya no se usan
revoke execute on function public.join_live_session_for_course(uuid) from public, anon, authenticated;
revoke execute on function public.join_live_session(text, text, text, text, text) from public, anon, authenticated;

-- 4. Candado de todos los cursos hasta la primera clase en vivo
create or replace function public.has_joined_live_course(p_course_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.live_participants lp
      join public.live_sessions ls on ls.id = lp.session_id
      join public.courses c on c.id = ls.course_id
     where lp.user_id = auth.uid()
       and coalesce(c.parent_course_id, c.id) =
           (select coalesce(c2.parent_course_id, c2.id) from public.courses c2 where c2.id = p_course_id)
  );
$$;
revoke all on function public.has_joined_live_course(uuid) from public, anon;
grant execute on function public.has_joined_live_course(uuid) to authenticated;

-- Índice para esa consulta (corre una vez por estudiante al entrar a un curso).
create index if not exists live_participants_user_idx on public.live_participants (user_id);

-- Verificación: true · false · false · true
select has_function_privilege('authenticated', 'public.join_live_session_by_code(text, uuid)', 'execute') as por_codigo,
       has_function_privilege('authenticated', 'public.join_live_session_for_course(uuid)', 'execute') as sin_codigo,
       has_function_privilege('anon', 'public.join_live_session(text,text,text,text,text)', 'execute') as anonima,
       has_function_privilege('authenticated', 'public.has_joined_live_course(uuid)', 'execute') as candado;
