-- ============================================================
-- Ajuste de cursos de los usuarios de PRUEBA de Marketing
--   marketing.docente@ceinfes.com
--   marketing.estudiante@ceinfes.com
-- Ambos quedan SOLO con los 6 cursos de la semana de capacitación:
--   Detectives (Lectura Crítica), Biología, Química, Física, Sociales, Matemáticas
-- Todo lo demás se les desactiva. Requiere haber corrido antes
-- crear_usuarios_prueba_marketing.sql.
--
-- PASO 1: corre solo la consulta de "Vista previa" y revisa que salga
--         exactamente 1 curso por asignatura.
-- PASO 2: corre el bloque begin … commit. Si alguna asignatura tiene 0 o
--         más de 1 curso, se detiene sin cambiar nada y dice cuál.
-- ============================================================

-- ── Vista previa (PASO 1) ──────────────────────────────────────────────
select a.asignatura, c.id, c.name, c.is_active
  from (values
    ('Detectives',  '(?i)detective'),
    ('Biología',    '(?i)biolog'),
    ('Química',     '(?i)qu[ií]mica'),
    ('Física',      '(?i)f[ií]sica'),
    ('Sociales',    '(?i)social'),
    ('Matemáticas', '(?i)matem[aá]tica')
  ) as a(asignatura, patron)
  left join public.courses c
    on c.parent_course_id is null and c.name ~ a.patron
 order by a.asignatura, c.name;

-- ── Ajuste (PASO 2) ────────────────────────────────────────────────────
begin;

do $$
declare
  v_inst  uuid;
  v_n     int;
  v_malas text;
begin
  select id into v_inst from public.institutions where name ilike '%ceinfes%';

  -- Ids de los 6 cursos (curso base, sin copias por colegio)
  create temp table _sel on commit drop as
    select a.asignatura, c.id as course_id, c.name
      from (values
        ('Detectives',  '(?i)detective'),
        ('Biología',    '(?i)biolog'),
        ('Química',     '(?i)qu[ií]mica'),
        ('Física',      '(?i)f[ií]sica'),
        ('Sociales',    '(?i)social'),
        ('Matemáticas', '(?i)matem[aá]tica')
      ) as a(asignatura, patron)
      left join public.courses c
        on c.parent_course_id is null and c.name ~ a.patron;

  select string_agg(format('%s → %s curso(s): %s', asignatura, n, nombres), E'\n')
    into v_malas
    from (select asignatura, count(course_id) n, string_agg(name, ' | ') nombres
            from _sel group by asignatura) t
   where n <> 1;
  if v_malas is not null then
    raise exception E'Ajusta los patrones; no hay exactamente 1 curso por asignatura:\n%', v_malas;
  end if;
  select count(distinct course_id) into v_n from _sel;
  if v_n <> 6 then
    raise exception 'Dos asignaturas apuntan al mismo curso (% cursos distintos).', v_n;
  end if;

  create temp table _users on commit drop as
    select id, role from public.profiles
     where lower(email) in ('marketing.docente@ceinfes.com', 'marketing.estudiante@ceinfes.com');
  if (select count(*) from _users) <> 2 then
    raise exception 'No están los 2 usuarios de marketing. Corre primero crear_usuarios_prueba_marketing.sql';
  end if;

  -- 1. Desactivar cualquier otro curso
  update public.user_courses uc set is_active = false
   where uc.user_id in (select id from _users)
     and uc.course_id not in (select course_id from _sel);
  delete from public.course_enrollments ce
   where ce.student_id in (select id from _users)
     and ce.course_id not in (select course_id from _sel);
  delete from public.course_progress cp
   where cp.user_id in (select id from _users)
     and cp.course_id not in (select course_id from _sel);

  -- 2. Dar los 6 cursos a los dos (docente y estudiante)
  insert into public.user_courses (user_id, course_id, is_active)
  select u.id, s.course_id, true from _users u cross join _sel s
  on conflict (user_id, course_id) do update set is_active = true;

  -- 3. Matrícula y progreso vacío solo para el estudiante
  insert into public.course_enrollments (student_id, course_id, institution_id)
  select u.id, s.course_id, v_inst from _users u cross join _sel s
   where u.role = 'student'
  on conflict (student_id, course_id) do nothing;

  insert into public.course_progress (user_id, course_id, xp, completed, badges)
  select u.id, s.course_id, 0, '{}', '{}' from _users u cross join _sel s
   where u.role = 'student'
  on conflict (user_id, course_id) do nothing;
end $$;

commit;

-- ── Verificación ───────────────────────────────────────────────────────
select p.email, p.role,
       (select string_agg(c.name, ', ' order by c.name) from public.user_courses uc
          join public.courses c on c.id = uc.course_id
         where uc.user_id = p.id and uc.is_active) as cursos
  from public.profiles p
 where lower(p.email) in ('marketing.docente@ceinfes.com', 'marketing.estudiante@ceinfes.com');
