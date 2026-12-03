import React from 'react'
import { supabase } from './supabaseClient.js'
// =============================================
// EXPERIA — Modo Aula en Vivo (cliente)
// Envoltorios de las RPC + suscripciones realtime de Supabase.
// =============================================

// --- Profesor ---
// Crea el "cascarón" de una clase en vivo para un curso completo (sin módulo
// aún) — el profesor entra al primer módulo llamando aparte a liveGotoModule.
export const createLiveSession = async ({ courseId, title }) => {
  const { data, error } = await supabase.rpc('create_live_session', {
    p_course_id: courseId || null, p_title: title || null,
  })
  if (error) throw error
  return data
}
// Mueve el puntero de módulo actual dentro de la ruta del curso (lección,
// encuesta, quiz interactivo, o pass-through para lo no sincrónico).
// Tiempo por pregunta en la clase en vivo (oct 2026: 2 min). El profesor lo
// puede cambiar desde el panel; se aplica a TODAS las preguntas de la sesión
// con applyLiveTimeLimit (el snapshot de cada módulo trae el timeLimit propio
// de cada pregunta, que suele ser 60 s y no alcanza para leer en clase).
export const LIVE_QUESTION_SECONDS = 120
export const LIVE_TIME_OPTIONS = [60, 90, 120, 180, 240]
export const liveGotoModule = async ({ session, moduleId, defaultTime = LIVE_QUESTION_SECONDS }) => {
  const { data, error } = await supabase.rpc('live_goto_module', {
    p_session: session, p_module_id: moduleId, p_default_time: defaultTime,
  })
  if (error) throw error
  return data
}
// Otorga XP/completado a los participantes conectados por el módulo que se deja atrás.
export const liveCompleteModuleForParticipants = async ({ session, moduleId }) => {
  const { error } = await supabase.rpc('live_complete_module_for_participants', {
    p_session: session, p_module_id: moduleId,
  })
  if (error) throw error
}
export const liveSetPhase = (session, phase) => supabase.rpc('live_set_phase', { p_session: session, p_phase: phase })
export const liveGoto     = (session, index) => supabase.rpc('live_goto',     { p_session: session, p_index: index })
export const liveEnd      = (session)        => supabase.rpc('live_end',      { p_session: session })
// Informe de cierre: comentarios generales del profesor sobre la sesión ya
// finalizada. Escritura directa (no RPC) — la policy `ls_host_all` de 0022
// ya permite al host actualizar su propia fila de live_sessions.
export const saveLiveClosingNotes = async (sessionId, notes) => {
  const { data, error } = await supabase.from('live_sessions')
    .update({ closing_notes: notes }).eq('id', sessionId).select().single()
  if (error) throw error
  return data
}

// Actividad del banco (rompehielos / pausa activa) elegida por el profesor
// para un módulo de esta sesión: live_sessions.activity_choices (0069).
// Igual que closing_notes, es un update directo (policy ls_host_all).
export const saveLiveActivityChoice = async (session, moduleId, activityId) => {
  const choices = { ...(session.activity_choices || {}), [moduleId]: activityId }
  const { data, error } = await supabase.from('live_sessions')
    .update({ activity_choices: choices }).eq('id', session.id).select().single()
  if (error) throw error
  return data
}

// Fija el mismo tiempo para todas las preguntas del módulo actual de la sesión.
// Update directo (policy ls_host_all). El filtro por module_id evita pisar el
// snapshot de un módulo nuevo si el profesor avanzó mientras esto viajaba.
// El puntaje del servidor usa este tiempo desde 0083 (antes, el de la llave).
export const applyLiveTimeLimit = async (session, seconds) => {
  const questions = (session.questions || []).map(q => ({ ...q, time_limit_s: seconds }))
  let q = supabase.from('live_sessions').update({ questions, time_limit_s: seconds }).eq('id', session.id)
  q = session.module_id ? q.eq('module_id', session.module_id) : q.is('module_id', null)
  const { data, error } = await q.select().maybeSingle()
  if (error) throw error
  return data
}

// --- Estudiante ---
// Unirse con el CÓDIGO que proyecta el profesor, siempre con sesión iniciada
// (0091). Un mismo curso puede estar en vivo en varios salones a la vez, con
// profesores y estudiantes distintos, y la base no sabe de qué salón es cada
// estudiante: el código es lo que lo dice. `courseId` = curso efectivo del
// estudiante (la copia del colegio si existe); el servidor rechaza un código
// de otro curso. Nombre y correo salen del perfil. Ya no hay entrada anónima
// ni entrada "a la clase más reciente del curso".
export const joinLiveSessionByCode = async (code, courseId) => {
  const { data, error } = await supabase.rpc('join_live_session_by_code', {
    p_code: String(code || '').replace(/\D/g, ''), p_course_id: courseId,
  })
  if (error) throw error
  return data
}
// Código que llegó por enlace o QR (#/live/<código>) antes de que el
// estudiante entrara a su curso: el aviso de clase en vivo lo usa al cargar.
export const PENDING_CODE_KEY = 'experia:live-pending-code'
export const savePendingCode = (code) => {
  try { if (code) sessionStorage.setItem(PENDING_CODE_KEY, String(code)) } catch (_) {}
}
// Se lee sin borrar: si el estudiante está en otra sala, el código espera a
// que entre a la correcta. Se borra al usarlo (bien o mal).
export const peekPendingCode = () => {
  try { return sessionStorage.getItem(PENDING_CODE_KEY) || '' } catch (_) { return '' }
}
export const clearPendingCode = () => {
  try { sessionStorage.removeItem(PENDING_CODE_KEY) } catch (_) {}
}
export const submitLiveAnswer = async ({ session, participant, index, answer, token }) => {
  const { data, error } = await supabase.rpc('submit_live_answer', {
    p_session: session, p_participant: participant, p_index: index, p_answer: answer,
    p_token: token || null,
  })
  if (error) throw error
  return data
}

// --- Lectura ---
export const fetchSession = async (id) => {
  const { data } = await supabase.from('live_sessions').select('*').eq('id', id).single()
  return data
}
export const fetchSessionByCode = async (code) => {
  const { data } = await supabase.from('live_sessions').select('id,code,status,title')
    .eq('code', code).neq('status', 'ended').order('created_at', { ascending: false }).limit(1).maybeSingle()
  return data
}
// Una clase en vivo no dura más de una jornada. Si el profesor cierra el panel
// sin finalizarla, la sesión se queda "activa" en la BD PARA SIEMPRE y todos los
// estudiantes del curso seguirían viendo la invitación para unirse aunque no
// haya clase. Por eso se ignoran las sesiones más viejas que esto: es la red de
// seguridad del lado del cliente, además del botón de finalizar del panel.
export const GUIDED_MAX_AGE_HOURS = 8

// Sesión guiada activa de un curso (para el banner de invitación / vista del
// estudiante). live_sessions tiene lectura pública, no requiere RPC.
export const fetchActiveSessionForCourse = async (courseId) => {
  const since = new Date(Date.now() - GUIDED_MAX_AGE_HOURS * 3600 * 1000).toISOString()
  const { data } = await supabase.from('live_sessions').select('*')
    .eq('course_id', courseId).neq('status', 'ended')
    .gte('created_at', since)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  return data
}
// Solo columnas públicas del leaderboard. correo/user_id/claim_token NO son
// legibles por la tabla (column-privileges, migración 0029); pedirlos daría
// permission denied. El host puede recuperar el roster completo vía live_roster.
export const fetchParticipants = async (sessionId) => {
  const { data } = await supabase.from('live_participants')
    .select('id,session_id,nombre,apellido,salon,score,streak,joined_at,last_seen')
    .eq('session_id', sessionId).order('score', { ascending: false }).order('joined_at', { ascending: true })
  return data || []
}
// ¿Puede este estudiante usar el curso? (candado de la primera clase en vivo).
// Dos lógicas (0094): si el curso BASE de la familia tiene
// `requires_live_to_start`, el curso se abre al ENTRAR a su primera clase en
// vivo (y queda abierto para siempre); si no, basta con el acceso que el admin
// dio a mano. RPC porque live_participants.user_id no es legible directo (0029).
// Mientras 0094 no esté aplicada, cae a la regla de 0091 (todos los cursos).
export const isLiveGateOpen = async (courseId) => {
  const { data, error } = await supabase.rpc('live_gate_open', { p_course_id: courseId })
  if (!error) return !!data
  if (error.code !== 'PGRST202') throw error // PGRST202 = la función aún no existe
  const old = await supabase.rpc('has_joined_live_course', { p_course_id: courseId })
  if (old.error) throw old.error
  return !!old.data
}
// `moduleId`: el número de pregunta se repite entre las rondas de una misma clase
// (0086), así que sin filtrar se mezclarían las respuestas de ambas.
export const fetchAnswerCounts = async (sessionId, index, numOptions, moduleId) => {
  let query = supabase.from('live_answers').select('answer_index')
    .eq('session_id', sessionId).eq('question_index', index)
  if (moduleId) query = query.eq('module_id', moduleId)
  const { data } = await query
  const counts = Array(numOptions).fill(0)
  ;(data || []).forEach(r => { if (r.answer_index >= 0 && r.answer_index < numOptions) counts[r.answer_index]++ })
  return counts
}
// Lo que respondió este participante, para el cierre de la clase (0086).
export const fetchMyLiveResults = async ({ session, participant, token }) => {
  const { data, error } = await supabase.rpc('live_my_results', {
    p_session: session, p_participant: participant, p_token: token ?? null,
  })
  if (error) throw error
  return data?.items || []
}

// --- Realtime ---
// Crea el canal SOLO después de tirar cualquier canal viejo con el mismo
// nombre. Sin esto, si un mount anterior no alcanzó a limpiar su canal a
// tiempo (por una navegación rápida entre clases en vivo, o un remount),
// `supabase.channel(mismoNombre)` puede devolver una instancia que el cliente
// ya marcó como suscrita, y el `.on(...)` de la nueva suscripción revienta
// con "cannot add postgres_changes callbacks... after subscribe()" — ese es
// justo el crash que tira al estudiante de vuelta a la ruta anterior.
const freshChannel = (name) => {
  supabase.getChannels()
    .filter(ch => ch.topic === 'realtime:' + name)
    .forEach(ch => supabase.removeChannel(ch))
  return supabase.channel(name)
}
// `scope`: nombre propio por consumidor. freshChannel tumba el canal que tenga el
// mismo nombre: si dos componentes siguieran la misma sesión con el mismo
// nombre, el segundo dejaría sordo al primero. En la vista guiada ya hay una
// sola escucha (useGuidedSession → prop `session` de LiveQuestionView); el
// scope sigue haciendo falta para el profesor y la página del PIN.
export const subscribeSession = (id, cb, scope = 'vista') =>
  freshChannel(`live-session-${scope}-${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'live_sessions', filter: `id=eq.${id}` },
        payload => cb(payload.new))
    .subscribe()
export const subscribeParticipants = (sessionId, cb) =>
  freshChannel('live-parts-' + sessionId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'live_participants', filter: `session_id=eq.${sessionId}` },
        () => cb())
    .subscribe()
// Antes de unirse no hay session id todavía — se escucha por curso. cb() se
// reinvoca en cualquier cambio; quien la use debe re-consultar fetchActiveSessionForCourse.
export const subscribeCourseSessions = (courseId, cb) =>
  freshChannel('live-course-' + courseId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'live_sessions', filter: `course_id=eq.${courseId}` },
        () => cb())
    .subscribe()
export const unsubscribe = (ch) => { if (ch) supabase.removeChannel(ch) }

// --- Salidas de la pestaña durante una pregunta (nov 2026) ---
// Canal de broadcast de Realtime: el estudiante avisa cuando deja la pestaña
// (o la app en el celular) con una pregunta abierta y cuando vuelve; el
// profesor escucha. No pasa por tablas ni RLS (sin migración) y no se guarda:
// solo lo ve el profesor que tiene el panel abierto en ese momento.
const focusTopic = (sessionId) => 'live-focus-' + sessionId
export const subscribeFocus = (sessionId, cb) =>
  freshChannel(focusTopic(sessionId))
    .on('broadcast', { event: 'focus' }, ({ payload }) => payload && cb(payload))
    .subscribe()
export const openFocusReporter = (sessionId) => {
  const ch = freshChannel(focusTopic(sessionId))
  let ready = false
  const queue = []
  const push = (payload) => ch.send({ type: 'broadcast', event: 'focus', payload }).catch(() => {})
  ch.subscribe(status => {
    if (status === 'SUBSCRIBED') { ready = true; queue.splice(0).forEach(push) }
  })
  return {
    send: (payload) => { if (ready) push(payload); else queue.push(payload) },
    close: () => supabase.removeChannel(ch),
  }
}

// --- Informes (nov 2026, 0090) ---
// Respuestas calificadas de una sesión (live_answers es de lectura pública:
// no trae datos personales, solo ids de participante). Para el informe del
// docente y el comparativo del estudiante con su curso.
export const fetchSessionAnswers = async (sessionId) => {
  const { data, error } = await supabase.from('live_answers')
    .select('participant_id, module_id, question_index, is_correct, evidencia, bank, componente')
    .eq('session_id', sessionId).not('is_correct', 'is', null)
  if (error) throw error
  return data || []
}
export const fetchWeeklyRanking = async (institutionId, week = null) => {
  const { data, error } = await supabase.rpc('school_weekly_ranking', { p_institution: institutionId, p_week: week })
  if (error) throw error
  return data || []
}
export const fetchSchoolReport = async (institutionId, from, to) => {
  const { data, error } = await supabase.rpc('school_live_report', { p_institution: institutionId, p_from: from, p_to: to })
  if (error) throw error
  return data || { sessions: [], items: [], students: [] }
}
// Envía a cada acudiente el informe de su hijo (Edge Function
// send-parent-reports). El servidor resuelve los correos: el cliente solo manda
// el HTML por participante; nunca elige destinatarios.
export const sendParentReports = async (sessionId, reports) => {
  const { data, error } = await supabase.functions.invoke('send-parent-reports', { body: { session_id: sessionId, reports } })
  if (error) throw error
  return data
}

// --- Presencia en la clase (nov 2026) ---
// La alerta de salida de pestaña de arriba solo cubre una pregunta abierta y
// no se entera si el estudiante CIERRA la pestaña, se va a otra parte de la app
// o pierde conexión. Con Presence de Realtime el estudiante está "en la clase"
// mientras tenga la vista abierta (en cualquier fase), y el servidor lo saca
// solo cuando su conexión se cierra: el profesor recibe la alerta aunque el
// navegador del estudiante ya no pueda mandar nada. Sin tabla ni migración.
const presenceTopic = (sessionId) => 'live-presence-' + sessionId
const presenceChannel = (sessionId, key) => {
  const name = presenceTopic(sessionId)
  supabase.getChannels().filter(ch => ch.topic === 'realtime:' + name).forEach(ch => supabase.removeChannel(ch))
  return supabase.channel(name, { config: { presence: { key } } })
}
// Estudiante: `who` = { pid, name }. `setAway(true)` al dejar la pestaña.
export const joinClassPresence = (sessionId, who) => {
  const ch = presenceChannel(sessionId, who.pid)
  let state = { ...who, away: typeof document !== 'undefined' && document.visibilityState === 'hidden' }
  let ready = false
  const track = () => { if (ready) ch.track(state).catch(() => {}) }
  ch.subscribe(status => { if (status === 'SUBSCRIBED') { ready = true; track() } })
  return {
    setAway: (away) => { if (state.away !== away) { state = { ...state, away }; track() } },
    close: () => { ch.untrack().catch(() => {}); supabase.removeChannel(ch) },
  }
}
// Profesor: cb({ [pid]: { pid, name, away } }) en cada cambio. No se registra.
// ⚠️ No usar ch.presenceState() (dic 2026): con realtime-js 2.106 el estado
// nunca suelta los registros viejos (pierden su presence_ref y el "leave" no
// los encuentra). Un estudiante que se iba seguía "en la clase" y uno que
// dejaba la pestaña seguía con su registro "presente" al lado del "fuera", así
// que el profesor no recibía NINGÚN aviso. Los eventos join/leave sí llegan
// bien: se lleva la cuenta aquí. Un cambio de estado llega como join (nuevo)
// + leave (viejo); la salida, como un leave que deja la cuenta en 0.
// Probado contra el Realtime real con dos clientes (salir, volver, cerrar, y
// profesor que abre el panel tarde).
export const watchClassPresence = (sessionId, cb) => {
  const ch = presenceChannel(sessionId, 'host')
  const live = {} // clave → { n: registros abiertos, meta: el más reciente }
  const emit = () => {
    const out = {}
    Object.values(live).forEach(({ meta: m }) => {
      if (m?.pid) out[m.pid] = { pid: m.pid, name: m.name, away: !!m.away }
    })
    cb(out)
  }
  ch.on('presence', { event: 'join' }, ({ key, newPresences }) => {
    if (key === 'host' || !newPresences?.length) return
    const cur = live[key] || { n: 0, meta: null }
    live[key] = { n: cur.n + newPresences.length, meta: newPresences[newPresences.length - 1] }
    emit()
  })
  ch.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
    const cur = live[key]
    if (!cur) return
    const n = cur.n - (leftPresences?.length || 1)
    if (n <= 0) delete live[key]; else live[key] = { ...cur, n }
    emit()
  })
  // Sin reiniciar la cuenta al reconectar: la librería manda a todos otra vez
  // como join y a los registros viejos como leave, y la cuenta queda igual.
  ch.subscribe()
  return ch
}

// Hook del estudiante: lo pone "en la clase" mientras la vista esté montada,
// marca cuándo deja la pestaña y, al volver, devuelve cuántas veces salió para
// mostrarle el aviso. También pide confirmación si intenta cerrar la pestaña.
// `active`: false cuando la clase ya terminó (deja de vigilar).
export const useClassPresence = (sessionId, who, active = true) => {
  const [returns, setReturns] = React.useState(0)
  const pid = who?.pid, name = who?.name
  React.useEffect(() => {
    if (!sessionId || !pid || !active) return
    const r = joinClassPresence(sessionId, { pid, name })
    let away = document.visibilityState === 'hidden'
    const onVis = () => {
      const hidden = document.visibilityState === 'hidden'
      r.setAway(hidden)
      if (away && !hidden) setReturns(n => n + 1)
      away = hidden
    }
    const onUnload = (e) => { e.preventDefault(); e.returnValue = '' }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('beforeunload', onUnload)
      r.close()
    }
  }, [sessionId, pid, name, active])
  return { returns, dismiss: () => setReturns(0) }
}

// --- Carga (nov 2026: salones de ~100, picos de 2.000 conectados) ---
// Red de seguridad del estudiante cuando el realtime falla. El aviso normal
// llega por realtime; este poll solo cubre una caída. Con 2.000 estudiantes,
// 7 s eran ~850 consultas/s de fondo.
export const LIVE_RESYNC_MS = 15000

// Agrupa ráfagas: corre de inmediato y, si llegan más avisos dentro de `ms`,
// una sola vez al final. Lo usa el panel del profesor, que sí escucha cada
// respuesta en vivo (una escucha por salón).
export const throttle = (fn, ms) => {
  let last = 0, timer = null
  const run = () => { last = Date.now(); timer = null; fn() }
  const call = () => {
    if (timer) return
    const wait = last + ms - Date.now()
    if (wait <= 0) run(); else timer = setTimeout(run, wait)
  }
  call.cancel = () => { clearTimeout(timer); timer = null }
  return call
}

// Paso actual de la clase: cambia al abrir, revelar o explicar una pregunta,
// al cambiar de módulo y al terminar. El ranking del estudiante se recarga
// con él (ver useStepParticipants).
export const liveStepKey = (s) => s ? `${s.status}|${s.module_id}|${s.current_index}|${s.phase}` : ''

// --- Hook: participantes de una sesión (ranking del ESTUDIANTE) ---
// ⚠️ Sin realtime a propósito. Antes cada estudiante escuchaba los cambios de
// live_participants: cada respuesta (que suma puntaje) avisaba a todo el salón
// y cada uno recargaba la lista completa. Eso crece con el cuadrado: un salón
// de 100 eran ~10.000 mensajes y ~10.000 consultas por pregunta. El estudiante
// no necesita esa precisión: mientras la pregunta está abierta su ranking va
// congelado (useFrozenParts) y al revelar ya están todos los puntajes. Así que
// se recarga cuando cambia el paso de la clase (`stepKey`), con un pequeño
// desfase al azar para que 100 estudiantes no consulten en el mismo
// milisegundo, más un poll lento (rápido en el lobby, para ver quién llega).
// No volver a suscribir al estudiante a live_participants.
export const useStepParticipants = (sessionId, stepKey, phase) => {
  const [parts, setParts] = React.useState([])
  const alive = React.useRef(true)
  const reload = React.useCallback(() => {
    if (sessionId) fetchParticipants(sessionId).then(p => { if (alive.current) setParts(p) })
  }, [sessionId])
  React.useEffect(() => {
    alive.current = true
    if (!sessionId) { setParts([]); return }
    reload()
    return () => { alive.current = false }
  }, [sessionId, reload])
  React.useEffect(() => {
    if (!sessionId || !stepKey) return
    const t = setTimeout(reload, 300 + Math.random() * 1200)
    return () => clearTimeout(t)
  }, [sessionId, stepKey, reload])
  React.useEffect(() => {
    if (!sessionId) return
    const poll = setInterval(reload, phase === 'lobby' ? 5000 : 20000)
    return () => clearInterval(poll)
  }, [sessionId, phase, reload])
  return parts
}
// Vista guiada: misma lista para la barra de puntaje y la vista de preguntas.
export const useLiveParticipants = (sessionId, session) =>
  useStepParticipants(sessionId, liveStepKey(session), session?.phase)

// --- Hook: sesión guiada del curso del estudiante ---
// Detecta si el profesor tiene una Clase en Vivo Guiada activa para
// `courseId`, expone la sesión (para el banner de invitación) y una acción
// `join()` para unirse con la identidad del estudiante logueado.
const GUIDED_JOINED_KEY = 'experia:guided-joined' // { [courseId]: { session, code } } — re-unirse tras recargar
const readJoined = () => { try { return JSON.parse(sessionStorage.getItem(GUIDED_JOINED_KEY) || '{}') } catch (_) { return {} } }
const writeJoined = (raw) => { try { sessionStorage.setItem(GUIDED_JOINED_KEY, JSON.stringify(raw)) } catch (_) {} }

export const useGuidedSession = (courseId) => {
  const [session, setSession]         = React.useState(null)
  const [participant, setParticipant] = React.useState(null)

  // `code`: el que proyecta el profesor (0091). Lanza el error del servidor
  // ("ese código es de otro curso", "ninguna clase activa"…) para que el
  // aviso lo muestre tal cual.
  const join = React.useCallback(async (code) => {
    const p = await joinLiveSessionByCode(code, courseId)
    setParticipant(p)
    writeJoined({ ...readJoined(), [courseId]: { session: p.session_id, code: String(code).replace(/\D/g, '') } })
    return p
  }, [courseId])

  React.useEffect(() => { setSession(null); setParticipant(null) }, [courseId])

  // Antes de unirse: vigila si el curso tiene ALGUNA clase activa, para
  // mostrar el aviso con la casilla del código. ⚠️ `session` aquí es solo "hay
  // clase en el curso", NO la clase del estudiante: con varios salones del
  // mismo curso puede ser la de otro profesor. Por eso ya no se bloquea la
  // ruta ni se une a nadie sin código. Tras recargar, vuelve a entrar con el
  // código que guardó la primera vez (si esa clase sigue activa). Se apaga
  // apenas hay `participant`: la sesión propia la sigue el efecto de abajo.
  React.useEffect(() => {
    if (!courseId || participant) return
    let tried = false
    const resync = () => fetchActiveSessionForCourse(courseId).then(s => {
      setSession(s)
      const saved = readJoined()[courseId]
      if (s && saved?.code && !tried) {
        tried = true
        join(saved.code).catch(() => {
          const raw = readJoined(); delete raw[courseId]; writeJoined(raw)
        })
      }
    })
    resync()
    const ch = subscribeCourseSessions(courseId, resync)
    // 20s: esto corre en TODO estudiante logueado en un curso, todo el tiempo
    // (no solo durante una clase) — es la red de seguridad del realtime, que
    // ya detecta una clase nueva al instante en el caso normal. 7s aquí era
    // gasto constante sin beneficio real para el 99% del tiempo sin clase.
    const poll = setInterval(resync, 20000)
    return () => { unsubscribe(ch); clearInterval(poll) }
  }, [courseId, participant, join])

  // Ya unido: seguir ESTA sesión por id, SIN excluir 'ended' — a diferencia de
  // fetchActiveSessionForCourse (pensado solo para el banner pre-unión), aquí
  // sí necesitamos ver el 'ended' para que GuidedClassView pinte el podio y
  // app.jsx pueda sacar al estudiante de vuelta al mapa (ver su useEffect del
  // timeout). Sin esto, la sesión desaparece (se vuelve null) apenas termina
  // y el estudiante se queda con pantalla en blanco para siempre.
  React.useEffect(() => {
    if (!participant) return
    let alive = true
    const resync = () => fetchSession(participant.session_id).then(s => { if (alive) setSession(s) })
    resync()
    // Única escucha de la sesión en la vista guiada: GuidedClassView le pasa
    // esta sesión a LiveQuestionView (prop `session`), que ya no abre su canal.
    const ch = subscribeSession(participant.session_id, setSession, 'guiada')
    const poll = setInterval(resync, LIVE_RESYNC_MS)
    const onVis = () => { if (document.visibilityState === 'visible') resync() }
    document.addEventListener('visibilitychange', onVis)
    return () => { alive = false; unsubscribe(ch); clearInterval(poll); document.removeEventListener('visibilitychange', onVis) }
  }, [participant])

  // Limpia también `session` (no solo `participant`): si quedara la sesión
  // 'ended' puesta, el aviso de clase en vivo seguiría mostrándose sobre la
  // ruta aunque GuidedClassView ya haya soltado al estudiante.
  const leave = React.useCallback(() => { setParticipant(null); setSession(null) }, [])

  return { session, isJoined: !!participant, participant, join, leave }
}

// Clases en vivo terminadas del estudiante, para repasarlas (0088): cada
// pregunta con lo que respondió, si acertó y la pregunta completa. Solo las
// vigentes según el calendario de su colegio (B → 31 mar, A → 30 jun).
export const fetchMyLiveHistory = async () => {
  const { data, error } = await supabase.rpc('live_my_history')
  if (error) throw error
  return data || []
}
