// Prueba 0093 (Ciencias Naturales con rejilla, dic 2026) sobre PGlite. Parte del
// estado de producción —0075, 0078, 0080, 0084, 0089 y 0092 aplicadas— y
// comprueba que Biología, Física y Química pasan al banco nuevo solo donde la
// ronda sigue con el banco anterior, que las rondas cumplen la Guía Saber 11,
// que mt-176 se actualiza en su lugar y que es idempotente.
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
const BIO = '4d2af3cd-767e-4e14-a364-23fd596ada10';
await curso(U(1), 'Sala de Escape - Matematicas', null);
await curso(MATE, 'Sala de Escape — Colegio A', U(1));
await curso(U(2), 'Ciencias Naturales — Biología', null);
await curso(BIO, 'Biología — Colegio A', U(2));
await curso(U(3), 'Ciencias Naturales — Física', null);
await curso(U(4), 'Física — Colegio B', U(3));
await curso(U(5), 'Ciencias Naturales — Química', null);

for (const f of ['0075_rondas_banco_preguntas.sql', '0078_rondas_sociales.sql', '0080_rondas_matematicas_nuevo_banco.sql',
  '0084_equilibrio_competencias_saber.sql', '0089_rondas_matematicas_banco_rejilla.sql', '0092_bancos_opciones_en_texto.sql']) {
  await db.exec(read(path.join(MIGS, f)));
}
const ronda = async (course, order) => (await q(`select * from public.course_modules where course_id=$1 and "order"=$2`, [course, order]))[0];
const ids = (r) => r.challenge_data.questions.map(x => x.id).join();
for (const [n, c, re] of [['Biología', U(2), /^bio-\d+$/], ['Física', U(3), /^fis-\d+$/], ['Química', U(5), /^qui-\d+$/]]) {
  esperar(`partida: ${n} con el banco anterior`, (await ronda(c, 4)).challenge_data.questions.every(x => re.test(x.id)), true);
}
// Matemáticas: el Colegio A eligió mt-176 a mano.
const a4 = await ronda(MATE, 4);
await q(`update public.course_modules set challenge_data = jsonb_set(challenge_data, '{questions}', $2::jsonb) where id = $1`,
  [a4.id, JSON.stringify([...a4.challenge_data.questions.slice(0, 9), { id: 'mt-176', question: 'x', options: ['viejo', 'b', 'c', 'd'], correct: 1, hint: 'Pista del tutor', evidencia: '2.3' }])]);
// Física, Colegio B: pregunta propia en la ronda final → no se toca.
const f6 = await ronda(U(4), 6);
await q(`update public.course_modules set challenge_data = jsonb_set(challenge_data, '{questions}', $2::jsonb) where id = $1`,
  [f6.id, JSON.stringify([...f6.challenge_data.questions, { id: 'q_5a6b7c8d', question: 'Mía', options: ['a', 'b'], correct: 0, evidencia: '9.2' }])]);
const baseMate = async () => JSON.stringify(await q(`select challenge_data from public.course_modules where course_id = $1 order by id`, [U(1)]));
const baseAntes = await baseMate();

console.log('\n=== 0093 ===');
const MIG = path.join(MIGS, '0093_bancos_ciencias_rejilla.sql');
let est;
try { est = (await db.exec(read(MIG))).at(-1).rows; ok('0093 aplica'); }
catch (e) { bad(`0093 falló: ${e.message}`); process.exit(1); }
est.forEach(r => console.log(`       ${r.area.padEnd(12)} ${r.estado.padEnd(18)} ${r.curso.padEnd(32)} ${r.detalle}`));
const cuenta = (e, area) => est.filter(r => r.estado === e && (!area || r.area === area)).length;
esperar('Biología: rondas reemplazadas (2 cursos × 2)', cuenta('REEMPLAZADA', 'Biología'), 4);
esperar('Física: rondas reemplazadas (2 cursos × 2 − 1 con pregunta propia)', cuenta('REEMPLAZADA', 'Física'), 3);
esperar('Física: ronda con pregunta propia, sin tocar', cuenta('NO TOCADO', 'Física'), 1);
esperar('Química: rondas reemplazadas', cuenta('REEMPLAZADA', 'Química'), 2);
esperar('Matemáticas: ronda con mt-176 actualizada', cuenta('ACTUALIZADA', 'Matemáticas'), 1);

const n176 = (await ronda(MATE, 4)).challenge_data.questions.find(x => x.id === 'mt-176');
esperar('mt-176: opciones nuevas, pista del tutor conservada', n176.options[0] === byId['mt-176'].options[0] && n176.hint === 'Pista del tutor', true);
esperar('rondas de Matemáticas sin mt-176, intactas', (await baseMate()) === baseAntes, true);

for (const [area, base] of [['biologia', U(2)], ['fisica', U(3)], ['quimica', U(5)]]) {
  console.log(`\n--- ${area}`);
  const r4 = await ronda(base, 4), r6 = await ronda(base, 6);
  esperar('primera ronda = predeterminada del banco nuevo', ids(r4), bank.defaults[area].r1.join());
  esperar('ronda final = predeterminada del banco nuevo', ids(r6), bank.defaults[area].r2.join());
  for (const [n, r] of [['primera', r4], ['final', r6]]) {
    esperar(`ronda ${n} cumple la Guía Saber 11 (frontend)`, checkRound(area, r.challenge_data.questions).ok, true);
    const [{ p }] = await q(`select public.saber_round_problem($1::jsonb) p`, [JSON.stringify(r.challenge_data)]);
    esperar(`ronda ${n} cumple la Guía Saber 11 (servidor, 0084)`, p, null);
  }
  esperar('cada pregunta lleva su componente', [...r4.challenge_data.questions, ...r6.challenge_data.questions].every(x => x.componente), true);
  const snap = (await q(`select public._snapshot_module_questions($1, 20) s`, [r4.id]))[0].s;
  esperar('clase en vivo: NO lleva la respuesta', snap.snapshot.some(x => 'correct' in x), false);
}
esperar('Biología: copia del colegio → reemplazada', ids(await ronda(BIO, 4)), bank.defaults.biologia.r1.join());
const f6d = await ronda(U(4), 6);
esperar('Física: ronda con pregunta propia → intacta', f6d.challenge_data.questions.some(x => x.id === 'q_5a6b7c8d') && f6d.challenge_data.questions.some(x => x.id.startsWith('fis-')), true);

console.log('\n=== IDEMPOTENCIA ===');
const est2 = (await db.exec(read(MIG))).at(-1).rows;
esperar('segunda corrida: nada actualizado ni reemplazado', est2.filter(r => ['ACTUALIZADA', 'REEMPLAZADA'].includes(r.estado)).length, 0);
esperar('segunda corrida: ya aplicadas (1 + 4 + 3 + 2)', est2.filter(r => r.estado === 'YA APLICADA').length, 10);

console.log(`\n=== RESULTADO: ${fallos === 0 ? 'TODO OK' : fallos + ' FALLO(S)'} ===`);
process.exit(fallos === 0 ? 0 : 1);
