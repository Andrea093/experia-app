// Prueba 0091 sobre PGlite: el estudiante entra a SU clase con el código
// aunque haya varias clases activas del mismo curso; se rechaza sin sesión,
// con código ajeno al curso, sin acceso o con la clase terminada; volver a
// entrar devuelve la misma fila; las entradas viejas quedan sin permiso.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIG = path.resolve(HERE, '..', '..', 'supabase', 'migrations', '0091_live_unirse_con_codigo.sql');
let fallos = 0;
const ok = (m) => console.log(`  OK    ${m}`);
const bad = (m) => { fallos++; console.log(`  FALLO ${m}`); };
const esperar = (n, real, esp) => {
  const [a, b] = [JSON.stringify(real), JSON.stringify(esp)];
  a === b ? ok(`${n} = ${a}`) : bad(`${n}: esperado ${b}, obtenido ${a}`);
};

const BASE = '10000000-0000-0000-0000-000000000000';   // curso base
const FORK = '20000000-0000-0000-0000-000000000000';   // copia del colegio
const OTRO = '30000000-0000-0000-0000-000000000000';   // otro curso
const S_A = 'aaaaaaaa-0000-0000-0000-000000000000';    // salón A (más antigua)
const S_B = 'bbbbbbbb-0000-0000-0000-000000000000';    // salón B (más reciente, mismo curso)
const S_X = 'cccccccc-0000-0000-0000-000000000000';    // otro curso
const S_FIN = 'dddddddd-0000-0000-0000-000000000000';  // terminada
const ANA = '11111111-1111-1111-1111-111111111111';    // estudiante con acceso al curso base
const SIN = '22222222-2222-2222-2222-222222222222';    // estudiante sin acceso

const db = await PGlite.create();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table public._yo (uid uuid);
  insert into public._yo values (null);
  create function auth.uid() returns uuid language sql as 'select uid from public._yo';
  create function public.is_admin() returns boolean language sql as 'select false';
  create function public.is_instructor() returns boolean language sql as 'select false';
  create table public.courses (id uuid primary key, parent_course_id uuid);
  create table public.user_courses (user_id uuid, course_id uuid, is_active boolean);
  create table public.profiles (id uuid primary key, name text, email text);
  create table public.live_sessions (id uuid primary key, course_id uuid, code text, status text, created_at timestamptz);
  create table public.live_participants (id uuid primary key default gen_random_uuid(), session_id uuid, user_id uuid,
    nombre text, correo text, claim_token uuid);
  -- Las entradas viejas (solo la firma importa aquí)
  create function public.join_live_session_for_course(p_course_id uuid) returns int language sql as 'select 1';
  create function public.join_live_session(a text, b text, c text, d text, e text) returns int language sql as 'select 1';
  grant execute on function public.join_live_session_for_course(uuid) to authenticated;
  grant execute on function public.join_live_session(text,text,text,text,text) to anon, authenticated;

  insert into public.courses values ('${BASE}', null), ('${FORK}', '${BASE}'), ('${OTRO}', null);
  insert into public.user_courses values ('${ANA}', '${BASE}', true), ('${SIN}', '${OTRO}', true);
  insert into public.profiles values ('${ANA}', 'Ana Ruiz', 'ana@colegio.co'), ('${SIN}', 'Sin Acceso', 'sin@colegio.co');
  insert into public.live_sessions values
    ('${S_A}', '${FORK}', '111111', 'active', now() - interval '10 min'),
    ('${S_B}', '${FORK}', '222222', 'active', now()),
    ('${S_X}', '${OTRO}', '333333', 'active', now()),
    ('${S_FIN}', '${FORK}', '444444', 'ended', now());`);

try { await db.exec(fs.readFileSync(MIG, 'utf8')); ok('0091 aplica'); } catch (e) { bad('0091 falló: ' + e.message); process.exit(1); }
try { await db.exec(fs.readFileSync(MIG, 'utf8')); ok('0091 es idempotente'); } catch (e) { bad('segunda corrida: ' + e.message); }

const como = (uid) => db.exec(`update public._yo set uid = ${uid ? `'${uid}'` : 'null'}`);
const unirse = async (code, course) =>
  (await db.query(`select (public.join_live_session_by_code('${code}', '${course}')).*`)).rows[0];
const falla = async (n, fn, msg) => {
  try { await fn(); bad(`${n}: debía fallar`); }
  catch (e) { e.message.includes(msg) ? ok(`${n}: rechazado`) : bad(`${n}: error inesperado: ${e.message}`); }
};

await como(null);
await falla('sin sesión iniciada', () => unirse('111111', FORK), 'Inicia sesión');

const candado = async (course) =>
  (await db.query(`select public.has_joined_live_course('${course}') as v`)).rows[0].v;

await como(ANA);
esperar('candado: antes de entrar, curso base cerrado', await candado(BASE), false);
esperar('candado: antes de entrar, copia del colegio cerrada', await candado(FORK), false);
// El caso del problema: dos clases activas del mismo curso. Ana va al salón A
// (la más antigua); antes la habría mandado al B.
const p = await unirse('111111', FORK);
esperar('Ana entra al salón A aunque B sea más reciente', p.session_id, S_A);
esperar('participante con su cuenta', [p.user_id, p.nombre, p.correo], [ANA, 'Ana Ruiz', 'ana@colegio.co']);
esperar('trae claim_token para responder', !!p.claim_token, true);
const p2 = await unirse(' 111111 ', FORK);
esperar('volver a entrar (recarga) devuelve la misma fila', p2.id, p.id);
esperar('una sola fila de Ana en el salón A',
  (await db.query(`select count(*)::int n from public.live_participants where session_id = '${S_A}' and user_id = '${ANA}'`)).rows[0].n, 1);

esperar('candado: al entrar se abre la copia del colegio', await candado(FORK), true);
esperar('candado: y también su curso base (misma familia)', await candado(BASE), true);
esperar('candado: otro curso sigue cerrado', await candado(OTRO), false);
// Para siempre: aunque la clase termine.
await db.exec(`update public.live_sessions set status = 'ended' where id = '${S_A}'`);
esperar('candado: sigue abierto con la clase terminada', await candado(FORK), true);
await db.exec(`update public.live_sessions set status = 'active' where id = '${S_A}'`);

await falla('código de otro curso', () => unirse('333333', FORK), 'otro curso');
await falla('clase terminada', () => unirse('444444', FORK), 'ninguna clase activa');
await falla('código inexistente', () => unirse('999999', FORK), 'ninguna clase activa');

await como(SIN);
await falla('sin acceso al curso', () => unirse('222222', FORK), 'No tienes acceso');
esperar('candado: es por estudiante (otro estudiante sigue cerrado)', await candado(FORK), false);

const priv = (await db.query(`select
  has_function_privilege('authenticated', 'public.join_live_session_by_code(text, uuid)', 'execute') a,
  has_function_privilege('anon', 'public.join_live_session_by_code(text, uuid)', 'execute') b,
  has_function_privilege('authenticated', 'public.join_live_session_for_course(uuid)', 'execute') c,
  has_function_privilege('anon', 'public.join_live_session(text,text,text,text,text)', 'execute') d,
  has_function_privilege('authenticated', 'public.join_live_session(text,text,text,text,text)', 'execute') e`)).rows[0];
esperar('permisos: por código (autenticado / anónimo)', [priv.a, priv.b], [true, false]);
esperar('permisos: entradas viejas', [priv.c, priv.d, priv.e], [false, false, false]);
const privC = (await db.query(`select
  has_function_privilege('authenticated', 'public.has_joined_live_course(uuid)', 'execute') a,
  has_function_privilege('anon', 'public.has_joined_live_course(uuid)', 'execute') b`)).rows[0];
esperar('permisos: candado (autenticado / anónimo)', [privC.a, privC.b], [true, false]);

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
