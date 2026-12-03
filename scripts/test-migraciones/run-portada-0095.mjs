// Prueba 0095 (quitar la portada de «El rastro de tu sangre en la nieve») sobre
// PGlite: quita `images` solo del texto de lc-001..003, deja lo demás igual
// (orden, otras imágenes) y es idempotente.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIG = path.resolve(HERE, '..', '..', 'supabase', 'migrations', '0095_quitar_portada_rastro_sangre.sql');
let fallos = 0;
const esperar = (n, real, esp) => {
  const a = JSON.stringify(real), b = JSON.stringify(esp)
  if (a === b) console.log(`  OK    ${n}`); else { fallos++; console.log(`  FALLO ${n}: esperado ${b}, obtenido ${a}`) }
};

const db = await PGlite.create();
await db.exec(`
  create table public.course_modules (id serial primary key, challenge_data jsonb);
  create table public.live_sessions (id serial primary key, status text, questions jsonb not null default '[]');`);
const pas = (img) => ({ intro: 'Lee', paragraphs: ['t'], images: [{ url: img }], source: 'Tomado de x' });
const ronda = [
  { id: 'lc-001', passage: pas('/preguntas/lectura/lct-001.jpg') },
  { id: 'lc-004', passage: pas('/preguntas/lectura/lct-004.jpg') },
  { id: 'lc-003', passage: pas('/preguntas/lectura/lct-003.jpg') },
  { id: 'mt-001' },
];
await db.query(`insert into public.course_modules (challenge_data) values ($1::jsonb), ($2::jsonb), (null)`,
  [JSON.stringify({ bank: 'lectura', questions: ronda }), JSON.stringify({ bank: 'lectura', questions: [ronda[1]] })]);
await db.query(`insert into public.live_sessions (status, questions) values ('active', $1::jsonb), ('ended', $1::jsonb)`, [JSON.stringify(ronda)]);

const sql = fs.readFileSync(MIG, 'utf8');
for (let vez = 1; vez <= 2; vez++) {
  await db.exec(sql);
  const [m1, m2] = (await db.query(`select challenge_data from public.course_modules where id in (1,2) order by id`)).rows.map(r => r.challenge_data);
  esperar(`vez ${vez}: orden intacto`, m1.questions.map(x => x.id), ['lc-001', 'lc-004', 'lc-003', 'mt-001']);
  esperar(`vez ${vez}: lc-001 sin imagen`, Object.keys(m1.questions[0].passage).sort(), ['intro', 'paragraphs', 'source']);
  esperar(`vez ${vez}: lc-003 sin imagen`, 'images' in m1.questions[2].passage, false);
  esperar(`vez ${vez}: lc-004 conserva su imagen`, m1.questions[1].passage.images, [{ url: '/preguntas/lectura/lct-004.jpg' }]);
  esperar(`vez ${vez}: bank intacto`, m1.bank, 'lectura');
  esperar(`vez ${vez}: otra ronda intacta`, m2.questions[0].passage.images.length, 1);
  const ls = (await db.query(`select status, questions from public.live_sessions order by id`)).rows;
  esperar(`vez ${vez}: clase abierta sin portada`, 'images' in ls[0].questions[0].passage, false);
  esperar(`vez ${vez}: clase terminada sin tocar`, 'images' in ls[1].questions[0].passage, true);
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
