// Prueba 0090 sobre PGlite: componente/id copiados al responder (y rellenados
// en respuestas viejas), acudientes con RLS, ranking semanal por colegio sumando
// TODAS las materias y el informe general del colegio — con sus permisos.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIG = path.resolve(HERE, '..', '..', 'supabase', 'migrations', '0090_informes_clase_en_vivo.sql');
let fallos = 0;
const ok = (m) => console.log(`  OK    ${m}`);
const bad = (m) => { fallos++; console.log(`  FALLO ${m}`); };
const esperar = (n, real, esp) => {
  const [a, b] = [JSON.stringify(real), JSON.stringify(esp)];
  a === b ? ok(`${n} = ${a}`) : bad(`${n}: esperado ${b}, obtenido ${a}`);
};
const U = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const [COL_A, COL_B] = [U(901), U(902)];
const [ADMIN, PROFE, PROFE_B, ANA, BETO, CAMI, DANI] = [U(1), U(2), U(3), U(10), U(11), U(12), U(13)];
const [MAT, LEC] = [U(50), U(51)];                 // cursos
const [RM, RL] = [U(60), U(61)];                   // módulos (rondas)
const [S1, S2, S3, SVIEJA] = [U(70), U(71), U(72), U(73)];

const db = await PGlite.create();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table public.institutions (id uuid primary key, name text);
  create table public.profiles (id uuid primary key, name text, role text, institution_id uuid);
  create table public.instructor_institutions (id uuid primary key default gen_random_uuid(), instructor_id uuid, institution_id uuid);
  create function public.is_admin() returns boolean language sql stable as $$ select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;
  create function public.is_instructor() returns boolean language sql stable as $$ select exists(select 1 from public.profiles where id = auth.uid() and role = 'instructor') $$;
  create function public.my_institution() returns uuid language sql stable as $$ select institution_id from public.profiles where id = auth.uid() $$;
  create table public.courses (id uuid primary key, name text);
  create table public.course_modules (id uuid primary key, challenge_data jsonb);
  create table public.live_sessions (id uuid primary key, course_id uuid, module_id uuid, title text, status text default 'active', phase text,
    current_index int, question_started_at timestamptz, time_limit_s int, questions jsonb, ended_at timestamptz);
  create table public.live_session_keys (session_id uuid primary key, answer_key jsonb);
  create table public.live_participants (id uuid primary key default gen_random_uuid(), session_id uuid, user_id uuid, nombre text,
    claim_token uuid, score int default 0, streak int default 0, last_seen timestamptz);
  create table public.live_answers (id uuid primary key default gen_random_uuid(), session_id uuid, participant_id uuid,
    question_index int not null, answer_index int, is_correct boolean, response_ms int, points int not null default 0,
    created_at timestamptz default now(), module_id uuid, evidencia text, bank text);
  insert into public.institutions values ('${COL_A}', 'Colegio A'), ('${COL_B}', 'Colegio B');
  insert into public.profiles values
    ('${ADMIN}', 'Admin', 'admin', null), ('${PROFE}', 'Profe A', 'instructor', '${COL_A}'),
    ('${PROFE_B}', 'Profe B', 'instructor', '${COL_B}'),
    ('${ANA}', 'Ana', 'student', '${COL_A}'), ('${BETO}', 'Beto', 'student', '${COL_A}'),
    ('${CAMI}', 'Cami', 'student', '${COL_A}'), ('${DANI}', 'Dani', 'student', '${COL_B}');
  insert into public.courses values ('${MAT}', 'Matemáticas'), ('${LEC}', 'Lenguaje');
  insert into public.course_modules values
    ('${RM}', '{"bank":"matematicas","questions":[{"id":"mt-001","evidencia":"1.1","componente":"Geometría"},{"id":"mt-002","evidencia":"2.3","componente":"Estadística"}]}'),
    ('${RL}', '{"bank":"lectura","questions":[{"id":"lec-01","evidencia":"1.1"}]}');
  -- Respuesta anterior a 0090 (sin componente): se rellena desde el módulo.
  insert into public.live_sessions (id, course_id, module_id, status, ended_at) values ('${SVIEJA}', '${MAT}', '${RM}', 'ended', now() - interval '30 days');
  insert into public.live_participants (id, session_id, user_id, nombre, score) values ('${U(80)}', '${SVIEJA}', '${ANA}', 'Ana', 500);
  insert into public.live_answers (session_id, participant_id, question_index, is_correct, module_id, evidencia, bank)
    values ('${SVIEJA}', '${U(80)}', 1, true, '${RM}', '2.3', 'matematicas');`);

const como = (uid) => db.exec(`select set_config('test.uid', '${uid || ''}', false)`);
const q = async (sql, p) => (await db.query(sql, p)).rows;

try { await db.exec(fs.readFileSync(MIG, 'utf8')); ok('0090 aplica'); } catch (e) { bad('0090 falló: ' + e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(MIG, 'utf8')); ok('0090 es idempotente'); } catch (e) { bad('segunda corrida: ' + e.message); }

console.log('\n=== Componente al responder ===');
const vieja = (await q(`select question_id, componente from public.live_answers where session_id = $1`, [SVIEJA]))[0];
esperar('respuesta vieja rellenada', vieja, { question_id: 'mt-002', componente: 'Estadística' });

// Clase de Matemáticas (S1) y de Lenguaje (S2) esta semana; S3 la semana pasada.
await db.exec(`
  insert into public.live_sessions (id, course_id, module_id, title, status, phase, current_index, question_started_at, time_limit_s, questions)
    values ('${S1}', '${MAT}', '${RM}', 'Mate', 'active', 'question', 0, now(), 60, '[{"time_limit_s":60},{"time_limit_s":60}]'),
           ('${S2}', '${LEC}', '${RL}', 'Lec', 'active', 'question', 0, now(), 60, '[{"time_limit_s":60}]');
  insert into public.live_session_keys values ('${S1}', '[{"correct":1},{"correct":0}]'), ('${S2}', '[{"correct":2}]');
  insert into public.live_participants (id, session_id, user_id, nombre) values
    ('${U(81)}', '${S1}', '${ANA}', 'Ana'), ('${U(82)}', '${S1}', '${BETO}', 'Beto'), ('${U(83)}', '${S1}', '${DANI}', 'Dani'),
    ('${U(84)}', '${S2}', '${ANA}', 'Ana'), ('${U(85)}', '${S2}', '${CAMI}', 'Cami');`);
const resp = (s, p, i, a) => q(`select public.submit_live_answer('${s}', '${p}', ${i}, ${a}, null) r`);
await resp(S1, U(81), 0, 1); await resp(S1, U(82), 0, 0); await resp(S1, U(83), 0, 1);
await db.exec(`update public.live_sessions set current_index = 1, question_started_at = now() where id = '${S1}'`);
await resp(S1, U(81), 1, 0); await resp(S1, U(82), 1, 0);
await resp(S2, U(84), 0, 2); await resp(S2, U(85), 0, 2);
const a1 = await q(`select question_id, componente, evidencia from public.live_answers where session_id = $1 and participant_id = $2 order by question_index`, [S1, U(81)]);
esperar('se copian id y componente al responder', a1, [
  { question_id: 'mt-001', componente: 'Geometría', evidencia: '1.1' }, { question_id: 'mt-002', componente: 'Estadística', evidencia: '2.3' }]);
await db.exec(`update public.live_sessions set status = 'ended', ended_at = now() where id in ('${S1}', '${S2}')`);
// Semana pasada: Cami ganó con mucho.
await db.exec(`
  insert into public.live_sessions (id, course_id, module_id, status, ended_at) values ('${S3}', '${MAT}', '${RM}', 'ended', now() - interval '7 days');
  insert into public.live_participants (session_id, user_id, nombre, score) values ('${S3}', '${CAMI}', 'Cami', 9000), ('${S3}', '${BETO}', 'Beto', 100);`);

console.log('\n=== Ranking semanal ===');
await como(ANA);
const rk = await q(`select name, points, classes, subjects, rank from public.school_weekly_ranking($1)`, [COL_A]);
esperar('suma TODAS las materias (Ana: mate + lectura)', rk.map(r => [r.name, Number(r.subjects)]).find(r => r[0] === 'Ana'), ['Ana', 2]);
esperar('solo estudiantes del colegio (Dani es del B)', rk.some(r => r.name === 'Dani'), false);
esperar('ordenado por puntos', rk.map(r => Number(r.points)).join() === [...rk].map(r => Number(r.points)).sort((a, b) => b - a).join(), true);
esperar('Ana primera (2 aciertos + 1)', rk[0].name, 'Ana');
const prev = await q(`select name, points from public.school_weekly_ranking($1, (now() at time zone 'America/Bogota')::date - 7)`, [COL_A]);
esperar('semana pasada: Cami primera (mención de honor)', prev[0]?.name, 'Cami');
await como(DANI);
try { await q(`select * from public.school_weekly_ranking($1)`, [COL_A]); bad('otro colegio: debía fallar'); }
catch (e) { e.message.includes('No autorizado') ? ok('estudiante de otro colegio: rechazado') : bad('error inesperado ' + e.message); }
await como(PROFE_B);
await db.exec(`insert into public.instructor_institutions (instructor_id, institution_id) values ('${PROFE_B}', '${COL_A}')`);
esperar('docente asignado al colegio sí lo ve', (await q(`select count(*)::int n from public.school_weekly_ranking($1)`, [COL_A]))[0].n > 0, true);

console.log('\n=== Informe del colegio ===');
await como(PROFE);
const rep = (await q(`select public.school_live_report($1, (now() at time zone 'America/Bogota')::date - 3, (now() at time zone 'America/Bogota')::date) r`, [COL_A]))[0].r;
esperar('clases de la semana del colegio', rep.sessions.length, 2);
const mat11 = rep.items.find(i => i.bank === 'matematicas' && i.evidencia === '1.1');
esperar('mate 1.1: 2 respuestas del colegio A (Dani no)', [mat11.total, mat11.correct, mat11.componente], [2, 1, 'Geometría']);
esperar('estudiantes del colegio', rep.students.map(s => s.name).sort(), ['Ana', 'Beto', 'Cami']);
const ana = rep.students.find(s => s.name === 'Ana');
esperar('Ana: 3 respuestas, 3 aciertos, 2 clases', [ana.total, ana.correct, ana.classes], [3, 3, 2]);
await como(null);
try { await q(`select public.school_live_report($1, current_date, current_date)`, [COL_A]); bad('anónimo: debía fallar'); }
catch (e) { e.message.includes('No autorizado') ? ok('sin sesión: rechazado') : bad('error inesperado ' + e.message); }

console.log('\n=== Acudientes (RLS) ===');
await db.exec(`grant select, insert, update, delete on public.student_guardians to authenticated; grant select on public.profiles to authenticated;
  grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
const conRol = async (uid, sql) => {
  await db.exec(`select set_config('test.uid', '${uid}', false); set role authenticated;`);
  try { return await q(sql); } finally { await db.exec('reset role'); }
};
await conRol(PROFE, `insert into public.student_guardians (student_id, email) values ('${ANA}', 'mama.ana@ceinfes.com')`);
esperar('el docente del colegio guarda el correo', (await q(`select email from public.student_guardians where student_id = $1`, [ANA]))[0]?.email, 'mama.ana@ceinfes.com');
try { await conRol(PROFE, `insert into public.student_guardians (student_id, email) values ('${DANI}', 'x@ceinfes.com')`); bad('otro colegio: debía fallar'); }
catch { ok('docente no guarda acudientes de otro colegio'); }
try { await conRol(ANA, `update public.student_guardians set email = 'yo@ceinfes.com' where student_id = '${ANA}' returning email`).then(r => { if (r.length) throw new Error('cambió'); }); ok('el estudiante no cambia el correo de su acudiente'); }
catch { bad('el estudiante pudo cambiar el correo de su acudiente'); }
esperar('el estudiante ve el suyo', (await conRol(ANA, `select email from public.student_guardians`)).length, 1);
esperar('otro estudiante no lo ve', (await conRol(BETO, `select email from public.student_guardians`)).length, 0);
try { await conRol(PROFE, `insert into public.student_guardians (student_id, email) values ('${BETO}', 'no-es-correo')`); bad('correo inválido: debía fallar'); }
catch { ok('correo inválido rechazado'); }

console.log(`\n=== RESULTADO: ${fallos === 0 ? 'TODO OK' : fallos + ' FALLO(S)'} ===`);
process.exit(fallos === 0 ? 0 : 1);
