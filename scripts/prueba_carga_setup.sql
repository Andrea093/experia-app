-- ============================================================
-- Prueba de carga de la Clase en Vivo — preparación (dic 2026)
-- La usa scripts/stress-live.mjs.
--
-- Qué hace (idempotente: se puede volver a correr sin duplicar nada):
--   1. Crea el colegio "PRUEBA DE CARGA (sin estudiantes)". Ningún estudiante
--      real pertenece a él, así que nada de lo que se cree aquí le aparece a
--      nadie.
--   2. Crea el curso "PRUEBA DE CARGA — Lectura crítica" con UN módulo: copia
--      de la primera ronda (módulo 4) de la ruta base de Lectura crítica, que
--      ya cumple la regla de competencias de la Guía Saber (0084). El curso no
--      se habilita en ningún colegio ni se le da acceso a ningún estudiante.
--   3. Crea la cuenta de instructor carga.profesor@prueba-experia.com, la
--      asigna al colegio de prueba y le da acceso al curso.
--   4. Crea v_estudiantes cuentas de estudiante (carga.est0001@prueba-experia.com
--      …) en el colegio de prueba, con acceso al curso. Desde 0088 nadie entra
--      a una clase sin cuenta, así que la prueba usa cuentas como en la
--      realidad. Contraseña: la misma v_pass.
--   5. Imprime los dos ids que van en el .env (STRESS_COURSE_ID y
--      STRESS_MODULE_ID).
--
-- ⚠️ Antes de correrlo, cambiar v_pass por una contraseña propia, y ponerla
-- también en el .env como STRESS_PASSWORD. No subir la contraseña al repo.
-- ⚠️ Correr manual en el SQL Editor. Para deshacerlo: prueba_carga_limpieza.sql
-- ============================================================
begin;

do $$
declare
  -- ── Parámetros ──
  v_colegio text := 'PRUEBA DE CARGA (sin estudiantes)';
  v_curso   text := 'PRUEBA DE CARGA — Lectura crítica';
  v_email   text := 'carga.profesor@prueba-experia.com';
  v_pass    text := 'CAMBIAR-ANTES-DE-CORRER';
  v_estudiantes int := 2000;
  -- ─────────────────
  v_inst uuid; v_course uuid; v_src public.course_modules; v_mod uuid; v_id uuid;
  v_hash text; v_email_e text; i int;
begin
  if v_pass = 'CAMBIAR-ANTES-DE-CORRER' then
    raise exception 'Cambia v_pass por una contraseña propia antes de correr el script';
  end if;

  -- 1. Colegio sin estudiantes
  select id into v_inst from public.institutions where name = v_colegio;
  if v_inst is null then
    insert into public.institutions (name) values (v_colegio) returning id into v_inst;
  end if;

  -- 2. Primera ronda de Lectura crítica en la ruta base (tema detective)
  select m.* into v_src
    from public.course_modules m
    join public.courses c on c.id = m.course_id
   where c.theme = 'detective' and c.parent_course_id is null and not coalesce(c.is_template, false)
     and m.challenge_data->>'bank' = 'lectura' and m.challenge_data->>'bankRound' = '1'
   order by c.created_at
   limit 1;
  if v_src.id is null then
    raise exception 'No se encontró la primera ronda de Lectura crítica en la ruta base';
  end if;

  select id into v_course from public.courses where name = v_curso and parent_course_id is null;
  if v_course is null then
    insert into public.courses (name, description, color, is_active)
    values (v_curso, 'Curso técnico para la prueba de carga de la Clase en Vivo. No asignar a estudiantes.',
            '#6B7280', true)
    returning id into v_course;
  end if;

  select id into v_mod from public.course_modules where course_id = v_course order by "order" limit 1;
  if v_mod is null then
    insert into public.course_modules (course_id, title, type, "order", is_enabled, challenge_type, challenge_data, content, xp)
    values (v_course, v_src.title, v_src.type, 1, true, v_src.challenge_type, v_src.challenge_data, v_src.content, v_src.xp)
    returning id into v_mod;
  end if;

  -- 3. Cuenta de instructor (mismo patrón que crear_instructores_ceinfes.sql)
  select id into v_id from auth.users where lower(email) = v_email;
  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
            extensions.crypt(v_pass, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('name', 'Profesor Prueba de Carga', 'role', 'instructor', 'institution_id', v_inst),
            now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
            jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    -- Ya existía: se actualiza la contraseña para que coincida con la del .env.
    update auth.users set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf')) where id = v_id;
  end if;

  insert into public.instructor_institutions (instructor_id, institution_id)
  values (v_id, v_inst) on conflict (instructor_id, institution_id) do nothing;
  insert into public.user_courses (user_id, course_id, is_active)
  values (v_id, v_course, true) on conflict (user_id, course_id) do update set is_active = true;

  -- 4. Estudiantes de prueba. Un solo hash para todos (misma contraseña) y
  --    costo bcrypt bajo: son cuentas desechables y así el script tarda
  --    segundos y no minutos.
  v_hash := extensions.crypt(v_pass, extensions.gen_salt('bf', 6));
  for i in 1..v_estudiantes loop
    v_email_e := 'carga.est' || lpad(i::text, 4, '0') || '@prueba-experia.com';
    select id into v_id from auth.users where lower(email) = v_email_e;
    if v_id is null then
      v_id := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email_e,
              v_hash, now(),
              '{"provider":"email","providers":["email"]}'::jsonb,
              jsonb_build_object('name', 'Estudiante Carga ' || i, 'role', 'student', 'institution_id', v_inst),
              now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v_id, v_id::text,
              jsonb_build_object('sub', v_id::text, 'email', v_email_e, 'email_verified', true),
              'email', now(), now(), now());
    else
      update auth.users set encrypted_password = v_hash where id = v_id;
    end if;
    insert into public.user_courses (user_id, course_id, is_active)
    values (v_id, v_course, true) on conflict (user_id, course_id) do update set is_active = true;
  end loop;
end $$;

commit;

-- 5. Lo que va en el .env (y verificación: rol instructor, 1 módulo con
--    preguntas, 2000 estudiantes con rol student y acceso al curso)
select 'STRESS_COURSE_ID=' || c.id as env_curso,
       'STRESS_MODULE_ID=' || m.id as env_modulo,
       jsonb_array_length(m.challenge_data->'questions') as preguntas,
       (select role from public.profiles where lower(email) = 'carga.profesor@prueba-experia.com') as rol_profesor,
       (select count(*) from public.profiles p
          join public.user_courses uc on uc.user_id = p.id and uc.course_id = c.id and uc.is_active
         where p.email like 'carga.est%@prueba-experia.com' and p.role = 'student') as estudiantes
  from public.courses c
  join public.course_modules m on m.course_id = c.id
 where c.name = 'PRUEBA DE CARGA — Lectura crítica' and c.parent_course_id is null;
