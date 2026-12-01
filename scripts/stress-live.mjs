// Prueba de carga de la Clase en Vivo (nov–dic 2026)
// Simula varios salones a la vez: un profesor por salón que avanza las
// preguntas y N estudiantes que inician sesión con su cuenta, entran con el
// código de su clase (0088), escuchan la sesión por realtime y responden.
// Reproduce lo que hace el navegador DESPUÉS de las correcciones de carga
// (liveClient.js): una escucha de la sesión por estudiante, ranking recargado
// por paso de la clase, poll de 15 s.
//
// Las cuentas (profesor + carga.est0001…2000) las crea prueba_carga_setup.sql.
// ⚠️ Antes, subir en Supabase → Authentication → Rate Limits el límite de
// inicios de sesión por IP (por defecto 30 cada 5 min): cada equipo inicia
// cientos de sesiones desde una sola IP. Es el mismo ajuste que necesita el
// lanzamiento, porque un salón entero entra desde la red de su colegio.
//
// Uso:
//   node scripts/stress-live.mjs --salones 20 --por-salon 100 --preguntas 4 --confirmo
//
// Opciones (todas opcionales salvo --confirmo):
//   --salones N      salones simultáneos                  (2)
//   --por-salon N    estudiantes por salón                 (20)
//   --preguntas N    preguntas por salón (≤ las del módulo)(3)
//   --desfase S      segundos entre el arranque de cada salón (20)
//   --ventana S      segundos que la pregunta queda abierta (60)
//   --rampa S        segundos para que entren todos los estudiantes (60)
//   --equipo N       número de este computador cuando la carga se reparte
//                    entre varios (1). Cada equipo usa su propio bloque de
//                    cuentas: el equipo 2 empieza después de las del equipo 1.
//
// Repartido entre dos computadores (20 salones × 100 en total), arrancando a
// la vez:
//   equipo 1:  node scripts/stress-live.mjs --salones 10 --por-salon 100 --equipo 1 --confirmo
//   equipo 2:  node scripts/stress-live.mjs --salones 10 --por-salon 100 --equipo 2 --confirmo
//
// Variables (.env o entorno):
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
//   STRESS_PASSWORD    contraseña de las cuentas de prueba (la v_pass del SQL)
//   STRESS_COURSE_ID   curso de PRUEBA (lo imprime prueba_carga_setup.sql)
//   STRESS_MODULE_ID   ronda de ese curso (ídem)
//
// ⚠️ Escribe en la base de datos a la que apunte la URL: crea sesiones,
// participantes y respuestas. Las sesiones quedan como "clase activa" del
// curso mientras dura la prueba: los estudiantes de ese curso verían la
// invitación y la ruta bloqueada. Por eso el curso debe ser de prueba, y
// mejor aún correrlo contra un proyecto de staging. Al terminar (o con Ctrl+C)
// finaliza todas las sesiones. Para borrar los datos después:
//   delete from public.live_sessions where title like 'PRUEBA DE CARGA%';
//
// Un solo equipo abre una conexión por estudiante simulado. Para 2.000 puede
// hacer falta repartir los salones entre 2–3 equipos (corriendo el script en
// cada uno con menos salones): si el equipo se satura, los tiempos medidos
// son del equipo, no del servidor.

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

// ── Configuración ────────────────────────────────────────────────────────────
const env = { ...process.env }
try {
  readFileSync('.env', 'utf8').split('\n').forEach(l => {
    const [k, ...v] = l.split('='); if (k?.trim() && !env[k.trim()]) env[k.trim()] = v.join('=').trim()
  })
} catch {}

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? Number(process.argv[i + 1]) : def
}
const SALONES   = arg('salones', 2)
const POR_SALON = arg('por-salon', 20)
const PREGUNTAS = arg('preguntas', 3)
const DESFASE   = arg('desfase', 20) * 1000
const VENTANA   = arg('ventana', 60) * 1000
const RAMPA     = arg('rampa', 60) * 1000
const EQUIPO    = arg('equipo', 1)
const CONFIRMO  = process.argv.includes('--confirmo')

const URL_SB = env.VITE_SUPABASE_URL, ANON = env.VITE_SUPABASE_ANON_KEY
const need = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'STRESS_PASSWORD', 'STRESS_COURSE_ID', 'STRESS_MODULE_ID']
const HOST_EMAIL = 'carga.profesor@prueba-experia.com'
const studentEmail = (n) => `carga.est${String(n).padStart(4, '0')}@prueba-experia.com`
// Bloque de cuentas de este equipo: el equipo 2 sigue donde termina el 1.
const PRIMER_ESTUDIANTE = (EQUIPO - 1) * SALONES * POR_SALON + 1
const missing = need.filter(k => !env[k])
if (missing.length) { console.error('❌ Faltan variables: ' + missing.join(', ')); process.exit(1) }

console.log(`\nProyecto: ${URL_SB}`)
console.log(`${SALONES} salones × ${POR_SALON} estudiantes = ${SALONES * POR_SALON} conexiones, ${PREGUNTAS} preguntas por salón`)
console.log(`Equipo ${EQUIPO}: cuentas ${studentEmail(PRIMER_ESTUDIANTE)} a ${studentEmail(PRIMER_ESTUDIANTE + SALONES * POR_SALON - 1)}\n`)
if (PRIMER_ESTUDIANTE + SALONES * POR_SALON - 1 > 2000) {
  console.log('⚠️ Se necesitan más cuentas que las 2.000 que crea prueba_carga_setup.sql (sube v_estudiantes).')
}
if (!CONFIRMO) {
  console.log('Esto escribe en esa base de datos. Revisa el encabezado del script y vuelve a correrlo con --confirmo.')
  process.exit(0)
}

// ── Métricas ─────────────────────────────────────────────────────────────────
const lat = {}            // operación → [ms]
const errs = {}           // operación → { mensaje: n }
const t = async (op, fn) => {
  const t0 = Date.now()
  try {
    const r = await fn()
    if (r?.error) throw r.error
    ;(lat[op] ||= []).push(Date.now() - t0)
    return r
  } catch (e) {
    const m = String(e?.message || e).slice(0, 80)
    ;((errs[op] ||= {})[m] = (errs[op][m] || 0) + 1)
    return null
  }
}
const avisos = []         // ms desde que el profesor cambió de paso hasta que el estudiante lo supo por realtime
let porPoll = 0           // pasos que el estudiante supo solo por el poll (realtime tarde o caído)
let canalesOk = 0, canalesMal = {}
const pasoEn = new Map()  // `${sessionId}|${stepKey}` → hora del cambio en el profesor

const stepKey = s => `${s.status}|${s.module_id}|${s.current_index}|${s.phase}`
const sleep = ms => new Promise(r => setTimeout(r, ms))
const client = () => createClient(URL_SB, ANON, {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { params: { eventsPerSecond: 10 } },
})
const PART_COLS = 'id,session_id,nombre,apellido,salon,score,streak,joined_at,last_seen'

// ── Estudiante ───────────────────────────────────────────────────────────────
async function estudiante(code, n, stop) {
  const sb = client()
  const login = await t('iniciar sesión', () => sb.auth.signInWithPassword({ email: studentEmail(n), password: env.STRESS_PASSWORD }))
  if (!login?.data?.session) return
  const j = await t('unirse con código', () => sb.rpc('join_live_session_by_code', {
    p_code: code, p_course_id: env.STRESS_COURSE_ID,
  }))
  const p = j?.data
  if (!p) return
  let session = null, lastKey = '', answered = new Set()
  const timers = new Set()
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn() }, ms); timers.add(id) }

  const ranking = () => t('ranking', () => sb.from('live_participants').select(PART_COLS)
    .eq('session_id', p.session_id).order('score', { ascending: false }))
  const onSession = (s, via) => {
    if (!s) return
    session = s
    const k = stepKey(s)
    if (k === lastKey) return
    lastKey = k
    const t0 = pasoEn.get(s.id + '|' + k)
    if (t0) { if (via === 'rt') avisos.push(Date.now() - t0); else porPoll++ }
    later(ranking, 300 + Math.random() * 1200)            // ranking por paso, con desfase
    if (s.phase === 'question' && !answered.has(s.current_index)) {
      const idx = s.current_index
      answered.add(idx)
      later(() => {                                       // cada uno responde cuando termina de leer
        if (session?.phase !== 'question' || session.current_index !== idx) return
        t('responder', () => sb.rpc('submit_live_answer', {
          p_session: p.session_id, p_participant: p.id, p_index: idx,
          p_answer: Math.floor(Math.random() * 4), p_token: p.claim_token || null,
        }))
      }, 3000 + Math.random() * (VENTANA * 0.85))
    }
  }

  const ch = sb.channel(`live-session-vista-${p.session_id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'live_sessions', filter: `id=eq.${p.session_id}` },
        payload => onSession(payload.new, 'rt'))
    .subscribe((status, err) => {
      if (status === 'SUBSCRIBED') canalesOk++
      else if (status !== 'CLOSED') canalesMal[status + (err ? ': ' + String(err.message || err).slice(0, 60) : '')] =
        (canalesMal[status + (err ? ': ' + String(err.message || err).slice(0, 60) : '')] || 0) + 1
    })

  const resync = () => t('sesion', () => sb.from('live_sessions').select('*').eq('id', p.session_id).single())
    .then(r => onSession(r?.data, 'poll'))
  await resync()
  const poll = setInterval(resync, 15000)
  const pollRank = setInterval(ranking, 20000)
  await stop
  clearInterval(poll); clearInterval(pollRank); timers.forEach(clearTimeout)
  await sb.removeChannel(ch).catch(() => {})
  await sb.auth.signOut().catch(() => {})
}

// ── Profesor ─────────────────────────────────────────────────────────────────
async function salon(n, host, abiertas) {
  await sleep(n * DESFASE)
  const c = await t('crear sesión', () => host.rpc('create_live_session', {
    p_course_id: env.STRESS_COURSE_ID, p_title: `PRUEBA DE CARGA · equipo ${EQUIPO} · salón ${n + 1}`,
  }))
  const s0 = c?.data
  if (!s0) { console.log(`Salón ${n + 1}: no se pudo crear la sesión`); return }
  abiertas.push(s0.id)
  const g = await t('ir a la ronda', () => host.rpc('live_goto_module', {
    p_session: s0.id, p_module_id: env.STRESS_MODULE_ID, p_default_time: Math.round(VENTANA / 1000),
  }))
  if (!g?.data) { console.log(`Salón ${n + 1}: la ronda no se pudo abrir (¿cumple la regla Saber?)`); return }
  const total = Math.min(PREGUNTAS, g.data.total_questions || 0)
  console.log(`Salón ${n + 1}: PIN ${s0.code}, ${total} preguntas`)

  let fin; const stop = new Promise(r => { fin = r })
  const alumnos = []
  for (let i = 0; i < POR_SALON; i++) {
    const cuenta = PRIMER_ESTUDIANTE + n * POR_SALON + i
    alumnos.push(sleep(Math.random() * RAMPA).then(() => estudiante(s0.code, cuenta, stop)))
  }
  await sleep(RAMPA + 5000)

  // El panel del profesor: cuenta de respuestas cada 1,5 s y ranking agrupado.
  const conteo = setInterval(() => t('conteo (profe)', () => host.from('live_answers').select('answer_index')
    .eq('session_id', s0.id).eq('module_id', env.STRESS_MODULE_ID)), 1500)
  const paso = async (op, fn) => {
    const r = await t(op, fn)
    if (r?.data) pasoEn.set(s0.id + '|' + stepKey(r.data), Date.now())
  }
  for (let q = 0; q < total; q++) {
    await paso('profe: pregunta', () => host.rpc('live_goto', { p_session: s0.id, p_index: q }))
    await sleep(VENTANA)
    await paso('profe: revelar', () => host.rpc('live_set_phase', { p_session: s0.id, p_phase: 'reveal' }))
    await sleep(8000)
    await paso('profe: explicación', () => host.rpc('live_set_phase', { p_session: s0.id, p_phase: 'explanation' }))
    await sleep(8000)
  }
  clearInterval(conteo)
  await paso('profe: finalizar', () => host.rpc('live_end', { p_session: s0.id }))
  await sleep(5000)
  fin()
  await Promise.all(alumnos)
  console.log(`Salón ${n + 1}: terminado`)
}

// ── Informe ──────────────────────────────────────────────────────────────────
const pct = (a, p) => { if (!a.length) return '-'; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
function informe() {
  console.log('\n══ Resultados ══════════════════════════════════════════')
  console.log('Operación'.padEnd(22), 'n'.padStart(7), 'p50'.padStart(7), 'p95'.padStart(7), 'máx'.padStart(7), 'errores'.padStart(9))
  const ops = new Set([...Object.keys(lat), ...Object.keys(errs)])
  for (const op of ops) {
    const a = lat[op] || [], e = Object.values(errs[op] || {}).reduce((x, y) => x + y, 0)
    console.log(op.padEnd(22), String(a.length).padStart(7), String(pct(a, .5)).padStart(7),
      String(pct(a, .95)).padStart(7), String(a.length ? Math.max(...a) : '-').padStart(7), String(e).padStart(9))
  }
  console.log(`\nAviso de cambio de paso por realtime (ms): p50 ${pct(avisos, .5)} · p95 ${pct(avisos, .95)} · n ${avisos.length}`)
  console.log(`Pasos que llegaron solo por el poll de 15 s: ${porPoll}`)
  console.log(`Canales realtime suscritos: ${canalesOk}`)
  if (Object.keys(canalesMal).length) console.log('Problemas de canal:', canalesMal)
  for (const [op, m] of Object.entries(errs)) console.log(`Errores en ${op}:`, m)
  console.log('\nGuía: p95 de responder/ranking bajo ~1.000 ms y avisos bajo ~2.000 ms = responde bien.')
  console.log('Errores too_many_connections / too_many_joins = límite del plan de Realtime.')
}

// ── Principal ────────────────────────────────────────────────────────────────
const host = client()
const { error: loginErr } = await host.auth.signInWithPassword({ email: HOST_EMAIL, password: env.STRESS_PASSWORD })
if (loginErr) { console.error('❌ No se pudo iniciar sesión como profesor:', loginErr.message); process.exit(1) }

const abiertas = []
const cerrar = async () => {
  await Promise.all(abiertas.map(id => host.rpc('live_end', { p_session: id }).catch(() => {})))
}
process.on('SIGINT', async () => { console.log('\nInterrumpido: finalizando sesiones…'); await cerrar(); informe(); process.exit(1) })

const t0 = Date.now()
await Promise.all(Array.from({ length: SALONES }, (_, n) => salon(n, host, abiertas)))
await cerrar()
console.log(`\nDuración: ${Math.round((Date.now() - t0) / 1000)} s`)
informe()
process.exit(0)
