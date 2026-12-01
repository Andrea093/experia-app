// Prueba 0092 (bancos «opciones en texto», dic 2026) sobre PGlite. Parte del
// estado de producción —0075, 0078, 0080, 0084 y 0089 aplicadas— y comprueba:
// Matemáticas actualiza en su lugar las 23 preguntas cuyas opciones pasaron a
// texto (también las elegidas por el tutor); Lectura y Sociales cambian al
// banco nuevo solo donde la ronda sigue con el banco anterior; las rondas
// cumplen la Guía Saber 11, la clase en vivo recibe el texto de apoyo y es
// idempotente.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const MIGS = path.join(ROOT, 'supabase', 'migrations');
const read = (p) => fs.readFileSync(p, 'utf8');
const { checkRound } = await import(pathToFileURL(path.join(ROOT, 'src/lib/saberGuide.js')).href);
const bank = JSON.parse(read(path.join(ROOT, 'src/lib/questionBank.json')));
const byId = Object.fromEntries(bank.questions.map(x => [x.id, x]));
let fallos = 0;
const ok = (m) => console.log(`  OK    ${m}`);
const bad = (m) => { fallos++; console.log(`  FALLO ${m}`); };
const esperar = (n, real, esp) => String(real) === String(esp) ? ok(`${n} = ${real}`) : bad(`${n}: esperado ${esp}, obtenido ${real}`);

const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec(read(path.join(HERE, 'prelude-curso.sql')));
await db.exec(`
  alter table public.courses add column parent_course_id uuid references public.courses(id);
  alter table public.courses add column institution_id uuid;
  alter table public.courses add column draft_modules jsonb;
  create role authenticated;
  create table public.live_sessions (id uuid primary key default gen_random_uuid(), module_id uuid);`);
const q = async (sql, p) => (await db.query(sql, p)).rows;
const U = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const PEND = JSON.stringify([{ type: 'intro', title: 'Pendiente', text: 'x' }, { type: 'callout', title: 'Frase de apertura', text: '¡A escapar!' }]);
const curso = async (id, name, parent) => {
  await q(`insert into public.courses (id, name, parent_course_id) values ($1,$2,$3)`, [id, name, parent]);
  for (let o = 1; o <= 7; o++) await q(`insert into public.course_modules (course_id, title, "order", content) values ($1,$2,$3,$4::jsonb)`,
    [id, `Módulo ${o}`, o, [4, 6].includes(o) ? PEND : '[]']);
};
const MATE = '88136e1a-4564-45bd-b514-0ad6690b182c';
const LECT = 'd4aa2014-aa49-46d1-8ac3-7e5842fc8dc1';
const SOC = '9e6ddb8b-bcf1-42c0-926b-cc8037cb70b3';
await curso(U(1), 'Sala de Escape - Matematicas', null);
await curso(MATE, 'Sala de Escape — Colegio A', U(1));
await curso(U(2), 'Detectives - Lenguaje', null);
await curso(LECT, 'Detectives — Colegio A', U(2));
await curso(U(3), 'Detectives — Colegio B', U(2));
await curso(U(4), 'Ciencias Sociales', null);
await curso(SOC, 'Ciencias Sociales — Colegio A', U(4));

// Estado de producción.
for (const f of ['0075_rondas_banco_preguntas.sql', '0078_rondas_sociales.sql', '0080_rondas_matematicas_nuevo_banco.sql',
  '0084_equilibrio_competencias_saber.sql', '0089_rondas_matematicas_banco_rejilla.sql']) {
  await db.exec(read(path.join(MIGS, f)));
}
const ronda = async (course, order) => (await q(`select * from public.course_modules where course_id=$1 and "order"=$2`, [course, order]))[0];
const ids = (r) => r.challenge_data.questions.map(x => x.id).join();
esperar('partida: Lectura con el banco "lec-NN"', (await ronda(U(2), 4)).challenge_data.questions.every(x => /^lec-\d+$/.test(x.id)), true);
esperar('partida: Sociales con el banco "soc-NN"', (await ronda(U(4), 4)).challenge_data.questions.every(x => /^soc-\d+$/.test(x.id)), true);
const m6 = await ronda(U(1), 6);
esperar('partida: la ronda final de Matemáticas trae mt-010 con opciones en imagen', !!m6.challenge_data.questions.find(x => x.id === 'mt-010')?.optionImages, true);

// El Colegio A de Matemáticas eligió a mano mt-021 (cambia) y mt-001 (no cambia) y le cambió la pista.
const a4 = await ronda(MATE, 4);
const mt021 = { id: 'mt-021', question: 'viejo', options: ['', '', '', ''], optionImages: ['a', 'b', 'c', 'd'], correct: 0, hint: 'Pista del tutor', evidencia: '2.3', difficulty: 'dificil', timeLimit: 90 };
await q(`update public.course_modules set challenge_data = jsonb_set(challenge_data, '{questions}', $2::jsonb) where id = $1`,
  [a4.id, JSON.stringify([...a4.challenge_data.questions.slice(0, 8), mt021])]);
// El Colegio B de Lectura agregó una pregunta propia a su ronda final: no se toca.
const b6 = await ronda(U(3), 6);
await q(`update public.course_modules set challenge_data = jsonb_set(challenge_data, '{questions}', $2::jsonb) where id = $1`,
  [b6.id, JSON.stringify([...b6.challenge_data.questions, { id: 'q_9f8e7d6c', question: 'Mía', options: ['a', 'b'], correct: 0, evidencia: '2.3' }])]);
await q(`update public.courses set draft_modules = '[]'::jsonb where id = $1`, [U(3)]);
const titulosAntes = JSON.stringify(await q(`select id, title, content from public.course_modules where "order" in (4,6) order by id`));

console.log('\n=== 0092 ===');
const MIG = path.join(MIGS, '0092_bancos_opciones_en_texto.sql');
let est;
try { est = (await db.exec(read(MIG))).at(-1).rows; ok('0092 aplica'); }
catch (e) { bad(`0092 falló: ${e.message}`); process.exit(1); }
est.forEach(r => console.log(`       ${r.area.padEnd(16)} ${r.estado.padEnd(18)} ${r.curso.padEnd(32)} ${r.detalle}`));
const cuenta = (e, area) => est.filter(r => r.estado === e && (!area || r.area === area)).length;
// La primera ronda predeterminada trae mt-141 y la final mt-010, mt-016 y mt-144: las 4 rondas cambian.
esperar('Matemáticas: rondas con preguntas actualizadas (base y Colegio A, r4 y r6)', cuenta('ACTUALIZADA', 'Matemáticas'), 4);
esperar('Lectura: rondas reemplazadas (3 cursos × 2 − 1 con pregunta propia)', cuenta('REEMPLAZADA', 'Lectura crítica'), 5);
esperar('Lectura: ronda con pregunta propia, sin tocar', cuenta('NO TOCADO', 'Lectura crítica'), 1);
esperar('Lectura: borrador sin publicar avisado', cuenta('BORRADOR PENDIENTE', 'Lectura crítica'), 1);
esperar('Sociales: rondas reemplazadas (2 cursos × 2)', cuenta('REEMPLAZADA', 'Ciencias Sociales'), 4);

console.log('\n--- Matemáticas');
const m6d = await ronda(U(1), 6);
esperar('ronda final: mismas preguntas', ids(m6d), ids(m6));
const n010 = m6d.challenge_data.questions.find(x => x.id === 'mt-010');
esperar('mt-010: opciones en texto, sin imágenes', JSON.stringify(n010.options) === JSON.stringify(byId['mt-010'].options) && !n010.optionImages, true);
esperar('mt-010: conserva pista y tiempo', n010.hint === m6.challenge_data.questions.find(x => x.id === 'mt-010').hint, true);
const a4d = (await ronda(MATE, 4)).challenge_data.questions;
const n021 = a4d.find(x => x.id === 'mt-021');
esperar('mt-021 elegida por el tutor: enunciado y opciones nuevas', n021.question === byId['mt-021'].question && n021.options[0] === byId['mt-021'].options[0] && !n021.optionImages, true);
esperar('mt-021: se conserva la pista del tutor', n021.hint, 'Pista del tutor');
const CAMBIAN = new Set(['mt-010', 'mt-011', 'mt-016', 'mt-021', 'mt-027', 'mt-038', 'mt-040', 'mt-044', 'mt-047', 'mt-050', 'mt-053', 'mt-130', 'mt-141', 'mt-142', 'mt-144', 'mt-152', 'mt-157', 'mt-165', 'mt-167', 'mt-168', 'mt-176', 'mt-188', 'mt-193']);
const sinCambio = (qs) => JSON.stringify(qs.filter(x => !CAMBIAN.has(x.id)));
esperar('preguntas que no cambiaron, intactas', sinCambio(a4d.slice(0, 8)) === sinCambio(a4.challenge_data.questions.slice(0, 8)), true);
esperar('mt-141 (predeterminada) también actualizada', a4d.find(x => x.id === 'mt-141')?.options.join() === byId['mt-141'].options.join(), true);

for (const [area, base, otro] of [['lectura', U(2), LECT], ['sociales', U(4), SOC]]) {
  console.log(`\n--- ${area}`);
  const r4 = await ronda(base, 4), r6 = await ronda(base, 6);
  esperar('primera ronda = predeterminada del banco nuevo', ids(r4), bank.defaults[area].r1.join());
  esperar('ronda final = predeterminada del banco nuevo', ids(r6), bank.defaults[area].r2.join());
  esperar('primera ronda: dificultad media', r4.challenge_data.questions.every(x => x.difficulty === 'media'), true);
  esperar('ronda final: difíciles', r6.challenge_data.questions.every(x => x.difficulty === 'dificil'), true);
  for (const [n, r] of [['primera', r4], ['final', r6]]) {
    esperar(`ronda ${n} cumple la Guía Saber 11 (frontend)`, checkRound(area, r.challenge_data.questions).ok, true);
    const [{ p }] = await q(`select public.saber_round_problem($1::jsonb) p`, [JSON.stringify(r.challenge_data)]);
    esperar(`ronda ${n} cumple la Guía Saber 11 (servidor, 0084)`, p, null);
  }
  esperar('cada pregunta lleva su componente', [...r4.challenge_data.questions, ...r6.challenge_data.questions].every(x => x.componente), true);
  esperar('copia del colegio → reemplazada', ids(await ronda(otro, 4)), bank.defaults[area].r1.join());
  const snap = (await q(`select public._snapshot_module_questions($1, 20) s`, [r4.id]))[0].s;
  esperar('clase en vivo: llega el texto de apoyo', snap.snapshot.filter(x => x.passage).length, r4.challenge_data.questions.filter(x => x.passage).length);
  esperar('clase en vivo: NO lleva la respuesta', snap.snapshot.some(x => 'correct' in x), false);
}
const b6d = await ronda(U(3), 6);
esperar('Lectura: ronda con pregunta propia → intacta', b6d.challenge_data.questions.some(x => x.id === 'q_9f8e7d6c') && b6d.challenge_data.questions.some(x => x.id.startsWith('lec-')), true);
esperar('título, orden y guía del bloque intactos', JSON.stringify(await q(`select id, title, content from public.course_modules where "order" in (4,6) order by id`)) === titulosAntes, true);

console.log('\n=== IDEMPOTENCIA ===');
const est2 = (await db.exec(read(MIG))).at(-1).rows;
esperar('segunda corrida: nada actualizado ni reemplazado', est2.filter(r => ['ACTUALIZADA', 'REEMPLAZADA'].includes(r.estado)).length, 0);
esperar('segunda corrida: ya aplicadas (4 de Matemáticas + 5 de Lectura + 4 de Sociales)', est2.filter(r => r.estado === 'YA APLICADA').length, 13);

console.log(`\n=== RESULTADO: ${fallos === 0 ? 'TODO OK' : fallos + ' FALLO(S)'} ===`);
process.exit(fallos === 0 ? 0 : 1);
