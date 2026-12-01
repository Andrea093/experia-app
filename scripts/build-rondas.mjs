// Genera las migraciones de las rondas (0075, 0078, 0080, 0084, 0089, 0092, 0093) a partir del
// banco de preguntas (src/lib/questionBank.json): las preguntas
// predeterminadas de la primera ronda (módulo 4) y la ronda final (módulo 6)
// de cada asignatura van COPIADAS en la migración.
//
//   node scripts/build-rondas.mjs
//
// El banco a su vez lo arma scripts/banco-preguntas/curate.py desde los Word
// del equipo académico (ver scripts/banco-preguntas/README.md).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bankToModuleQuestion } from '../src/lib/questionBankMeta.js'
import { SABER_GUIDES, MIN_ROUND_QUESTIONS, checkRound } from '../src/lib/saberGuide.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bank = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/lib/questionBank.json'), 'utf8'))
const byId = Object.fromEntries(bank.questions.map(q => [q.id, q]))

// Cómo se encuentra cada asignatura en la BD: por una copia por colegio ya
// conocida (0062/0065/0067) o, para los cursos que creó 0073, por nombre.
const FAMILIAS = [
  { area: 'matematicas', label: 'Matemáticas',  ref: "'88136e1a-4564-45bd-b514-0ad6690b182c'::uuid" },
  { area: 'lectura',     label: 'Lenguaje',     ref: "'d4aa2014-aa49-46d1-8ac3-7e5842fc8dc1'::uuid" },
  { area: 'biologia',    label: 'Biología',     ref: "'4d2af3cd-767e-4e14-a364-23fd596ada10'::uuid" },
  { area: 'fisica',      label: 'Física',       nombre: 'Ciencias Naturales — Física' },
  { area: 'quimica',     label: 'Química',      nombre: 'Ciencias Naturales — Química' },
]

const ronda = (area, n) => {
  const ids = bank.defaults[area][`r${n}`]
  return {
    bank: area, bankRound: n,
    // Una ronda en vivo no frena la ruta: sin puntaje mínimo.
    passingScore: 0,
    questions: ids.map(id => bankToModuleQuestion(byId[id], bank)),
  }
}

const dollar = (tag, obj) => {
  const s = JSON.stringify(obj)
  if (s.includes(`$${tag}$`)) throw new Error('etiqueta $ en el contenido')
  return `$${tag}$${s}$${tag}$::jsonb`
}

const familias = FAMILIAS.map(f => {
  const base = f.ref
    ? `(select coalesce(parent_course_id, id) from public.courses where id = ${f.ref})`
    : `(select id from public.courses where parent_course_id is null and name like '%${f.nombre}' order by created_at limit 1)`
  return `    ('${f.area}', '${f.label}', ${base},
      ${dollar(f.area.slice(0, 3) + '1', ronda(f.area, 1))},
      ${dollar(f.area.slice(0, 3) + '2', ronda(f.area, 2))})`
}).join(',\n')

const resumen = FAMILIAS.map(f => {
  const d = bank.defaults[f.area]
  return `--   ${f.label.padEnd(12)} primera ronda ${String(d.r1.length).padStart(2)} · ronda final ${String(d.r2.length).padStart(2)} · banco ${bank.questions.filter(q => q.area === f.area).length}`
}).join('\n')

const sql = `-- ============================================================
-- 0075_rondas_banco_preguntas.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano: cambia el banco
-- (src/lib/questionBank.json) y vuelve a correr el script.
--
-- Módulos 4 (primera ronda) y 6 (ronda final) de las rutas de 7 módulos:
-- pasan a ser rondas de preguntas que la Clase en Vivo sincroniza una a una
-- (tipo Kahoot). Por dentro son un reto 'quiz' — es lo único que el modo en
-- vivo sabe recorrer pregunta a pregunta —, pero conservan su id, título,
-- orden, XP y progreso, y el mapa los sigue rotulando como MÓDULO
-- (challenge_data.bank, ver src/lib/questionBankMeta.js).
--
-- Preguntas predeterminadas (el tutor las cambia desde el editor de ruta,
-- eligiendo del banco):
${resumen}
--   Ciencias Sociales: aún no hay preguntas → sus módulos 4 y 6 no se tocan.
--
-- Qué hace:
--   1. _snapshot_module_questions: la clase en vivo ahora también lleva a los
--      estudiantes el texto de lectura (passage), la pista del tutor (hint) y
--      la segunda parte del enunciado (questionAfter). La respuesta correcta
--      sigue SOLO en live_session_keys, igual que antes.
--   2. En cada curso de esas asignaturas (curso base + copias por colegio)
--      convierte los módulos de "order" 4 y 6 SOLO si siguen sin contenido
--      propio: dicen "Pendiente" o traen el banco viejo en texto (0064).
--      Si un tutor ya los editó a mano, NO se tocan (lo informa).
--
-- Idempotente: lo ya convertido se informa como "YA APLICADA".
-- EJECUTAR en Supabase SQL Editor.
-- ============================================================

-- ── 1. Snapshot de preguntas con texto de lectura y pista ───────────────
create or replace function public._snapshot_module_questions(p_module_id uuid, p_default_time int default 20)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_questions jsonb;
  v_snapshot  jsonb := '[]'::jsonb;
  v_keys      jsonb := '[]'::jsonb;
  q jsonb;
begin
  select challenge_data->'questions' into v_questions from public.course_modules where id = p_module_id;

  for q in select value from jsonb_array_elements(coalesce(v_questions, '[]'::jsonb)) as t(value) loop
    v_snapshot := v_snapshot || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'question',      q->>'question',
      'questionAfter', q->>'questionAfter',
      'options',       coalesce(q->'options', '[]'::jsonb),
      'image',         q->>'image',
      'imageHeight',   q->'imageHeight',
      'passage',       q->'passage',
      'hint',          q->>'hint',
      'time_limit_s',  coalesce(nullif(q->>'timeLimit','')::int, p_default_time)
    )));
    v_keys := v_keys || jsonb_build_array(jsonb_build_object(
      'correct',          (q->>'correct')::int,
      'points',           coalesce(nullif(q->>'points','')::int, 1000),
      'time_limit_s',     coalesce(nullif(q->>'timeLimit','')::int, p_default_time),
      'explanation',      q->>'explanation',
      'explanationImage', q->>'explanationImage'
    ));
  end loop;

  return jsonb_build_object('snapshot', v_snapshot, 'keys', v_keys);
end; $$;
revoke execute on function public._snapshot_module_questions(uuid, int) from public;

-- ── 2. Rondas predeterminadas ───────────────────────────────────────────
drop table if exists _0075_estado;
create temp table _0075_estado (paso int, asignatura text, estado text, detalle text);

do $$
declare
  f record; c record; m record;
  v_ronda int; v_cd jsonb; v_mod_ronda text;
begin
  for f in
    select * from (values
${familias}
    ) as t(area, label, base_id, r1, r2)
  loop
    if f.base_id is null then
      insert into _0075_estado values (1, f.label, 'CURSO NO ENCONTRADO', 'No existe en esta base de datos: no se cambió nada.');
      continue;
    end if;

    for c in
      select id, name, draft_modules is not null as has_draft from public.courses
       where id = f.base_id or parent_course_id = f.base_id
       order by parent_course_id nulls first, name
    loop
      -- Un borrador sin publicar en el editor de ruta trae los módulos 4 y 6
      -- VIEJOS: si el tutor lo publica, deshace esta migración en su colegio.
      if c.has_draft then
        insert into _0075_estado values (3, f.label, 'BORRADOR PENDIENTE',
          c.name || ': tiene un borrador sin publicar en el editor de ruta. Que el tutor lo descarte (o importe la ruta base) antes de publicar, o volverán los módulos 4 y 6 anteriores.');
      end if;
      foreach v_ronda in array array[4, 6] loop
        v_cd := case when v_ronda = 4 then f.r1 else f.r2 end;
        v_mod_ronda := case when v_ronda = 4 then 'primera ronda' else 'ronda final' end;
        select * into m from public.course_modules where course_id = c.id and "order" = v_ronda;

        if m.id is null then
          insert into _0075_estado values (2, f.label, 'SIN MÓDULO ' || v_ronda, c.name || ': la ruta no tiene módulo en la posición ' || v_ronda || '.');
        elsif m.type = 'challenge' and m.challenge_data ? 'bank' then
          insert into _0075_estado values (2, f.label, 'YA APLICADA', c.name || ' · ' || m.title || ' (' || v_mod_ronda || ')');
        elsif m.type = 'lesson'
          and (m.content @> '[{"title":"Pendiente"}]'::jsonb or m.content::text like '%Banco de preguntas%') then
          update public.course_modules
             set type = 'challenge',
                 challenge_type = 'quiz',
                 challenge_data = v_cd,
                 -- Se conserva la guía del bloque (frase de apertura, cómo
                 -- ejecutarlo); se retira el marcador "Pendiente" y el banco
                 -- viejo en texto, que ahora vive como preguntas reales.
                 content = coalesce((
                   select jsonb_agg(e order by i)
                     from jsonb_array_elements(m.content) with ordinality as t(e, i)
                    where coalesce(e->>'title', '') <> 'Pendiente'
                      and coalesce(e->>'title', '') not like 'Banco de preguntas%'
                 ), '[]'::jsonb),
                 updated_at = now()
           where id = m.id;
          insert into _0075_estado values (2, f.label, 'APLICADA',
            format('%s · %s (%s): %s preguntas.', c.name, m.title, v_mod_ronda, jsonb_array_length(v_cd->'questions')));
        else
          insert into _0075_estado values (2, f.label, 'NO TOCADO',
            format('%s · %s (%s): ya tiene contenido propio (%s). Cárgale preguntas desde el editor de ruta.', c.name, m.title, v_mod_ronda, m.type));
        end if;
      end loop;
    end loop;
  end loop;
end $$;

select asignatura, estado, detalle from _0075_estado order by paso, asignatura, estado, detalle;
`

// Una migración ya aplicada en Supabase no se reescribe: si el banco cambia
// después, el cambio va en una migración NUEVA (como 0080 para Matemáticas).
// --force las regenera todas (solo para una base que aún no las corrió).
const FORCE = process.argv.includes('--force')
const writeMigration = (file, content) => {
  const out = path.join(ROOT, 'supabase/migrations', file)
  if (fs.existsSync(out) && !FORCE) {
    console.log('Sin cambios', file, '(ya existe; ya aplicada — usa --force para regenerarla)')
    return
  }
  fs.writeFileSync(out, content)
  console.log('Escrito', file, `(${(content.length / 1024).toFixed(0)} KB)`)
}

writeMigration('0075_rondas_banco_preguntas.sql', sql)

// ── 0078: rondas de Ciencias Sociales (llegaron después de aplicar 0075) ──────
// Mismas reglas que 0075, pero recorriendo la familia COMPLETA del curso
// (copias de copias): 0076 enseñó que no basta con base + copias directas.
const soc = { label: 'Ciencias Sociales', ref: "'9e6ddb8b-bcf1-42c0-926b-cc8037cb70b3'::uuid" }
const sql78 = `-- ============================================================
-- 0078_rondas_sociales.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- Ciencias Sociales y Competencias Ciudadanas: módulos 4 (primera ronda) y 6
-- (ronda final) pasan a ser rondas de preguntas del banco (igual que 0075 en
-- las otras asignaturas, ver §14 de CLAUDE.md). 49 preguntas en el banco, con
-- DIFICULTAD REAL del documento del equipo académico:
--   primera ronda: ${bank.defaults.sociales.r1.length} preguntas de dificultad baja y media
--   ronda final:   ${bank.defaults.sociales.r2.length} preguntas de dificultad alta
-- Recorre la familia COMPLETA del curso (base, copias por colegio y copias de
-- copias). Solo convierte módulos que siguen "Pendiente" (o con el banco viejo
-- en texto); lo editado a mano se respeta y se informa.
-- Requiere 0075 (snapshot con texto de lectura y pista). Idempotente.
-- EJECUTAR en Supabase SQL Editor.
-- ============================================================

drop table if exists _0078_estado;
create temp table _0078_estado (estado text, curso text, detalle text);

do $$
declare
  v_base uuid := (select coalesce(parent_course_id, id) from public.courses where id = ${soc.ref});
  v_r1 jsonb := ${dollar('soc1', ronda('sociales', 1))};
  v_r2 jsonb := ${dollar('soc2', ronda('sociales', 2))};
  c record; m record; v_ronda int; v_cd jsonb; v_nombre text;
begin
  if v_base is null then
    insert into _0078_estado values ('CURSO NO ENCONTRADO', '—', 'No existe el curso de Ciencias Sociales en esta base de datos.');
    return;
  end if;

  for c in
    with recursive fam as (
      select id from public.courses where id = v_base
      union
      select ch.id from public.courses ch join fam on ch.parent_course_id = fam.id
    )
    select co.id, co.name, co.draft_modules is not null as has_draft
      from public.courses co join fam on fam.id = co.id
     order by co.parent_course_id nulls first, co.name
  loop
    if c.has_draft then
      insert into _0078_estado values ('BORRADOR PENDIENTE', c.name,
        'Tiene un borrador sin publicar en el editor de ruta: descartarlo antes de publicar, o volverán los módulos 4 y 6 anteriores.');
    end if;
    foreach v_ronda in array array[4, 6] loop
      v_cd := case when v_ronda = 4 then v_r1 else v_r2 end;
      v_nombre := case when v_ronda = 4 then 'primera ronda' else 'ronda final' end;
      select * into m from public.course_modules where course_id = c.id and "order" = v_ronda;
      if m.id is null then
        insert into _0078_estado values ('SIN MÓDULO ' || v_ronda, c.name, 'La ruta no tiene módulo en esa posición.');
      elsif m.type = 'challenge' and m.challenge_data ? 'bank' then
        insert into _0078_estado values ('YA APLICADA', c.name, m.title || ' (' || v_nombre || ')');
      elsif m.type = 'lesson'
        and (m.content @> '[{"title":"Pendiente"}]'::jsonb or m.content::text like '%Banco de preguntas%') then
        update public.course_modules
           set type = 'challenge', challenge_type = 'quiz', challenge_data = v_cd,
               content = coalesce((
                 select jsonb_agg(e order by i)
                   from jsonb_array_elements(m.content) with ordinality as t(e, i)
                  where coalesce(e->>'title', '') <> 'Pendiente'
                    and coalesce(e->>'title', '') not like 'Banco de preguntas%'
               ), '[]'::jsonb),
               updated_at = now()
         where id = m.id;
        insert into _0078_estado values ('APLICADA', c.name,
          format('%s (%s): %s preguntas.', m.title, v_nombre, jsonb_array_length(v_cd->'questions')));
      else
        insert into _0078_estado values ('NO TOCADO', c.name,
          format('%s (%s): ya tiene contenido propio (%s). Cárgale preguntas desde el editor de ruta.', m.title, v_nombre, m.type));
      end if;
    end loop;
  end loop;
end $$;

select estado, curso, detalle from _0078_estado order by estado, curso;
`
writeMigration('0078_rondas_sociales.sql', sql78)

// ── 0080: Matemáticas cambia de banco (documento de 50 preguntas, oct 2026) ──
// 0075 ya cargó las rondas con el banco anterior (ids "mat-NN"); 0080 cambia
// esas preguntas por las nuevas ("mate-NN"). Reemplaza solo rondas cuyas
// preguntas vienen TODAS del banco anterior; si el tutor agregó preguntas
// propias, no toca nada y lo informa.
const mat = FAMILIAS.find(f => f.area === 'matematicas')
const sql80 = `-- ============================================================
-- 0080_rondas_matematicas_nuevo_banco.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- Matemáticas cambia de banco de preguntas: el documento del equipo
-- académico de 50 preguntas (tipo Saber) reemplaza al de 20. Los módulos 4
-- (primera ronda) y 6 (ronda final) cambian sus preguntas por:
--   primera ronda: ${bank.defaults.matematicas.r1.join(', ')}
--   ronda final:   ${bank.defaults.matematicas.r2.join(', ')}
-- (en la ronda va la 4–6 completa en la primera y la 9–13 completa en la
-- final: comparten información y no se parten).
--
-- Qué toca, en la familia COMPLETA del curso (base, copias por colegio y
-- copias de copias):
--   - Ronda cuyas preguntas vienen TODAS del banco anterior (ids "mat-NN",
--     sean las predeterminadas o elegidas por el tutor) → REEMPLAZADA.
--     Solo cambia challenge_data.questions: título, orden, XP, progreso de
--     los estudiantes y la guía del bloque se conservan.
--   - Ronda con preguntas propias del tutor → NO TOCADO (se informa).
--   - Ronda que ya tiene el banco nuevo ("mate-NN") → YA APLICADA.
-- Los ids nuevos son distintos a propósito: el análisis de ítems agrupa por
-- id y no debe mezclar respuestas de preguntas diferentes.
-- Además, la clase en vivo pasa a llevar las imágenes de las OPCIONES
-- (optionImages): las preguntas 12, 33, 42 y 43 tienen gráficas o tablas
-- como opciones de respuesta.
-- Requiere 0075. Idempotente. EJECUTAR en Supabase SQL Editor.
-- ============================================================

-- ── 1. Snapshot de la clase en vivo con imágenes por opción ────────────
-- Igual que en 0075 + 'optionImages'. La respuesta correcta sigue SOLO en
-- live_session_keys.
create or replace function public._snapshot_module_questions(p_module_id uuid, p_default_time int default 20)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_questions jsonb;
  v_snapshot  jsonb := '[]'::jsonb;
  v_keys      jsonb := '[]'::jsonb;
  q jsonb;
begin
  select challenge_data->'questions' into v_questions from public.course_modules where id = p_module_id;

  for q in select value from jsonb_array_elements(coalesce(v_questions, '[]'::jsonb)) as t(value) loop
    v_snapshot := v_snapshot || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'question',      q->>'question',
      'questionAfter', q->>'questionAfter',
      'options',       coalesce(q->'options', '[]'::jsonb),
      'optionImages',  q->'optionImages',
      'image',         q->>'image',
      'imageHeight',   q->'imageHeight',
      'passage',       q->'passage',
      'hint',          q->>'hint',
      'time_limit_s',  coalesce(nullif(q->>'timeLimit','')::int, p_default_time)
    )));
    v_keys := v_keys || jsonb_build_array(jsonb_build_object(
      'correct',          (q->>'correct')::int,
      'points',           coalesce(nullif(q->>'points','')::int, 1000),
      'time_limit_s',     coalesce(nullif(q->>'timeLimit','')::int, p_default_time),
      'explanation',      q->>'explanation',
      'explanationImage', q->>'explanationImage'
    ));
  end loop;

  return jsonb_build_object('snapshot', v_snapshot, 'keys', v_keys);
end; $$;
revoke execute on function public._snapshot_module_questions(uuid, int) from public;

-- ── 2. Preguntas nuevas en las rondas ───────────────────────────────────
drop table if exists _0080_estado;
create temp table _0080_estado (estado text, curso text, detalle text);

do $$
declare
  v_base uuid := (select coalesce(parent_course_id, id) from public.courses where id = ${mat.ref});
  v_r1 jsonb := ${dollar('mat1', ronda('matematicas', 1))};
  v_r2 jsonb := ${dollar('mat2', ronda('matematicas', 2))};
  c record; m record; v_ronda int; v_new jsonb; v_nombre text;
  v_total int; v_viejas int; v_nuevas int;
begin
  if v_base is null then
    insert into _0080_estado values ('CURSO NO ENCONTRADO', '—', 'No existe el curso de Matemáticas en esta base de datos.');
    return;
  end if;

  for c in
    with recursive fam as (
      select id from public.courses where id = v_base
      union
      select ch.id from public.courses ch join fam on ch.parent_course_id = fam.id
    )
    select co.id, co.name, co.draft_modules is not null as has_draft
      from public.courses co join fam on fam.id = co.id
     order by co.parent_course_id nulls first, co.name
  loop
    -- El borrador guarda los módulos con las preguntas VIEJAS: publicarlo
    -- deshace esta migración en ese curso.
    if c.has_draft then
      insert into _0080_estado values ('BORRADOR PENDIENTE', c.name,
        'Tiene un borrador sin publicar en el editor de ruta: descartarlo antes de publicar, o volverán las preguntas anteriores.');
    end if;
    foreach v_ronda in array array[4, 6] loop
      v_new := case when v_ronda = 4 then v_r1 else v_r2 end;
      v_nombre := case when v_ronda = 4 then 'primera ronda' else 'ronda final' end;
      select * into m from public.course_modules where course_id = c.id and "order" = v_ronda;
      if m.id is null then
        insert into _0080_estado values ('SIN MÓDULO ' || v_ronda, c.name, 'La ruta no tiene módulo en esa posición.');
        continue;
      end if;
      if not (m.type = 'challenge' and m.challenge_data->>'bank' = 'matematicas') then
        insert into _0080_estado values ('NO ES RONDA', c.name,
          format('%s (%s): no es una ronda del banco (%s). No se cambió.', m.title, v_nombre, m.type));
        continue;
      end if;
      select count(*),
             count(*) filter (where e->>'id' ~ '^mat-[0-9]{2}$'),
             count(*) filter (where e->>'id' like 'mate-%')
        into v_total, v_viejas, v_nuevas
        from jsonb_array_elements(coalesce(m.challenge_data->'questions', '[]'::jsonb)) as t(e);
      if v_total > 0 and v_nuevas = v_total then
        insert into _0080_estado values ('YA APLICADA', c.name, m.title || ' (' || v_nombre || ')');
      elsif v_viejas = v_total then
        update public.course_modules
           set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_new->'questions'),
               updated_at = now()
         where id = m.id;
        insert into _0080_estado values ('REEMPLAZADA', c.name,
          format('%s (%s): %s preguntas del banco anterior → %s del nuevo.', m.title, v_nombre, v_total, jsonb_array_length(v_new->'questions')));
      else
        insert into _0080_estado values ('NO TOCADO', c.name,
          format('%s (%s): tiene %s preguntas propias del tutor y %s del banco anterior. Cámbialas desde el editor de ruta ("Elegir del banco").',
                 m.title, v_nombre, v_total - v_viejas - v_nuevas, v_viejas));
      end if;
    end loop;
  end loop;
end $$;

select estado, curso, detalle from _0080_estado order by estado, curso;
`
writeMigration('0080_rondas_matematicas_nuevo_banco.sql', sql80)

// ── 0084: distribución por competencias de la Guía Saber 11 (regla inviolable) ──
// Los catálogos salen de src/lib/saberGuide.js, así que SQL y frontend no pueden
// discrepar sobre qué evidencia pertenece a qué competencia.
const guiaSql = (area) => {
  const comps = SABER_GUIDES[area].competencias
  const ev = {}
  comps.forEach((c, i) => c.afirmaciones.forEach(a => Object.keys(a.evidencias).forEach(code => { ev[code] = i + 1 })))
  return { pct: comps.map(c => c.pct), names: comps.map(c => c.short), ev }
}
const guiasSql = JSON.stringify(Object.fromEntries(Object.keys(SABER_GUIDES).map(a => [a, guiaSql(a)])))
const evidencias = Object.fromEntries(bank.questions.map(q => [q.id, q.evidencia]))
const rondasNuevas = Object.fromEntries(Object.keys(bank.defaults).map(a => [a, {
  1: bank.defaults[a].r1.map(id => bankToModuleQuestion(byId[id], bank)),
  2: bank.defaults[a].r2.map(id => bankToModuleQuestion(byId[id], bank)),
}]))
for (const [a, r] of Object.entries(rondasNuevas)) for (const n of [1, 2]) {
  const c = checkRound(a, r[n])
  if (!c.ok) throw new Error(`Ronda predeterminada ${a} ${n} no cumple la guía: ${c.problems.join(' ')}`)
}
const reparto = Object.entries(bank.defaults).map(([a, d]) =>
  `--   ${a.padEnd(12)} primera: ${d.r1.join(' ')}\n--   ${' '.repeat(12)} final:   ${d.r2.join(' ')}`).join('\n')

const sql84 = `-- ============================================================
-- 0084_equilibrio_competencias_saber.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- REGLA QUE NO SE PUEDE ROMPER: toda ronda de preguntas de una sesión cumple la
-- distribución por competencias de la Guía de orientación Saber 11.° 2026-1:
--   Matemáticas        Interpretación 34 · Formulación 43 · Argumentación 23
--   Lectura crítica    Contenidos locales 25 · Articulación 42 · Reflexión 33
--   Sociales           Pensamiento social 30 · Perspectivas 40 · Reflexivo 30
--   Ciencias           Uso comprensivo 30 · Explicación 30 · Indagación 40
-- Los porcentajes se llevan a preguntas enteras por mayor residuo (10 preguntas
-- = Matemáticas 4/4/2, Lectura 3/4/3, Sociales 3/4/3, Ciencias 3/3/4).
--
-- Qué hace:
--   1. saber_round_problem(): dice por qué una ronda no cumple (NULL = cumple).
--   2. Trigger en live_sessions: el servidor no deja entrar en una clase en vivo
--      a una ronda que no cumpla, venga de donde venga la petición.
--   3. A cada pregunta del banco que ya está en un módulo le pone su evidencia y,
--      en cada ronda de cualquier curso (base, copias y plantillas):
--        - si ya cumple → EQUILIBRADA: se conservan sus preguntas;
--        - si no cumple y todas son del banco → REEMPLAZADA por las predeterminadas;
--        - si no cumple y tiene preguntas propias del tutor → NO TOCADO: no se le
--          borra nada, y queda BLOQUEADA en vivo hasta que el tutor la equilibre.
--      Solo cambia challenge_data.questions: título, orden, XP y progreso se conservan.
--
-- Rondas predeterminadas:
${reparto}
--
-- Idempotente. EJECUTAR en Supabase SQL Editor ANTES de desplegar el frontend:
-- el frontend ya exige la regla al iniciar una clase.
-- ============================================================

-- ── 1. ¿Por qué no cumple esta ronda? ───────────────────────────────────
create or replace function public.saber_round_problem(p_cd jsonb)
returns text
language plpgsql immutable set search_path = public as $$
declare
  v_guias constant jsonb := $guia$${guiasSql}$guia$::jsonb;
  v_guia jsonb := v_guias -> (p_cd->>'bank');
  v_qs jsonb := coalesce(p_cd->'questions', '[]'::jsonb);
  v_n int := jsonb_array_length(coalesce(p_cd->'questions', '[]'::jsonb));
  v_k int; v_left int; v_comp int; v_sin int := 0;
  v_actual int[]; v_req int[]; v_problem text := '';
  q jsonb; r record;
begin
  if v_guia is null then return null; end if;
  v_k := jsonb_array_length(v_guia->'pct');
  if v_n < ${MIN_ROUND_QUESTIONS} then
    return format('necesita al menos ${MIN_ROUND_QUESTIONS} preguntas (tiene %s)', v_n);
  end if;

  v_actual := array_fill(0, array[v_k]);
  for q in select value from jsonb_array_elements(v_qs) loop
    v_comp := (v_guia->'ev'->>(q->>'evidencia'))::int;
    if v_comp is null then v_sin := v_sin + 1;
    else v_actual[v_comp] := v_actual[v_comp] + 1; end if;
  end loop;
  if v_sin > 0 then return format('%s pregunta(s) sin evidencia de la guía', v_sin); end if;

  -- Mayor residuo; empate: la primera de la guía (igual que requiredDistribution).
  v_req := array_fill(0, array[v_k]);
  v_left := v_n;
  for r in select i, (v_guia->'pct'->>(i - 1))::int * v_n as p from generate_series(1, v_k) as i loop
    v_req[r.i] := r.p / 100;
    v_left := v_left - r.p / 100;
  end loop;
  for r in select i from generate_series(1, v_k) as i
            order by ((v_guia->'pct'->>(i - 1))::int * v_n) % 100 desc, i limit v_left loop
    v_req[r.i] := v_req[r.i] + 1;
  end loop;

  for r in select i from generate_series(1, v_k) as i loop
    if v_actual[r.i] <> v_req[r.i] then
      v_problem := v_problem || format('%s: debe tener %s y tiene %s. ', v_guia->'names'->>(r.i - 1), v_req[r.i], v_actual[r.i]);
    end if;
  end loop;
  return nullif(trim(v_problem), '');
end; $$;
grant execute on function public.saber_round_problem(jsonb) to authenticated;

-- ── 2. El servidor no deja entrar a una ronda que no cumpla ─────────────
create or replace function public.guard_live_round_balance()
returns trigger
language plpgsql security definer set search_path = public as $$
declare m record; v_problem text;
begin
  if new.module_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.module_id is not distinct from old.module_id then return new; end if;
  select title, type, challenge_type, challenge_data into m from public.course_modules where id = new.module_id;
  if m.type = 'challenge' and m.challenge_type = 'quiz' and m.challenge_data ? 'bank' then
    v_problem := public.saber_round_problem(m.challenge_data);
    if v_problem is not null then
      raise exception 'La ronda «%» no cumple la distribución de competencias de la Guía Saber 11 (%). Corrígela en el editor de ruta.', m.title, v_problem
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists live_round_balance on public.live_sessions;
create trigger live_round_balance
  before insert or update of module_id on public.live_sessions
  for each row execute function public.guard_live_round_balance();

-- ── 3. Evidencias y rondas equilibradas ─────────────────────────────────
drop table if exists _0084_estado;
create temp table _0084_estado (estado text, curso text, detalle text);

do $$
declare
  v_ev constant jsonb := $ev$${JSON.stringify(evidencias)}$ev$::jsonb;
  v_rondas constant jsonb := $ronda84$${JSON.stringify(rondasNuevas)}$ronda84$::jsonb;
  m record; v_tagged jsonb; v_cd jsonb; v_new jsonb; v_todas_banco boolean; v_problem text;
begin
  for m in
    select cm.id, cm.title, cm.challenge_data, c.name
      from public.course_modules cm join public.courses c on c.id = cm.course_id
     where cm.type = 'challenge' and cm.challenge_data ? 'bank'
     order by c.name, cm."order"
  loop
    select coalesce(jsonb_agg(case when v_ev ? (e->>'id')
                                   then e || jsonb_build_object('evidencia', v_ev->>(e->>'id'))
                                   else e end order by i), '[]'::jsonb),
           coalesce(bool_and(v_ev ? (e->>'id')), false)
      into v_tagged, v_todas_banco
      from jsonb_array_elements(coalesce(m.challenge_data->'questions', '[]'::jsonb)) with ordinality as t(e, i);
    v_cd := jsonb_set(m.challenge_data, '{questions}', v_tagged);
    v_problem := public.saber_round_problem(v_cd);
    v_new := v_rondas -> (m.challenge_data->>'bank') -> (m.challenge_data->>'bankRound');

    if v_problem is null then
      if v_cd is distinct from m.challenge_data then
        update public.course_modules set challenge_data = v_cd, updated_at = now() where id = m.id;
      end if;
      insert into _0084_estado values ('EQUILIBRADA', m.name, m.title);
    elsif v_todas_banco and v_new is not null then
      update public.course_modules
         set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_new), updated_at = now()
       where id = m.id;
      insert into _0084_estado values ('REEMPLAZADA', m.name, format('%s: ahora tiene las predeterminadas equilibradas.', m.title));
    else
      if v_cd is distinct from m.challenge_data then
        update public.course_modules set challenge_data = v_cd, updated_at = now() where id = m.id;
      end if;
      insert into _0084_estado values ('NO TOCADO — BLOQUEADA EN VIVO', m.name,
        format('%s: tiene preguntas propias y no cumple (%s). El tutor debe equilibrarla en el editor de ruta.', m.title, v_problem));
    end if;
  end loop;

  insert into _0084_estado
    select 'BORRADOR PENDIENTE', name, 'Tiene un borrador sin publicar: el editor le exigirá la distribución antes de publicarlo.'
      from public.courses where draft_modules::text like '%"bank"%';
end $$;

select estado, curso, detalle from _0084_estado order by estado, curso, detalle;
`
writeMigration('0084_equilibrio_competencias_saber.sql', sql84)

// ── 0089: Matemáticas cambia de banco otra vez (nov 2026) ─────────────────────
// 226 preguntas "dificultad media o alta" con la rejilla CEINFES (ids "mt-NNN")
// reemplazan a TODO el banco anterior ("mate-NN": documento de 50 + cuadernillo
// + diagnóstica). Mismas reglas que 0080: solo se reemplazan rondas cuyas
// preguntas vienen TODAS de un banco anterior de Matemáticas.
const mateR = { 1: ronda('matematicas', 1), 2: ronda('matematicas', 2) }
for (const n of [1, 2]) {
  const c = checkRound('matematicas', mateR[n].questions)
  if (!c.ok) throw new Error(`0089: la ronda ${n} de Matemáticas no cumple la guía: ${c.problems.join(' ')}`)
}
const sql89 = `-- ============================================================
-- 0089_rondas_matematicas_banco_rejilla.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- Matemáticas cambia de banco de preguntas (nov 2026): 226 preguntas de
-- dificultad media o alta de los productos CEINFES, clasificadas con la
-- rejilla «códigos guía 2022» (competencia, componente, tema…), reemplazan a
-- TODO el banco anterior. Los módulos 4 (primera ronda, dificultad media) y 6
-- (ronda final, dificultad difícil) cambian sus preguntas por:
--   primera ronda: ${bank.defaults.matematicas.r1.join(', ')}
--   ronda final:   ${bank.defaults.matematicas.r2.join(', ')}
-- Ambas cumplen la distribución por competencias de la Guía Saber 11 (4/4/2).
--
-- Qué toca, en la familia COMPLETA del curso (base, copias por colegio y
-- copias de copias):
--   - Ronda cuyas preguntas vienen TODAS de un banco anterior de Matemáticas
--     (ids "mat-NN" o "mate-NN", predeterminadas o elegidas por el tutor)
--     → REEMPLAZADA. Solo cambia challenge_data.questions: título, orden, XP,
--     progreso de los estudiantes y la guía del bloque se conservan.
--   - Ronda con preguntas propias del tutor → NO TOCADO (se informa).
--   - Ronda que ya tiene el banco nuevo ("mt-NNN") → YA APLICADA.
-- Ids nuevos a propósito: el análisis de ítems agrupa por id y no debe
-- mezclar respuestas de preguntas distintas.
-- No cambia funciones: el snapshot de la clase en vivo (0080) ya lleva
-- questionAfter, optionImages y el texto de apoyo (passage).
-- Requiere 0080 y 0084. Idempotente. EJECUTAR en Supabase SQL Editor.
-- ============================================================

drop table if exists _0089_estado;
create temp table _0089_estado (estado text, curso text, detalle text);

do $$
declare
  v_base uuid := (select coalesce(parent_course_id, id) from public.courses where id = ${mat.ref});
  v_r1 jsonb := ${dollar('mt1', mateR[1])};
  v_r2 jsonb := ${dollar('mt2', mateR[2])};
  c record; m record; v_ronda int; v_new jsonb; v_nombre text;
  v_total int; v_viejas int; v_nuevas int;
begin
  if v_base is null then
    insert into _0089_estado values ('CURSO NO ENCONTRADO', '—', 'No existe el curso de Matemáticas en esta base de datos.');
    return;
  end if;

  for c in
    with recursive fam as (
      select id from public.courses where id = v_base
      union
      select ch.id from public.courses ch join fam on ch.parent_course_id = fam.id
    )
    select co.id, co.name, co.draft_modules is not null as has_draft
      from public.courses co join fam on fam.id = co.id
     order by co.parent_course_id nulls first, co.name
  loop
    -- El borrador guarda los módulos con las preguntas VIEJAS: publicarlo
    -- deshace esta migración en ese curso.
    if c.has_draft then
      insert into _0089_estado values ('BORRADOR PENDIENTE', c.name,
        'Tiene un borrador sin publicar en el editor de ruta: descartarlo antes de publicar, o volverán las preguntas anteriores.');
    end if;
    foreach v_ronda in array array[4, 6] loop
      v_new := case when v_ronda = 4 then v_r1 else v_r2 end;
      v_nombre := case when v_ronda = 4 then 'primera ronda' else 'ronda final' end;
      select * into m from public.course_modules where course_id = c.id and "order" = v_ronda;
      if m.id is null then
        insert into _0089_estado values ('SIN MÓDULO ' || v_ronda, c.name, 'La ruta no tiene módulo en esa posición.');
        continue;
      end if;
      if not (m.type = 'challenge' and m.challenge_data->>'bank' = 'matematicas') then
        insert into _0089_estado values ('NO ES RONDA', c.name,
          format('%s (%s): no es una ronda del banco (%s). No se cambió.', m.title, v_nombre, m.type));
        continue;
      end if;
      select count(*),
             count(*) filter (where e->>'id' ~ '^mate?-[0-9]+$'),
             count(*) filter (where e->>'id' ~ '^mt-[0-9]{3}$')
        into v_total, v_viejas, v_nuevas
        from jsonb_array_elements(coalesce(m.challenge_data->'questions', '[]'::jsonb)) as t(e);
      if v_total > 0 and v_nuevas = v_total then
        insert into _0089_estado values ('YA APLICADA', c.name, m.title || ' (' || v_nombre || ')');
      elsif v_viejas = v_total then
        update public.course_modules
           set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_new->'questions'),
               updated_at = now()
         where id = m.id;
        insert into _0089_estado values ('REEMPLAZADA', c.name,
          format('%s (%s): %s preguntas del banco anterior → %s del nuevo.', m.title, v_nombre, v_total, jsonb_array_length(v_new->'questions')));
      else
        insert into _0089_estado values ('NO TOCADO', c.name,
          format('%s (%s): tiene %s preguntas propias del tutor, %s del banco anterior y %s del nuevo. Cámbialas desde el editor de ruta ("Elegir del banco").',
                 m.title, v_nombre, v_total - v_viejas - v_nuevas, v_viejas, v_nuevas));
      end if;
    end loop;
  end loop;
end $$;

select estado, curso, detalle from _0089_estado order by estado, curso;
`
writeMigration('0089_rondas_matematicas_banco_rejilla.sql', sql89)

// ── 0092: bancos «opciones en texto» (dic 2026) ───────────────────────────────
// 1. Matemáticas: mismo banco (mt-NNN) y mismas rondas, pero en 23 preguntas las
//    opciones que eran imagen ahora son texto (y en mt-165 se corrigió un
//    superíndice). Se ACTUALIZAN en su lugar, en cualquier ronda donde estén:
//    se conserva lo que eligió el tutor, cambian solo enunciado y opciones.
// 2. Lectura y Sociales: bancos nuevos con la rejilla CEINFES ("lc-NNN",
//    "sc-NNN") en lugar de los anteriores ("lec-NN", "soc-NN"). Mismas reglas
//    que 0089: solo se reemplazan rondas cuyas preguntas vienen TODAS del banco
//    anterior; las que tienen preguntas propias del tutor se informan.
const MATE_DIC = ['mt-010', 'mt-011', 'mt-016', 'mt-021', 'mt-027', 'mt-038', 'mt-040', 'mt-044', 'mt-047', 'mt-050',
  'mt-053', 'mt-130', 'mt-141', 'mt-142', 'mt-144', 'mt-152', 'mt-157', 'mt-165', 'mt-167', 'mt-168', 'mt-176', 'mt-188', 'mt-193']
const CAMPOS_TEXTO = ['question', 'questionAfter', 'options', 'optionImages', 'image', 'imagePosition']
const mateNuevas = Object.fromEntries(MATE_DIC.map(id => {
  const mq = bankToModuleQuestion(byId[id], bank)
  return [id, Object.fromEntries(CAMPOS_TEXTO.filter(k => mq[k] !== undefined).map(k => [k, mq[k]]))]
}))
const NUEVOS = [
  { area: 'lectura', label: 'Lectura crítica', ref: "'d4aa2014-aa49-46d1-8ac3-7e5842fc8dc1'::uuid", viejo: '^lec-[0-9]+$', nuevo: '^lc-[0-9]{3}$' },
  { area: 'sociales', label: 'Ciencias Sociales', ref: "'9e6ddb8b-bcf1-42c0-926b-cc8037cb70b3'::uuid", viejo: '^soc-[0-9]+$', nuevo: '^sc-[0-9]{3}$' },
]
for (const f of NUEVOS) {
  for (const n of [1, 2]) {
    const c = checkRound(f.area, ronda(f.area, n).questions)
    if (!c.ok) throw new Error(`0092: la ronda ${n} de ${f.label} no cumple la guía: ${c.problems.join(' ')}`)
  }
}
const bloqueArea = (f, tabla = '_0092_estado') => `
-- ── ${f.label}: rondas con el banco nuevo ──
do $$
declare
  v_base uuid := ${f.base || `(select coalesce(parent_course_id, id) from public.courses where id = ${f.ref})`};
  v_r1 jsonb := ${dollar(f.area.slice(0, 3) + 'n1', ronda(f.area, 1))};
  v_r2 jsonb := ${dollar(f.area.slice(0, 3) + 'n2', ronda(f.area, 2))};
  c record; m record; v_ronda int; v_new jsonb; v_nombre text;
  v_total int; v_viejas int; v_nuevas int;
begin
  if v_base is null then
    insert into ${tabla} values ('${f.label}', 'CURSO NO ENCONTRADO', '—', 'No existe el curso en esta base de datos.');
    return;
  end if;
  for c in
    with recursive fam as (
      select id from public.courses where id = v_base
      union
      select ch.id from public.courses ch join fam on ch.parent_course_id = fam.id
    )
    select co.id, co.name, co.draft_modules is not null as has_draft
      from public.courses co join fam on fam.id = co.id
     order by co.parent_course_id nulls first, co.name
  loop
    if c.has_draft then
      insert into ${tabla} values ('${f.label}', 'BORRADOR PENDIENTE', c.name,
        'Tiene un borrador sin publicar en el editor de ruta: descartarlo antes de publicar, o volverán las preguntas anteriores.');
    end if;
    foreach v_ronda in array array[4, 6] loop
      v_new := case when v_ronda = 4 then v_r1 else v_r2 end;
      v_nombre := case when v_ronda = 4 then 'primera ronda' else 'ronda final' end;
      select * into m from public.course_modules where course_id = c.id and "order" = v_ronda;
      if m.id is null then
        insert into ${tabla} values ('${f.label}', 'SIN MÓDULO ' || v_ronda, c.name, 'La ruta no tiene módulo en esa posición.');
        continue;
      end if;
      if not (m.type = 'challenge' and m.challenge_data->>'bank' = '${f.area}') then
        insert into ${tabla} values ('${f.label}', 'NO ES RONDA', c.name,
          format('%s (%s): no es una ronda del banco (%s). No se cambió.', m.title, v_nombre, m.type));
        continue;
      end if;
      select count(*),
             count(*) filter (where e->>'id' ~ '${f.viejo}'),
             count(*) filter (where e->>'id' ~ '${f.nuevo}')
        into v_total, v_viejas, v_nuevas
        from jsonb_array_elements(coalesce(m.challenge_data->'questions', '[]'::jsonb)) as t(e);
      if v_total > 0 and v_nuevas = v_total then
        insert into ${tabla} values ('${f.label}', 'YA APLICADA', c.name, m.title || ' (' || v_nombre || ')');
      elsif v_viejas = v_total then
        update public.course_modules
           set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_new->'questions'),
               updated_at = now()
         where id = m.id;
        insert into ${tabla} values ('${f.label}', 'REEMPLAZADA', c.name,
          format('%s (%s): %s preguntas del banco anterior → %s del nuevo.', m.title, v_nombre, v_total, jsonb_array_length(v_new->'questions')));
      else
        insert into ${tabla} values ('${f.label}', 'NO TOCADO', c.name,
          format('%s (%s): tiene %s preguntas propias del tutor, %s del banco anterior y %s del nuevo. Cámbialas desde el editor de ruta ("Elegir del banco").',
                 m.title, v_nombre, v_total - v_viejas - v_nuevas, v_viejas, v_nuevas));
      end if;
    end loop;
  end loop;
end $$;
`
const sql91 = `-- ============================================================
-- 0092_bancos_opciones_en_texto.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- Bancos de preguntas «dificultad media o alta — opciones en texto» (dic 2026):
--
-- 1. MATEMÁTICAS: mismo banco y mismas rondas. En ${MATE_DIC.length} preguntas las opciones
--    que eran imagen ahora son texto o fórmula (y en mt-165 se corrigió un
--    superíndice): ${MATE_DIC.join(', ')}.
--    Se actualizan EN SU LUGAR en toda ronda de Matemáticas donde estén
--    (predeterminada o elegida por el tutor): cambian solo ${CAMPOS_TEXTO.join(', ')};
--    pista, tiempo, dificultad y lo demás se conservan.
--
-- 2. LECTURA CRÍTICA y SOCIALES Y CIUDADANAS: bancos nuevos con la rejilla CEINFES
--    (${bank.questions.filter(q => q.area === 'lectura').length} preguntas "lc-NNN" y ${bank.questions.filter(q => q.area === 'sociales').length} "sc-NNN") reemplazan a TODO el banco
--    anterior ("lec-NN", "soc-NN"). Módulos 4 (primera ronda, dificultad media)
--    y 6 (ronda final, difícil), en la familia COMPLETA de cada curso:
--      Lectura   primera: ${bank.defaults.lectura.r1.join(', ')}
--                final:   ${bank.defaults.lectura.r2.join(', ')}
--      Sociales  primera: ${bank.defaults.sociales.r1.join(', ')}
--                final:   ${bank.defaults.sociales.r2.join(', ')}
--    Todas cumplen la distribución por competencias de la Guía Saber 11 (3/4/3).
--    - Ronda con preguntas TODAS del banco anterior → REEMPLAZADA (solo cambia
--      challenge_data.questions: título, orden, XP y progreso se conservan).
--    - Ronda con preguntas propias del tutor → NO TOCADO (se informa).
--    - Ronda que ya tiene el banco nuevo → YA APLICADA.
--
-- No cambia funciones. Requiere 0080 y 0084. Idempotente.
-- EJECUTAR en Supabase SQL Editor.
-- ============================================================

drop table if exists _0092_estado;
create temp table _0092_estado (area text, estado text, curso text, detalle text);

-- ── Matemáticas: preguntas actualizadas en su lugar ──
do $$
declare
  v_new jsonb := ${dollar('mtdic', mateNuevas)};
  v_campos text[] := array[${CAMPOS_TEXTO.map(k => `'${k}'`).join(', ')}];
  m record; v_q jsonb; v_n int;
begin
  for m in
    select cm.id, cm.title, co.name, cm.challenge_data
      from public.course_modules cm join public.courses co on co.id = cm.course_id
     where cm.challenge_data->>'bank' = 'matematicas'
       and exists (select 1 from jsonb_array_elements(coalesce(cm.challenge_data->'questions', '[]'::jsonb)) e
                    where v_new ? (e->>'id'))
     order by co.name, cm."order"
  loop
    select jsonb_agg(case when v_new ? (e->>'id') then (e - v_campos) || (v_new->(e->>'id')) else e end order by ord),
           count(*) filter (where v_new ? (e->>'id'))
      into v_q, v_n
      from jsonb_array_elements(m.challenge_data->'questions') with ordinality as t(e, ord);
    if v_q = m.challenge_data->'questions' then
      insert into _0092_estado values ('Matemáticas', 'YA APLICADA', m.name, m.title);
    else
      update public.course_modules
         set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_q), updated_at = now()
       where id = m.id;
      insert into _0092_estado values ('Matemáticas', 'ACTUALIZADA', m.name,
        format('%s: %s pregunta(s) con las opciones en texto.', m.title, v_n));
    end if;
  end loop;
end $$;
${NUEVOS.map(bloqueArea).join('')}
select area, estado, curso, detalle from _0092_estado order by area, estado, curso;
`
writeMigration('0092_bancos_opciones_en_texto.sql', sql91)

// ── 0093: Ciencias Naturales con rejilla (dic 2026) ───────────────────────────
// Biología (115, con las 25 de Ciencia, tecnología y sociedad), Física (62) y
// Química (79): bancos «media o alta» con la rejilla CEINFES ("bi-", "fi-",
// "qu-NNN") en lugar de los anteriores ("bio-", "fis-", "qui-NN"). Mismas reglas
// que 0092. Además, mt-176: el «°» de sus opciones se dibujaba como superíndice
// doble; se actualiza en su lugar como en 0092.
const MATE_093 = ['mt-176']
const mateNuevas93 = Object.fromEntries(MATE_093.map(id => {
  const mq = bankToModuleQuestion(byId[id], bank)
  return [id, Object.fromEntries(CAMPOS_TEXTO.filter(k => mq[k] !== undefined).map(k => [k, mq[k]]))]
}))
const famBase = (f) => FAMILIAS.find(x => x.area === f).ref
  ? `(select coalesce(parent_course_id, id) from public.courses where id = ${FAMILIAS.find(x => x.area === f).ref})`
  : `(select id from public.courses where parent_course_id is null and name like '%${FAMILIAS.find(x => x.area === f).nombre}' order by created_at limit 1)`
const CIENCIAS = [
  { area: 'biologia', label: 'Biología', base: famBase('biologia'), viejo: '^bio-[0-9]+$', nuevo: '^bi-[0-9]{3}$' },
  { area: 'fisica', label: 'Física', base: famBase('fisica'), viejo: '^fis-[0-9]+$', nuevo: '^fi-[0-9]{3}$' },
  { area: 'quimica', label: 'Química', base: famBase('quimica'), viejo: '^qui-[0-9]+$', nuevo: '^qu-[0-9]{3}$' },
]
for (const f of CIENCIAS) {
  for (const n of [1, 2]) {
    const c = checkRound(f.area, ronda(f.area, n).questions)
    if (!c.ok) throw new Error(`0093: la ronda ${n} de ${f.label} no cumple la guía: ${c.problems.join(' ')}`)
  }
}
const nArea = (a) => bank.questions.filter(q => q.area === a).length
const sql93 = `-- ============================================================
-- 0093_bancos_ciencias_rejilla.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- CIENCIAS NATURALES: bancos «dificultad media o alta» con la rejilla CEINFES
-- (dic 2026) reemplazan a TODO el banco anterior ("bio-", "fis-", "qui-NN"):
--   Biología ${nArea('biologia')} "bi-NNN" (incluye las 25 de Ciencia, tecnología y sociedad),
--   Física ${nArea('fisica')} "fi-NNN" y Química ${nArea('quimica')} "qu-NNN".
-- Módulos 4 (primera ronda, dificultad media) y 6 (ronda final, difícil), en
-- la familia COMPLETA de cada curso, con el reparto de la Guía Saber 11 (3/3/4):
${CIENCIAS.map(f => `--   ${f.label.padEnd(9)} primera: ${bank.defaults[f.area].r1.join(', ')}
--             final:   ${bank.defaults[f.area].r2.join(', ')}`).join('\n')}
--   - Ronda con preguntas TODAS del banco anterior → REEMPLAZADA.
--   - Ronda con preguntas propias del tutor → NO TOCADO (se informa).
--   - Ronda que ya tiene el banco nuevo → YA APLICADA.
--
-- Matemáticas: ${MATE_093.join(', ')} se actualiza en su lugar (el «°» de sus opciones
-- se dibujaba como superíndice doble). Mismo mecanismo que 0092.
--
-- No cambia funciones. Requiere 0080 y 0084. Idempotente.
-- EJECUTAR en Supabase SQL Editor.
-- ============================================================

drop table if exists _0093_estado;
create temp table _0093_estado (area text, estado text, curso text, detalle text);

-- ── Matemáticas: preguntas actualizadas en su lugar ──
do $$
declare
  v_new jsonb := ${dollar('mt93', mateNuevas93)};
  v_campos text[] := array[${CAMPOS_TEXTO.map(k => `'${k}'`).join(', ')}];
  m record; v_q jsonb; v_n int;
begin
  for m in
    select cm.id, cm.title, co.name, cm.challenge_data
      from public.course_modules cm join public.courses co on co.id = cm.course_id
     where cm.challenge_data->>'bank' = 'matematicas'
       and exists (select 1 from jsonb_array_elements(coalesce(cm.challenge_data->'questions', '[]'::jsonb)) e
                    where v_new ? (e->>'id'))
     order by co.name, cm."order"
  loop
    select jsonb_agg(case when v_new ? (e->>'id') then (e - v_campos) || (v_new->(e->>'id')) else e end order by ord),
           count(*) filter (where v_new ? (e->>'id'))
      into v_q, v_n
      from jsonb_array_elements(m.challenge_data->'questions') with ordinality as t(e, ord);
    if v_q = m.challenge_data->'questions' then
      insert into _0093_estado values ('Matemáticas', 'YA APLICADA', m.name, m.title);
    else
      update public.course_modules
         set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_q), updated_at = now()
       where id = m.id;
      insert into _0093_estado values ('Matemáticas', 'ACTUALIZADA', m.name,
        format('%s: %s pregunta(s) actualizada(s).', m.title, v_n));
    end if;
  end loop;
end $$;
${CIENCIAS.map(f => bloqueArea(f, '_0093_estado')).join('')}
select area, estado, curso, detalle from _0093_estado order by area, estado, curso;
`
writeMigration('0093_bancos_ciencias_rejilla.sql', sql93)
