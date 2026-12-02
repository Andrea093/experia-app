-- 0094 · El candado "hasta la primera clase en vivo" vuelve a ser POR CURSO (dic 2026)
--
-- 0091 cerró TODOS los cursos hasta que el estudiante entrara a una clase en
-- vivo. Eso dejó bloqueados los cursos autodirigidos (DCE, GENIA, MOOC), que
-- nunca tienen clase en vivo. Son dos lógicas distintas:
--   · Curso con clase en vivo  → se abre al entrar a la primera clase.
--   · Curso habilitado a mano  → se abre con el acceso (user_courses), sin más.
--
-- El interruptor es `courses.requires_live_to_start` (columna de 0063) y se lee
-- SIEMPRE del curso BASE de la familia: una copia por colegio sigue al curso
-- base, así no hay que activarlo copia por copia. Se edita en Admin → Cursos.
--
-- Idempotente. Ejecutar manual en el SQL Editor.

alter table public.courses
  add column if not exists requires_live_to_start boolean not null default false;

-- Valores iniciales: los cursos de las asignaturas (con tema inmersivo) usan la
-- clase en vivo; los demás (DCE, GENIA, MOOC…) se habilitan a mano.
update public.courses
   set requires_live_to_start = (theme is not null)
 where parent_course_id is null
   and requires_live_to_start is distinct from (theme is not null);

-- ¿El estudiante puede usar este curso? true si el curso base no exige clase en
-- vivo, o si ya entró a alguna clase en vivo de la familia.
create or replace function public.live_gate_open(p_course_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  with fam as (
    select coalesce(c.parent_course_id, c.id) as base_id
      from public.courses c where c.id = p_course_id
  )
  select coalesce((
    select not b.requires_live_to_start
      from fam join public.courses b on b.id = fam.base_id
  ), true)
  or public.has_joined_live_course(p_course_id);
$$;
revoke all on function public.live_gate_open(uuid) from public, anon;
grant execute on function public.live_gate_open(uuid) to authenticated;

-- Verificación
select name, requires_live_to_start from public.courses
 where parent_course_id is null order by requires_live_to_start desc, name;
