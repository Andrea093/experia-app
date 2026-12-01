import React from 'react'
import { useStore, dbModToAppMod, resolveCourseForStudent, saveActivityPref } from '../store/store.jsx'
import { supabase } from '../lib/supabaseClient.js'
import { Btn, Confetti, RichText, QuestionText, ZoomImg } from '../components/ui.jsx'
import { LessonBody } from './lesson.jsx'
import { ActivityPicker } from '../components/ActivityCard.jsx'
import { LiveSequence, LiveRanking } from '../components/LiveSequence.jsx'
import { resolveActivity, normalizeCustom, CUSTOM_ID, ACTIVITY_BANKS } from '../lib/activityBank.js'
import { CustomActivityForm } from '../components/CustomActivityForm.jsx'
import { isQuestionRound, BANK_AREAS, ROUND_LABELS, loadQuestionBank } from '../lib/questionBankMeta.js'
import { auditRounds, describeRoundProblems } from '../lib/saberGuide.js'
import { LivePassage, hintDelayMs, OptionImage, optionsLayout, Countdown } from '../components/LiveQuestionView.jsx'
import { LivePresentation, Podium, AwayIndicator } from '../components/LivePresentation.jsx'
import { QuestionMetaChips, StrategyTip } from '../components/LiveQuestionMeta.jsx'
import { sessionReport, competenciaRows, componenteRows, recomendaciones, aggregate } from '../lib/liveReport.js'
import { Kpi, KpiRow, BarRow, CompetenciaBars, SectionTitle, RecoList, NivelChip, NivelesGuia } from '../components/ReportBlocks.jsx'
import { parentEmailHtml } from '../lib/parentEmail.js'
import { optionOrder, liveSeed } from '../lib/liveShuffle.js'
import {
  createLiveSession, liveGotoModule, liveCompleteModuleForParticipants,
  liveSetPhase, liveGoto, liveEnd, saveLiveClosingNotes, saveLiveActivityChoice,
  applyLiveTimeLimit, LIVE_QUESTION_SECONDS, LIVE_TIME_OPTIONS,
  fetchSession, fetchParticipants, fetchAnswerCounts,
  subscribeSession, subscribeParticipants, unsubscribe, subscribeFocus, watchClassPresence,
  fetchSessionAnswers, sendParentReports, throttle,
} from '../lib/liveClient.js'
import { primeAudio, isMuted, toggleMute, sStart, sReveal, sPodium, sSuspense, SUSPENSE_MS } from '../lib/sound.js'
// =============================================
// EXPERIA — Clase en Vivo Guiada · Profesor (control)
// El profesor recorre TODA la ruta del curso (lección, encuesta, quiz) y los
// estudiantes conectados ven exactamente el mismo módulo, en el mismo momento.
// =============================================

const PROD_BASE = 'https://experia-app.pages.dev'
const OPT_COLORS = ['#E8732C', '#3B82F6', '#10B981', '#A855F7', '#F59E0B', '#EF4444']
const HOST_KEY = 'experia:live-host'
const TIME_KEY = 'experia:live-qsecs'      // tiempo por pregunta elegido por el profesor
const PRESENT_KEY = 'experia:live-present' // '0' = prefiere el panel; por defecto, presentación
const readLS = (k) => { try { return localStorage.getItem(k) } catch (_) { return null } }
const writeLS = (k, v) => { try { localStorage.setItem(k, v) } catch (_) {} }
// Solo los módulos habilitados: son los mismos que recibe el estudiante
// (get_course_modules_for_student filtra is_enabled), así la secuencia
// proyectada y la de cada dispositivo tienen los mismos pasos.
const enabledOnly = (rows) => (rows || []).filter(m => m.is_enabled !== false)
const TYPE_LABEL = { lesson: '📖 Lección', challenge: '🎯 Reto', evaluation: '🎯 Evaluación', final_delivery: '🏁 Entrega final' }
// Las rondas del banco (módulos 4 y 6) son un quiz por dentro, pero en la ruta
// siguen siendo un módulo: se rotulan aparte para no llamarlas "reto".
const typeLabel = (m) => (isQuestionRound(m) ? '🎮 Ronda de preguntas' : (TYPE_LABEL[m?.type] || '📄'))

// Resumen de la ronda en el lobby: cuántas preguntas, de qué asignatura y la
// frase de apertura del bloque (la guía del módulo se conservó en `content`).
const RoundIntro = ({ module, seconds }) => {
  const cd = module.challenge_data || {}
  const qs = cd.questions || []
  const area = BANK_AREAS[cd.bank]
  const frase = (module.content || []).find(s => s.title === 'Frase de apertura')?.text
  const mins = Math.round(qs.length * (seconds + 60) / 60)
  return (
    <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--orange)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        🎮 {ROUND_LABELS[cd.bankRound] || 'Ronda de preguntas'} · {area ? `${area.icon} ${area.label}` : ''}
      </div>
      <div style={{ fontSize: 15, color: 'var(--dark)', fontWeight: 700, marginBottom: 6 }}>
        {qs.length} pregunta{qs.length !== 1 ? 's' : ''} · {seconds / 60 >= 1 && seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`} por pregunta · cerca de {mins} min con la retroalimentación
      </div>
      {frase && <p style={{ fontSize: 14, color: 'var(--text-sec)', fontStyle: 'italic', margin: '0 0 10px' }}>{frase}</p>}
      <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: 0, lineHeight: 1.6 }}>
        Las preguntas aparecen una a una en la pantalla de tus estudiantes cada vez que avanzas. A un tercio del tiempo
        el tutor del curso les da una pista. Para cambiar las preguntas: Editor de Ruta → ✏️ en este módulo → Banco de preguntas.
      </p>
    </div>
  )
}

// Pista de la pregunta abierta, tal como la dará el tutor a los estudiantes.
const HostHint = ({ hint, startedAt, limit, open }) => {
  const [given, setGiven] = React.useState(false)
  React.useEffect(() => {
    setGiven(false)
    if (!open || !startedAt) return
    const wait = new Date(startedAt).getTime() + hintDelayMs(limit) - Date.now()
    if (wait <= 0) { setGiven(true); return }
    const t = setTimeout(() => setGiven(true), wait)
    return () => clearTimeout(t)
  }, [startedAt, limit, open])
  if (!hint) return null
  return (
    <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 12, background: 'var(--orange-bg)', borderLeft: '3px solid var(--orange)' }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--orange)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 3 }}>
        💡 Pista del tutor {open && (given ? '· ya la recibieron' : `· llega a los ${hintDelayMs(limit) / 1000} s`)}
      </div>
      <RichText as="p" style={{ fontSize: 14, color: 'var(--text-sec)', lineHeight: 1.55, margin: 0 }}>{hint}</RichText>
    </div>
  )
}

// Impresión del informe de cierre: igual patrón que el acta de cierre y la
// tabla de efectividad (§12/§13 de CLAUDE.md) — solo el documento sale en
// la hoja, el resto de la pantalla se oculta con `@media print`.
const LIVE_REPORT_PRINT_CSS = `
  @media print {
    body * { visibility: hidden !important; }
    #live-report-print, #live-report-print * { visibility: visible !important; }
    #live-report-print {
      position: absolute; left: 0; top: 0; width: 100%; padding: 0 24px;
      -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
    }
    .no-print { display: none !important; }
  }
`

// ---------- Informe de cierre (tras finalizar la clase) ----------
// El profesor puede generar, tras finalizar, un informe con el resultado
// final y agregar comentarios generales de la sesión. Los comentarios se
// guardan en live_sessions.closing_notes (0061); el resto del informe se
// arma con datos que ya existen (participantes/ranking) — no hay tabla nueva.
// Alertas de salida de la clase para el profesor (Presence): avisos que se
// apilan arriba a la derecha 12 s, más un recuadro fijo con quién sigue fuera.
const ClassExitAlerts = ({ alerts, fuera, onClose }) => {
  if (!alerts.length && !fuera.length) return null
  return (
    <div className="no-print" style={{ position: 'fixed', top: 14, right: 14, zIndex: 7000, width: 'min(340px, calc(100% - 28px))',
      display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none' }}>
      {alerts.map(a => (
        <div key={a.id} role="alert" style={{ pointerEvents: 'auto', display: 'flex', gap: 10, alignItems: 'flex-start', padding: '11px 13px',
          borderRadius: 14, background: a.kind === 'exit' ? '#FEE2E2' : '#FEF3C7', border: `1.5px solid ${a.kind === 'exit' ? '#EF4444' : '#F59E0B'}`,
          color: '#1A1A2E', boxShadow: '0 10px 30px rgba(0,0,0,.2)', animation: 'fadeUp .25s ease both' }}>
          <span aria-hidden="true" style={{ fontSize: 20, lineHeight: 1 }}>{a.kind === 'exit' ? '🚪' : '👀'}</span>
          <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.45 }}>
            <b>{a.name || 'Un estudiante'}</b> {a.kind === 'exit' ? 'salió de la clase.' : 'dejó la pestaña de la clase.'}
          </div>
          <button type="button" onClick={() => onClose(a.id)} aria-label="Cerrar aviso"
            style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 15, color: '#1A1A2E', padding: 2 }}>✕</button>
        </div>
      ))}
      {fuera.length > 0 && (
        <div style={{ pointerEvents: 'auto', padding: '9px 12px', borderRadius: 12, background: 'rgba(26,26,46,.92)', color: '#fff',
          fontSize: 12.5, lineHeight: 1.5, boxShadow: '0 10px 30px rgba(0,0,0,.25)' }}>
          <b>🚪 Fuera de la clase ahora ({fuera.length}):</b> {fuera.map(p => [p.nombre, p.apellido].filter(Boolean).join(' ')).join(', ')}
        </div>
      )}
    </div>
  )
}

const StudentCells = ({ st }) => (
  <>
    <td style={{ padding: '5px 4px', textAlign: 'right' }}>{st ? `${st.correct}/${st.total}` : '—'}{st?.pct != null && <span style={{ color: '#888' }}> ({st.pct}%)</span>}</td>
    <td style={{ padding: '5px 4px', textAlign: 'right' }}>{st?.answered ? <NivelChip nivel={st.nivel} /> : <span style={{ color: '#888' }}>Sin responder</span>}</td>
  </>
)

const ClosingReport = ({ session, parts, onSaved, awayLog = {}, exitLog = {} }) => {
  const hasAway = Object.keys(awayLog).length > 0
  const hasExit = Object.keys(exitLog).length > 0
  // Nov 2026: el informe se abre solo al terminar la clase (antes había que pedirlo).
  const [open, setOpen]       = React.useState(true)
  const [notes, setNotes]     = React.useState(session.closing_notes || '')
  const [answers, setAnswers] = React.useState(null)   // live_answers calificadas de la sesión
  const [ansErr, setAnsErr]   = React.useState('')
  const [mail, setMail]       = React.useState(null)   // { sending } | { result } | { error }
  React.useEffect(() => {
    if (!open) return
    let alive = true
    fetchSessionAnswers(session.id).then(a => { if (alive) setAnswers(a) })
      .catch(e => { if (alive) setAnsErr(e?.message || String(e)) })
    return () => { alive = false }
  }, [open, session.id])
  const rep = React.useMemo(() => answers ? sessionReport(answers, parts) : null, [answers, parts])
  const byStudent = React.useMemo(() => {
    const m = {}
    ;(answers || []).forEach(a => { (m[a.participant_id] ||= []).push(a) })
    return m
  }, [answers])

  // Un correo por estudiante con su informe (solo los que tienen cuenta y
  // acudiente registrado: el servidor filtra y devuelve a quién no le llegó).
  const enviarPadres = async () => {
    if (!rep) return
    const conRespuestas = rep.students.filter(s => s.answered > 0)
    if (!conRespuestas.length) { alert('Nadie respondió preguntas calificadas en esta clase.'); return }
    if (!window.confirm(`Se enviará el informe para la familia de ${conRespuestas.length} estudiante(s) al correo de su acudiente registrado. ¿Continuar?`)) return
    setMail({ sending: true })
    const fecha = new Date(session.ended_at || Date.now()).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
    const reports = conRespuestas.map(st => ({
      participant_id: st.id,
      html: parentEmailHtml({ studentName: st.name, sessionTitle: session.title, fecha, mine: aggregate(byStudent[st.id] || []),
        curso: rep.agg, puesto: parts.findIndex(p => p.id === st.id) + 1, total: parts.length }),
    }))
    try { setMail({ result: await sendParentReports(session.id, reports) }) }
    catch (e) {
      const msg = e?.message || String(e)
      setMail({ error: /not found|404|Failed to send/i.test(msg)
        ? 'El servicio de correo aún no está activo (falta publicar la función send-parent-reports en Supabase).' : msg })
    }
  }
  const [saving, setSaving]   = React.useState(false)
  const [savedAt, setSavedAt] = React.useState(null)

  const save = async () => {
    setSaving(true)
    try {
      const s = await saveLiveClosingNotes(session.id, notes)
      onSaved(s)
      setSavedAt(new Date())
    } catch (e) { alert('Error: ' + (e?.message || e)) }
    finally { setSaving(false) }
  }

  if (!open) return (
    <div style={{ textAlign: 'center', marginBottom: 20 }}>
      <Btn variant="secondary" onClick={() => setOpen(true)}>📄 Generar informe de cierre</Btn>
    </div>
  )

  const start = session.created_at ? new Date(session.created_at) : null
  const end   = session.ended_at ? new Date(session.ended_at) : null
  const fecha = (end || start)?.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) || '—'
  const rango = start && end
    ? `${start.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })} – ${end.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}`
    : null

  return (
    <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20 }}>
      <style>{LIVE_REPORT_PRINT_CSS}</style>

      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--dark)', margin: 0 }}>Informe de cierre</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn variant="secondary" size="sm" disabled={!rep || mail?.sending} onClick={enviarPadres}>
            {mail?.sending ? 'Enviando…' : '📧 Enviar informe a padres'}
          </Btn>
          <Btn variant="gradient" size="sm" onClick={() => window.print()}>🖨️ Descargar informe</Btn>
        </div>
      </div>
      {mail?.result && (
        <div className="no-print" style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 12, background: '#DCFCE7', color: '#14532D', fontSize: 13, lineHeight: 1.5 }}>
          ✅ Enviados: <b>{mail.result.sent}</b>.
          {mail.result.sin_correo?.length > 0 && <> Sin correo de acudiente registrado: {mail.result.sin_correo.join(', ')}.</>}
          {mail.result.fallidos?.length > 0 && <> No se pudo enviar a: {mail.result.fallidos.join(', ')}.</>}
        </div>
      )}
      {mail?.error && (
        <div className="no-print" style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 12, background: '#FEE2E2', color: '#7F1D1D', fontSize: 13 }}>
          No se pudo enviar: {mail.error}
        </div>
      )}

      <div id="live-report-print" style={{ background: '#fff', color: '#1a1a2e' }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: '#666', fontWeight: 700 }}>Experia by CEINFES</div>
          <h1 style={{ fontSize: 20, fontWeight: 800, margin: '8px 0 4px' }}>INFORME DE CIERRE — CLASE EN VIVO</h1>
          <div style={{ fontSize: 13, color: '#444' }}>{session.title || 'Sesión sin título'}</div>
        </div>

        <table style={{ width: '100%', fontSize: 12, marginBottom: 20, borderCollapse: 'collapse' }}>
          <tbody>
            <tr>
              <td style={{ padding: '4px 0', width: 110, color: '#666' }}>Fecha</td>
              <td style={{ padding: '4px 0', fontWeight: 600 }}>{fecha}</td>
              <td style={{ padding: '4px 0', width: 90, color: '#666' }}>Horario</td>
              <td style={{ padding: '4px 0', fontWeight: 600 }}>{rango || '—'}</td>
            </tr>
            <tr>
              <td style={{ padding: '4px 0', color: '#666' }}>Participantes</td>
              <td style={{ padding: '4px 0', fontWeight: 600 }}>{parts.length}</td>
            </tr>
          </tbody>
        </table>

        {ansErr && <p style={{ fontSize: 12, color: '#B91C1C' }}>No se pudieron cargar las respuestas: {ansErr}</p>}
        {!rep && !ansErr && <p style={{ fontSize: 12, color: '#666' }}>Calculando resultados…</p>}
        {rep && <>
          <KpiRow>
            <Kpi icon="👥" label="Participaron" value={`${rep.respondieron}/${rep.participantes}`} hint="respondieron al menos una pregunta" />
            <Kpi icon="❓" label="Preguntas" value={rep.total} hint="calificadas en la clase" />
            <Kpi icon="🎯" label="Acierto del curso" value={rep.promedio != null ? `${rep.promedio}%` : '—'} color={rep.nivelPromedio?.color} hint={rep.nivelPromedio?.label} />
            {rep.mejor && <Kpi icon="💪" label="Mejor competencia" value={`${rep.mejor.pct}%`} color="#15803D" hint={rep.mejor.short} />}
            {rep.peor && rep.peor !== rep.mejor && <Kpi icon="🛠️" label="Más baja" value={`${rep.peor.pct}%`} color="#B91C1C" hint={rep.peor.short} />}
          </KpiRow>
          {rep.respondieron > 0 && <>
            <SectionTitle>Niveles de desempeño del curso</SectionTitle>
            <NivelesGuia conteo={rep.niveles} />
          </>}
          {competenciaRows(rep.agg).length > 0 && <>
            <SectionTitle>Aciertos por competencia</SectionTitle>
            <CompetenciaBars groups={competenciaRows(rep.agg)} />
          </>}
          {componenteRows(rep.agg).length > 0 && <>
            <SectionTitle>Aciertos por componente</SectionTitle>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {componenteRows(rep.agg).map(r => <BarRow key={r.key} label={r.fullLabel} pct={r.pct} correct={r.correct} total={r.total} nivel={r.nivel} />)}
            </div>
          </>}
          <SectionTitle color="#EC671A">Recomendaciones generales para las próximas clases</SectionTitle>
          <RecoList items={recomendaciones(rep.agg, 'docente', 4)} empty="El curso está en Alto-Alto (más del 70 %) en todas las competencias evaluadas. ¡Sigan así!" />
          {rep.sinResponder > 0 && (
            <p style={{ fontSize: 12.5, color: '#92400E', margin: '10px 0 0' }}>
              ⚠️ {rep.sinResponder} estudiante(s) dejaron preguntas sin responder: revise la tabla para hacerles seguimiento.
            </p>
          )}
        </>}

        <SectionTitle color="#1a1a2e">Resultado por estudiante</SectionTitle>
        <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', marginBottom: 22 }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #1a1a2e' }}>
              <th style={{ textAlign: 'left', padding: '6px 4px', width: 30 }}>#</th>
              <th style={{ textAlign: 'left', padding: '6px 4px' }}>Nombre</th>
              <th style={{ textAlign: 'left', padding: '6px 4px', width: 100 }}>Salón</th>
              {hasAway && <th style={{ textAlign: 'right', padding: '6px 4px', width: 110 }}>Salió de la pestaña</th>}
              {hasExit && <th style={{ textAlign: 'right', padding: '6px 4px', width: 110 }}>Salió de la clase</th>}
              {rep && <th style={{ textAlign: 'right', padding: '6px 4px', width: 90 }}>Aciertos</th>}
              {rep && <th style={{ textAlign: 'right', padding: '6px 4px', width: 100 }}>Nivel de desempeño</th>}
              <th style={{ textAlign: 'right', padding: '6px 4px', width: 70 }}>Puntaje</th>
            </tr>
          </thead>
          <tbody>
            {parts.length === 0 ? (
              <tr><td colSpan={4 + (hasAway ? 1 : 0) + (hasExit ? 1 : 0) + (rep ? 2 : 0)} style={{ padding: '12px 4px', color: '#888', fontStyle: 'italic' }}>Sin participantes.</td></tr>
            ) : parts.map((p, i) => (
              <tr key={p.id} style={{ borderBottom: '1px solid #e5e5e5' }}>
                <td style={{ padding: '5px 4px', color: '#888' }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                <td style={{ padding: '5px 4px' }}>{p.nombre} {p.apellido || ''}</td>
                <td style={{ padding: '5px 4px', color: '#555' }}>{p.salon || '—'}</td>
                {hasAway && <td style={{ padding: '5px 4px', textAlign: 'right', color: awayLog[p.id] ? '#92400E' : '#888' }}>
                  {awayLog[p.id] ? `${awayLog[p.id].count} ${awayLog[p.id].count === 1 ? 'vez' : 'veces'}` : '—'}</td>}
                {hasExit && <td style={{ padding: '5px 4px', textAlign: 'right', color: exitLog[p.id] ? '#92400E' : '#888' }}>
                  {exitLog[p.id] ? [exitLog[p.id].exits && `${exitLog[p.id].exits} ${exitLog[p.id].exits === 1 ? 'salida' : 'salidas'}`,
                    exitLog[p.id].aways && `${exitLog[p.id].aways} de pestaña`].filter(Boolean).join(' · ') : '—'}</td>}
                {rep && <StudentCells st={rep.students.find(x => x.id === p.id)} />}
                <td style={{ padding: '5px 4px', textAlign: 'right', fontWeight: 700 }}>{p.score}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginBottom: 4 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#666', marginBottom: 6 }}>
            Comentarios generales de la sesión
          </div>
          <p style={{ fontSize: 12, lineHeight: 1.7, whiteSpace: 'pre-wrap', margin: 0, minHeight: 40 }}>
            {notes || '—'}
          </p>
        </div>
      </div>

      <div className="no-print" style={{ marginTop: 18 }}>
        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .8, display: 'block', marginBottom: 6 }}>
          Comentarios generales de la sesión
        </label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4}
          placeholder="Desarrollo de la clase, temas a reforzar, incidencias…"
          style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--border)',
            fontFamily: 'var(--font)', fontSize: 13, lineHeight: 1.6, resize: 'vertical', boxSizing: 'border-box' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <Btn variant="primary" size="sm" disabled={saving} onClick={save}>{saving ? 'Guardando…' : 'Guardar comentarios'}</Btn>
          {savedAt && <span style={{ fontSize: 12, color: 'var(--success)', fontWeight: 600 }}>Guardado ✓</span>}
        </div>
      </div>
    </div>
  )
}

// ---------- Actividad del banco (rompehielos / pausa activa) ----------
// En los módulos con sección `activity` (apertura = físicas o rompehielos;
// pausa activa = solo físicas) el profesor elige cuál hacer en ESTA clase.
// La elección va a live_sessions.activity_choices (los estudiantes la ven al
// instante por realtime) y se recuerda en su perfil para la próxima clase.
const ActivityChooser = ({ session, module, onSession }) => {
  const prefs   = useStore(s => s.user?.activityPrefs)
  const section = (module.content || []).find(s => s.type === 'activity')
  const choice  = session.activity_choices?.[module.id]
  const current = section ? resolveActivity(section, choice) : null
  const [open, setOpen]   = React.useState(false)
  const [creating, setCreating] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [err, setErr]     = React.useState('')

  const choose = async (id, remember = true) => {
    setSaving(true); setErr('')
    try {
      onSession(await saveLiveActivityChoice(session, module.id, id))
      if (remember) saveActivityPref(module.id, id)
      setOpen(false); setCreating(false)
    } catch (e) {
      setErr(/activity_choices/.test(e?.message || '')
        ? 'Falta aplicar la migración 0069 en Supabase para poder cambiar la actividad.'
        : 'No se pudo guardar: ' + (e?.message || e))
    } finally { setSaving(false) }
  }

  // Al llegar al módulo: si el profesor ya había elegido otra en una clase
  // anterior, se aplica sola (sin volver a guardarla en el perfil).
  const pref = prefs?.[module.id]
  React.useEffect(() => {
    if (section && !choice && pref && pref !== resolveActivity(section).id) choose(pref, false)
  }, [module.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!section || !current) return null
  const choiceCustom = choice && typeof choice === 'object' ? normalizeCustom(choice.custom) : null
  return (
    <div style={{ padding: '14px 18px', borderRadius: 14, background: 'var(--white)', border: '1.5px solid var(--orange)', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--orange)', textTransform: 'uppercase', letterSpacing: 1 }}>
            🎲 Actividad para esta clase
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--dark)', marginTop: 2 }}>
            {ACTIVITY_BANKS[current.bank]?.icon} {current.title}
            {!choice && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}> · por defecto</span>}
          </div>
        </div>
        <Btn variant="secondary" size="sm" disabled={saving} onClick={() => setOpen(o => !o)}>
          {open ? 'Cerrar' : 'Cambiar actividad'}
        </Btn>
      </div>
      {open && (
        <div style={{ marginTop: 12 }}>
          {creating ? (
            // Actividad propia SOLO para esta clase: viaja como { custom } en
            // activity_choices (no cambia la ruta). Para dejarla por defecto en
            // el módulo, se crea desde el editor de ruta.
            <CustomActivityForm initial={current.bank === 'propia' ? current : null} saveLabel="Usar en esta clase"
              onCancel={() => setCreating(false)} onSave={data => choose({ custom: data })} />
          ) : (
            <ActivityPicker scope={section.bank} value={current.id}
              custom={choiceCustom || normalizeCustom(section.custom)} onCreate={() => setCreating(true)}
              onChange={id => (id === CUSTOM_ID && choiceCustom ? setOpen(false) : choose(id))} />
          )}
          <p style={{ fontSize: 11.5, color: 'var(--subtle)', margin: '8px 0 0' }}>
            Tus estudiantes ven al instante la actividad que elijas. Se recordará para tu próxima clase.
          </p>
        </div>
      )}
      {saving && <p style={{ fontSize: 12, color: 'var(--muted)', margin: '8px 0 0' }}>Guardando…</p>}
      {err && <p style={{ fontSize: 12, color: 'var(--error)', fontWeight: 600, margin: '8px 0 0' }}>{err}</p>}
    </div>
  )
}

// ---------- Lanzador: elegir curso ----------
const Launcher = ({ onStarted }) => {
  const user = useStore(s => s.user)
  const courses = useStore(s => s.courses) || []
  const userCourses = useStore(s => s.userCourses) || []

  const allowedIds = new Set(userCourses.filter(uc => uc.user_id === user?.id && uc.is_active).map(uc => uc.course_id))
  const myCourses = courses.filter(c => c.is_active && (allowedIds.size === 0 || allowedIds.has(c.id)))

  // Colegio de ESTA clase (dic 2026). Un profesor puede dar el curso en varios
  // colegios (instructor_institutions), uno a la vez. La clase se crea sobre la
  // versión del curso de ese colegio, que es la que ven sus estudiantes: el
  // código solo los deja entrar a una clase de su misma versión (0091). Antes se
  // usaba siempre el colegio del perfil y los demás colegios no podían entrar.
  const institutions = useStore(s => s.institutions) || []
  const instructorInstitutions = useStore(s => s.instructorInstitutions) || []
  const isAdmin = user?.role === 'admin'
  const mySchools = React.useMemo(() => {
    if (isAdmin) return institutions.filter(i => i.is_active !== false)
    const assigned = instructorInstitutions.filter(ii => ii.instructor_id === user?.id)
      .map(ii => institutions.find(i => i.id === ii.institution_id)).filter(Boolean)
    if (assigned.length) return assigned
    const own = institutions.find(i => i.id === user?.institution_id)
    return own ? [own] : []
  }, [isAdmin, institutions, instructorInstitutions, user?.id, user?.institution_id])
  // Con varios colegios se elige CADA vez (no se recuerda el último): con el
  // colegio equivocado sus estudiantes no podrían entrar. Con uno solo, va ese.
  const [schoolId, setSchoolId] = React.useState('')
  React.useEffect(() => {
    if (mySchools.length === 1 && !schoolId) setSchoolId(mySchools[0].id)
  }, [mySchools]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickSchool = (id) => setSchoolId(id)
  // Sin colegio solo puede iniciar el admin (ruta base) o quien no tiene ninguno.
  const needsSchool = !isAdmin && mySchools.length > 1 && !schoolId
  const schoolName = mySchools.find(s => s.id === schoolId)?.name || null

  const [courseId, setCourseId]         = React.useState('') // lo que el profe elige en el <select>
  const [effectiveId, setEffectiveId]   = React.useState('') // fork del colegio si existe (ver abajo)
  const [moduleList, setModuleList]     = React.useState([])
  const [loading, setLoading]           = React.useState(false)
  const [busy, setBusy]                 = React.useState(false)
  const [err, setErr]                   = React.useState('')

  // Clases que este profesor dejó abiertas (dic 2026). La sesión activa solo se
  // recordaba en sessionStorage de la pestaña que la abrió: en otra pestaña, otro
  // equipo o tras cerrar sesión, la clase seguía activa (los estudiantes veían la
  // invitación) sin forma de retomarla ni de cerrarla desde la app.
  const [abiertas, setAbiertas] = React.useState([])
  const [abBusy, setAbBusy]     = React.useState(null)
  React.useEffect(() => {
    if (!user?.id) return
    let alive = true
    supabase.from('live_sessions').select('id, code, title, course_id, created_at')
      .eq('host_id', user.id).neq('status', 'ended').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) console.warn('[live] no se pudieron leer las clases abiertas:', error.message)
        if (alive) setAbiertas(data || [])
      })
    return () => { alive = false }
  }, [user?.id])

  const retomar = async (a) => {
    setAbBusy(a.id); setErr('')
    try {
      const [s, { data, error }] = await Promise.all([
        fetchSession(a.id),
        supabase.from('course_modules').select('*').eq('course_id', a.course_id).order('"order"'),
      ])
      if (error) throw error
      if (!s || s.status === 'ended') { setAbiertas(l => l.filter(x => x.id !== a.id)); return }
      try { sessionStorage.setItem(HOST_KEY, JSON.stringify({ session: s.id, courseId: a.course_id })) } catch (_) {}
      onStarted(s, a.course_id, enabledOnly(data))
    } catch (e) { setErr('No se pudo retomar la clase: ' + (e?.message || e)) }
    finally { setAbBusy(null) }
  }

  const cerrar = async (a) => {
    if (!window.confirm(`¿Finalizar la clase ${a.code}?\n\nLos estudiantes conectados verán el podio y dejará de aparecerles la invitación.`)) return
    setAbBusy(a.id); setErr('')
    const { error } = await liveEnd(a.id)
    setAbBusy(null)
    if (error) setErr('No se pudo finalizar la clase: ' + error.message)
    else setAbiertas(l => l.filter(x => x.id !== a.id))
  }

  // El editor de ruta SIEMPRE edita el fork del colegio del profesor, nunca el
  // curso base (ver InstructorRouteEditor.jsx) — así que el contenido real
  // (incluidas preguntas de simulacro agregadas después, como en Sala de Escape
  // - Matemáticas) vive ahí, no en el curso base. Si aquí se consultara
  // `course_modules` con el id base tal cual, la clase en vivo arrancaría con
  // una ruta desactualizada (menos módulos de los que el profe ve en su editor)
  // — por eso se resuelve al fork del colegio ANTES de leer la ruta, con la
  // misma función que ya usan los estudiantes para ver contenido (resolveCourseForStudent).
  React.useEffect(() => {
    if (!courseId || needsSchool) { setModuleList([]); setEffectiveId(''); return }
    let alive = true
    setLoading(true); setErr('')
    resolveCourseForStudent(courseId, schoolId || null).then(id => {
      if (!alive) return
      setEffectiveId(id)
      return supabase.from('course_modules').select('*').eq('course_id', id).order('"order"')
    }).then(res => {
      if (!alive || !res) return
      const { data, error } = res
      if (error) setErr('No se pudo cargar la ruta: ' + error.message)
      setModuleList(enabledOnly(data))
      setLoading(false)
    })
    return () => { alive = false }
  }, [courseId, schoolId, needsSchool])

  const start = async () => {
    if (!courseId || !moduleList.length || needsSchool) return
    primeAudio() // desbloquea el audio dentro del gesto de clic
    setBusy(true); setErr('')
    try {
      // ⚠️ Regla de la Guía Saber 11: se avisa aquí para no descubrirlo a mitad
      // de la clase (el servidor también lo impide al entrar a la ronda, 0084).
      if (moduleList.some(isQuestionRound)) {
        const { problems } = auditRounds(moduleList, await loadQuestionBank())
        if (problems.length) {
          setErr('No se puede iniciar: una ronda no cumple la distribución de competencias de la Guía Saber 11. Corrígela en el editor de ruta. ' + describeRoundProblems(problems))
          setBusy(false)
          return
        }
      }
      const courseName = myCourses.find(c => c.id === courseId)?.name || null
      // effectiveId (el fork), no courseId crudo — es el mismo id que usa el
      // estudiante para ver su ruta (ver useGuidedSession en app.jsx), así la
      // sesión, la ruta que lee este panel y lo que el estudiante ve coinciden.
      // El colegio va en el título para reconocerla en "clases abiertas".
      const title = [courseName, schoolName].filter(Boolean).join(' · ') || null
      const session = await createLiveSession({ courseId: effectiveId, title })
      const started = await liveGotoModule({ session: session.id, moduleId: moduleList[0].id })
      try { sessionStorage.setItem(HOST_KEY, JSON.stringify({ session: started.id, courseId: effectiveId })) } catch (_) {}
      onStarted(started, effectiveId, moduleList)
    } catch (e) { setErr(e.message || 'No se pudo crear la sesión'); setBusy(false) }
  }

  const inp = { padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--border)', fontFamily: 'var(--font)', fontSize: 14, width: '100%', boxSizing: 'border-box', background: 'var(--white)' }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 20px' }}>
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div style={{ fontSize: 40 }}>🎮</div>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--dark)', margin: '8px 0 4px' }}>Clase en Vivo Guiada</h1>
        <p style={{ fontSize: 14, color: 'var(--muted)' }}>Recorre toda la ruta del curso en vivo — tus estudiantes ven el mismo módulo que tú, a la par.</p>
      </div>

      {abiertas.length > 0 && (
        <div style={{ padding: '14px 16px', borderRadius: 14, background: 'var(--orange-bg)', border: '1px solid var(--orange)', marginBottom: 22 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--dark)', marginBottom: 4 }}>
            Tienes {abiertas.length === 1 ? 'una clase en vivo abierta' : `${abiertas.length} clases en vivo abiertas`}
          </div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 10 }}>Retómala para seguir o finalízala para cerrarla.</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {abiertas.map(a => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, background: 'var(--white)' }}>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--dark)' }}>{a.title || 'Clase en vivo'} · <span style={{ letterSpacing: 2 }}>{a.code}</span></div>
                  <div style={{ fontSize: 12, color: 'var(--subtle)' }}>Abierta {a.created_at ? new Date(a.created_at).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</div>
                </div>
                <Btn variant="secondary" disabled={!!abBusy} onClick={() => retomar(a)}>Retomar</Btn>
                <Btn variant="danger" disabled={!!abBusy} onClick={() => cerrar(a)}>{abBusy === a.id ? '…' : 'Finalizar'}</Btn>
              </div>
            ))}
          </div>
        </div>
      )}

      {(mySchools.length > 1 || isAdmin) && (
        <>
          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .8, display: 'block', marginBottom: 6 }}>🏫 Colegio de esta clase</label>
          <select value={schoolId} onChange={e => pickSchool(e.target.value)} style={{ ...inp, marginBottom: 6 }}>
            <option value="">{isAdmin ? '— Ruta base (sin colegio) —' : '— Elige el colegio —'}</option>
            {mySchools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <p style={{ fontSize: 12, color: 'var(--subtle)', margin: '0 0 18px' }}>
            Solo los estudiantes de este colegio podrán entrar con el código, y verán la ruta de su colegio.
          </p>
        </>
      )}

      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: .8, display: 'block', marginBottom: 6 }}>Curso</label>
      <select value={courseId} onChange={e => setCourseId(e.target.value)} style={{ ...inp, marginBottom: 18 }}>
        <option value="">— Elige un curso —</option>
        {myCourses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>

      {loading && <p style={{ color: 'var(--muted)', fontSize: 14 }}>Cargando ruta…</p>}
      {!loading && courseId && moduleList.length === 0 && (
        <p style={{ color: 'var(--muted)', fontSize: 14 }}>Este curso todavía no tiene módulos. Créalos en el Editor de Ruta.</p>
      )}
      {!loading && moduleList.length > 0 && (
        <div style={{ padding: '14px 16px', borderRadius: 14, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 }}>{moduleList.length} módulo(s) en la ruta</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {moduleList.map((m, i) => (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--dark)' }}>
                <span style={{ width: 20, textAlign: 'center', color: 'var(--subtle)', fontWeight: 700 }}>{i + 1}</span>
                <span>{typeLabel(m)}</span>
                <span style={{ flex: 1 }}>{m.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {err && <p style={{ fontSize: 13, color: 'var(--error)', marginBottom: 14, fontWeight: 600 }}>{err}</p>}
      <Btn variant="gradient" size="lg" full disabled={!moduleList.length || busy || loading} onClick={start}>
        {busy ? 'Creando…' : '▶ Iniciar clase en vivo'}
      </Btn>
    </div>
  )
}

// ---------- Panel de control ----------
const Control = ({ session: initial, moduleList, onExit }) => {
  const [session, setSession] = React.useState(initial)
  const [parts, setParts]     = React.useState([])
  const [counts, setCounts]   = React.useState([])
  const [muted, setMuted]     = React.useState(isMuted())
  const [busy, setBusyGoto]   = React.useState(false)
  const [qSeconds, setQSeconds] = React.useState(() => Number(readLS(TIME_KEY)) || LIVE_QUESTION_SECONDS)
  const [presenting, setPresenting] = React.useState(() => readLS(PRESENT_KEY) !== '0')
  const changeTime = (t) => { setQSeconds(t); writeLS(TIME_KEY, String(t)) }
  const openPresentation = () => {
    setPresenting(true); writeLS(PRESENT_KEY, '1')
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {})
  }
  const closePresentation = () => {
    setPresenting(false); writeLS(PRESENT_KEY, '0')
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
  }

  // Mismo tiempo para todas las preguntas del módulo (2 min por defecto): el
  // snapshot de cada módulo llega con el timeLimit propio de cada pregunta.
  // Se reaplica cada vez que entra un módulo nuevo o el profesor lo cambia.
  React.useEffect(() => {
    const qs = session.questions || []
    if (session.status === 'ended' || !qs.length) return
    if (session.time_limit_s === qSeconds && qs.every(q => Number(q.time_limit_s) === qSeconds)) return
    let alive = true
    applyLiveTimeLimit(session, qSeconds)
      .then(s => { if (alive && s) setSession(s) })
      .catch(e => console.warn('[live] no se pudo fijar el tiempo por pregunta:', e?.message || e))
    return () => { alive = false }
  }, [session.id, session.module_id, session.questions, session.time_limit_s, session.status, qSeconds]) // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    let chS, chP, alive = true
    const reload = () => fetchParticipants(session.id).then(p => { if (alive) setParts(p) })
    // Cada respuesta cambia un puntaje y avisa aquí: en un salón de 100 son 100
    // avisos en un minuto. Se agrupan para recargar la lista como máximo cada 1,5 s.
    const reloadSoon = throttle(reload, 1500)
    const resync = () => { fetchSession(session.id).then(s => s && setSession(s)); reload() }
    reload()
    chS = subscribeSession(session.id, s => setSession(s))
    chP = subscribeParticipants(session.id, reloadSoon)
    // Red de seguridad si el realtime se cae: re-sincroniza periódicamente y al volver a la pestaña
    const poll = setInterval(resync, 7000)
    const onVis = () => { if (document.visibilityState === 'visible') resync() }
    document.addEventListener('visibilitychange', onVis)
    return () => { alive = false; reloadSoon.cancel(); unsubscribe(chS); unsubscribe(chP); clearInterval(poll); document.removeEventListener('visibilitychange', onVis) }
  }, [session.id])

  // Salidas de la pestaña (broadcast, sin tabla): por estudiante, cuántas veces
  // salió con una pregunta abierta en toda la clase y en cada pregunta.
  // `awayLog[pid] = { name, count, ms, perQ: { 'módulo|índice': {count, ms, out} } }`
  const [awayLog, setAwayLog] = React.useState({})
  React.useEffect(() => {
    const ch = subscribeFocus(session.id, ({ pid, name, key, state, ms }) => {
      if (!pid || !key) return
      setAwayLog(log => {
        const cur = log[pid] || { name, count: 0, ms: 0, perQ: {} }
        const q = cur.perQ[key] || { count: 0, ms: 0, out: false }
        const back = state === 'back'
        const nq = back ? { count: q.count + 1, ms: q.ms + (Number(ms) || 0), out: false } : { ...q, out: true }
        return { ...log, [pid]: { name: name || cur.name, count: cur.count + (back ? 1 : 0), ms: cur.ms + (back ? Number(ms) || 0 : 0), perQ: { ...cur.perQ, [key]: nq } } }
      })
    })
    return () => unsubscribe(ch)
  }, [session.id])

  // Presencia en la clase (nov 2026): quién tiene la clase abierta. Alerta si un
  // estudiante SALE de la clase (cerró la pestaña, se fue a otra parte de la
  // app, perdió conexión) o deja la pestaña, en cualquier fase. Un corte breve
  // de red no alerta: la salida se confirma a los 5 s si no ha vuelto.
  // `exitLog[pid] = { name, exits, aways }` alimenta el informe de cierre.
  const [present, setPresent] = React.useState({})
  const [exitLog, setExitLog] = React.useState({})
  const [exitAlerts, setExitAlerts] = React.useState([])   // [{ id, pid, name, kind }]
  const prevPresent = React.useRef({})
  const pendingExit = React.useRef({})
  const ended = session.status === 'ended' || session.phase === 'podium'
  const endedRef = React.useRef(ended)
  endedRef.current = ended
  React.useEffect(() => {
    const alertar = (pid, name, kind) => {
      if (endedRef.current) return
      setExitLog(l => {
        const cur = l[pid] || { name, exits: 0, aways: 0 }
        return { ...l, [pid]: { ...cur, name: name || cur.name, [kind === 'exit' ? 'exits' : 'aways']: cur[kind === 'exit' ? 'exits' : 'aways'] + 1 } }
      })
      const id = `${pid}-${Date.now()}`
      setExitAlerts(a => [...a.slice(-4), { id, pid, name, kind }])
      setTimeout(() => setExitAlerts(a => a.filter(x => x.id !== id)), 12000)
      sReveal()
    }
    const ch = watchClassPresence(session.id, now => {
      const before = prevPresent.current
      Object.values(before).forEach(p => {
        if (!now[p.pid] && !pendingExit.current[p.pid]) {
          pendingExit.current[p.pid] = setTimeout(() => {
            delete pendingExit.current[p.pid]
            if (!prevPresent.current[p.pid]) alertar(p.pid, p.name, 'exit')
          }, 5000)
        }
      })
      Object.values(now).forEach(p => {
        if (pendingExit.current[p.pid]) { clearTimeout(pendingExit.current[p.pid]); delete pendingExit.current[p.pid] }
        if (p.away && before[p.pid] && !before[p.pid].away) alertar(p.pid, p.name, 'away')
      })
      prevPresent.current = now
      setPresent(now)
    })
    return () => { unsubscribe(ch); Object.values(pendingExit.current).forEach(clearTimeout); pendingExit.current = {} }
  }, [session.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Unidos a la clase que no la tienen abierta ahora (solo los de la clase
  // guiada o el PIN que ya se conectaron alguna vez en este panel).
  const fueraAhora = parts.filter(p => exitLog[p.id] && (!present[p.id] || present[p.id].away))

  // Sonidos al cambiar de fase
  const prevPhase = React.useRef(session.phase)
  React.useEffect(() => {
    if (session.phase !== prevPhase.current) {
      if (session.phase === 'question') sStart()
      else if (session.phase === 'reveal') sReveal()
      prevPhase.current = session.phase
    }
  }, [session.phase, session.current_index])

  // Redoble de expectativa antes del podio (fin de clase) y del ranking de una
  // ronda terminada; luego fanfarria. Una vez por momento. Si el profesor
  // recarga con la clase ya terminada no vuelve a sonar (arranca "visto").
  const endKey = (session.status === 'ended' || session.phase === 'podium') ? 'fin'
    : session.phase === 'round_end' ? `ronda|${session.module_id}` : null
  const suspenseDone = React.useRef(new Set(endKey ? [endKey] : []))
  const [suspense, setSuspense] = React.useState(false)
  React.useEffect(() => {
    if (!endKey || suspenseDone.current.has(endKey)) return
    suspenseDone.current.add(endKey)
    setSuspense(true)
    const ms = sSuspense() || SUSPENSE_MS
    const t = setTimeout(() => { setSuspense(false); sPodium() }, ms)
    return () => clearTimeout(t)
  }, [endKey])

  const currentIdx    = moduleList.findIndex(m => m.id === session.module_id)
  const currentModule = currentIdx >= 0 ? moduleList[currentIdx] : null
  const isLastModule  = currentIdx === moduleList.length - 1
  const isInteractive = currentModule?.type === 'challenge' && ['quiz', 'poll'].includes(currentModule?.challenge_type)
  const isPoll        = currentModule?.challenge_type === 'poll'

  const idx   = session.current_index
  const total = session.total_questions
  const phase = session.phase
  const localQ = currentModule?.challenge_data?.questions?.[idx]
  const snapQ  = (session.questions || [])[idx] || {}
  const options = localQ?.options || snapQ.options || []
  const optionImages = localQ?.optionImages || snapQ.optionImages
  const correct = isPoll ? null : (localQ ? localQ.correct : session.current_reveal?.correct)
  const hasExplanation = !isPoll && !!(localQ?.explanation || localQ?.explanationImage || session.current_reveal?.explanation)

  // Poll de la distribución de respuestas mientras la pregunta está abierta o revelada
  React.useEffect(() => {
    if (!(phase === 'question' || phase === 'reveal')) return
    let alive = true
    const load = () => fetchAnswerCounts(session.id, idx, options.length || 4, session.module_id).then(c => { if (alive) setCounts(c) })
    load(); const id = setInterval(load, 1500)
    return () => { alive = false; clearInterval(id) }
  }, [session.id, session.module_id, idx, phase, options.length])

  const answeredCount = counts.reduce((a, b) => a + b, 0)
  const awayKey = `${session.module_id}|${idx}`
  const awayNow = React.useMemo(() => Object.entries(awayLog)
    .filter(([, a]) => a.perQ[awayKey])
    .map(([pid, a]) => ({ pid, name: a.name, ...a.perQ[awayKey] }))
    .sort((x, y) => (y.out - x.out) || (y.count - x.count)), [awayLog, awayKey])

  // Ejecuta una RPC de control y muestra el error si lo hubiera (clave para depurar)
  // Las RPC de control devuelven la sesión: se aplica de inmediato (sin esperar
  // al realtime) para que un segundo clic o tecla no repita el mismo paso.
  const run = (promise) => Promise.resolve(promise)
    .then(r => {
      if (r?.error) alert('Error: ' + r.error.message)
      else if (r?.data?.id === session.id) setSession(r.data)
    })
    .catch(e => alert('Error: ' + (e?.message || e)))

  // Avanza/retrocede al módulo del índice dado en la ruta — otorga XP del
  // módulo que se deja atrás a los participantes conectados.
  const gotoModuleIdx = async (targetIdx) => {
    if (targetIdx < 0 || targetIdx >= moduleList.length || busy) return
    setBusyGoto(true)
    try {
      if (currentModule) await liveCompleteModuleForParticipants({ session: session.id, moduleId: currentModule.id })
      const s = await liveGotoModule({ session: session.id, moduleId: moduleList[targetIdx].id })
      setSession(s)
    } catch (e) { alert('Error: ' + (e?.message || e)) }
    finally { setBusyGoto(false) }
  }

  // ⚠️ Cerrar la sesión manda sobre los XP del último módulo. Antes, si la RPC
  // de XP fallaba, la excepción cortaba aquí sin aviso (nadie la atrapaba) y la
  // clase nunca se cerraba: el botón "Finalizar" parecía no hacer nada.
  const finishSession = async () => {
    let xpError = null
    if (currentModule) {
      try { await liveCompleteModuleForParticipants({ session: session.id, moduleId: currentModule.id }) }
      catch (e) { xpError = e; console.warn('[live] no se pudieron otorgar los XP del módulo:', e?.message || e) }
    }
    await run(liveEnd(session.id))
    if (xpError) alert('La clase se finalizó, pero no se pudieron registrar los XP del último módulo: ' + (xpError?.message || xpError))
  }

  // Finalizar en CUALQUIER momento, no solo al llegar al último módulo. Sin
  // esto, una clase que el profesor abandona a mitad queda activa para siempre
  // y todos los estudiantes del curso siguen viendo la invitación para unirse.
  const endNow = async () => {
    if (!window.confirm(
      '¿Finalizar la clase en vivo?\n\n'
      + 'Los estudiantes conectados verán el podio y volverán a su ruta normal, '
      + 'y dejará de aparecerles la invitación para unirse.'
    )) return
    setBusyGoto(true)
    try { await finishSession() }
    catch (e) { alert('Error: ' + (e?.message || e)) }
    finally { setBusyGoto(false) }
  }

  // Siguiente pregunta del módulo actual, o siguiente módulo / fin de clase si
  // era la última pregunta. Se llama desde reveal/explanation de cualquier
  // quiz o poll — no hay fase de tabla de posiciones: el ranking parcial se
  // muestra debajo del contenido (LiveRanking), sin detener la clase.
  const advanceQuestionOrModule = () => {
    if (idx < total - 1) return run(liveGoto(session.id, idx + 1))
    return isLastModule ? finishSession() : gotoModuleIdx(currentIdx + 1)
  }

  // Cierra SOLO la ronda, aunque falten preguntas: los estudiantes ven el ranking y
  // sus resultados, y la clase sigue con el siguiente paso de la secuencia.
  const endRound = () => {
    if (!window.confirm(
      '¿Terminar esta ronda?\n\n'
      + 'Se cierran las preguntas que faltan. Los estudiantes verán el ranking y sus resultados, '
      + 'y luego podrás seguir con el siguiente paso de la clase.'
    )) return
    return run(liveSetPhase(session.id, 'round_end'))
  }

  const Big = ({ children, ...p }) => <Btn variant="gradient" size="lg" {...p}>{children}</Btn>
  const EndRoundBtn = () => (isPoll ? null : <Btn variant="secondary" size="lg" disabled={busy} onClick={endRound}>🏁 Terminar ronda</Btn>)

  // ----- Controles según fase del módulo actual -----
  const Controls = () => {
    if (!isInteractive) {
      // Lección, entrega final u otro reto no sincrónico: solo avanzar/finalizar.
      return isLastModule
        ? <Big disabled={busy} onClick={finishSession}>Finalizar clase en vivo 🏁</Big>
        : <Big disabled={busy} onClick={() => gotoModuleIdx(currentIdx + 1)}>Siguiente módulo →</Big>
    }
    if (phase === 'lobby') return <Big disabled={total === 0} onClick={() => run(liveGoto(session.id, 0))}>Comenzar {isPoll ? 'encuesta' : isQuestionRound(currentModule) ? 'ronda' : 'quiz'} ▶</Big>
    if (phase === 'question') return (
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Big onClick={() => run(liveSetPhase(session.id, 'reveal'))}>Mostrar resultados ({answeredCount}/{parts.length})</Big>
        <EndRoundBtn />
      </div>
    )
    if (phase === 'round_end') return isLastModule
      ? <Big disabled={busy} onClick={finishSession}>Finalizar clase en vivo 🏁</Big>
      : <Big disabled={busy} onClick={() => gotoModuleIdx(currentIdx + 1)}>Siguiente módulo →</Big>
    // Sin fase de tabla de posiciones (el ranking va debajo, siempre visible):
    // de revelado/explicación se avanza directo a la siguiente pregunta o,
    // si era la última, al siguiente módulo / fin de clase.
    if (phase === 'reveal' || phase === 'explanation') {
      const label = idx < total - 1 ? 'Siguiente pregunta' : isLastModule ? 'Finalizar clase en vivo' : 'Siguiente módulo'
      return (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {phase === 'reveal' && hasExplanation && <Big onClick={() => run(liveSetPhase(session.id, 'explanation'))}>Ver explicación 💡</Big>}
          <Btn variant="primary" size="lg" disabled={busy} onClick={advanceQuestionOrModule}>{label} →</Btn>
          <EndRoundBtn />
        </div>
      )
    }
    return null
  }

  const showQuestion = isInteractive && ['question', 'reveal', 'explanation'].includes(phase)
  const showPodium   = session.status === 'ended'

  const joinUrl = `${PROD_BASE}/#/live/${session.code}`
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=0&data=${encodeURIComponent(joinUrl)}`
  const flipMute = () => setMuted(toggleMute())

  // Pantalla completa para proyectar: oculta barras del navegador y del sistema.
  const [fullscreen, setFullscreen] = React.useState(!!document.fullscreenElement)
  React.useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }

  const view = {
    currentIdx, currentModule, isInteractive, isPoll, isLastModule, phase, idx, total,
    question: { ...snapQ, ...(localQ || {}), time_limit_s: snapQ.time_limit_s },
    options, optionImages, correct, hasExplanation,
    explanation: localQ?.explanation || session.current_reveal?.explanation,
  }
  const actions = {
    gotoModule: gotoModuleIdx,
    start: () => run(liveGoto(session.id, 0)),
    reveal: () => run(liveSetPhase(session.id, 'reveal')),
    explain: () => run(liveSetPhase(session.id, 'explanation')),
    advance: advanceQuestionOrModule,
    endRound,
    finish: finishSession,
  }
  const hasActivity = currentModule?.type === 'lesson' && (currentModule.content || []).some(s => s.type === 'activity')

  // Modo presentación (por defecto): reemplaza al panel. El panel no se monta
  // debajo — su selector de actividad aplicaría dos veces la preferencia.
  const exitBox = <ClassExitAlerts alerts={exitAlerts} fuera={fueraAhora} onClose={id => setExitAlerts(a => a.filter(x => x.id !== id))} />
  if (presenting) return (
    <>
      {exitBox}
      {showPodium && <Confetti />}
      <LivePresentation session={session} moduleList={moduleList} parts={parts} counts={counts} busy={busy}
        view={view} actions={actions} qSeconds={qSeconds} onTimeChange={changeTime}
        muted={muted} onToggleMute={flipMute} onClose={closePresentation} suspense={suspense} away={awayNow}
        activityChooser={hasActivity ? <ActivityChooser key={currentModule.id} session={session} module={currentModule} onSession={setSession} /> : null} />
    </>
  )

  return (
    <div style={{ height: '100%', overflow: 'auto', background: 'var(--bg)' }}>
      {exitBox}
      {showPodium && <Confetti />}
      <div style={{ maxWidth: (currentModule?.content || []).some(s => s.type === 'slides') ? 1180 : 820, margin: '0 auto', padding: '24px 20px 60px' }}>
        {/* Cabecera: PIN + QR + participantes */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between',
          padding: '18px 22px', borderRadius: 18, background: 'var(--gradient)', color: '#fff', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, opacity: .8, textTransform: 'uppercase', letterSpacing: 1.5 }}>Código de la clase</div>
            <div style={{ fontSize: 40, fontWeight: 900, letterSpacing: 6, lineHeight: 1.1 }}>{session.code}</div>
            <div style={{ fontSize: 12, opacity: .85, marginTop: 4 }}>Tus estudiantes inician sesión y lo escriben en el aviso de su curso.</div>
          </div>
          <div style={{ background: '#fff', borderRadius: 12, padding: 8, lineHeight: 0 }}>
            <img src={qrSrc} alt="QR para entrar a la clase" width={110} height={110} style={{ display: 'block', borderRadius: 6 }} />
            <div style={{ fontSize: 10, color: '#6B7280', textAlign: 'center', marginTop: 4, fontWeight: 600 }}>Entrar con el celular</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 34, fontWeight: 900 }}>{parts.length}</div>
            <div style={{ fontSize: 12, opacity: .85, marginBottom: 8 }}>conectados</div>
            <button onClick={flipMute} title={muted ? 'Activar sonido' : 'Silenciar'}
              style={{ background: 'rgba(255,255,255,.2)', border: 'none', cursor: 'pointer', color: '#fff',
                borderRadius: 8, padding: '6px 10px', fontSize: 16, fontFamily: 'var(--font)' }}>
              {muted ? '🔇' : '🔊'}
            </button>
            <button onClick={toggleFullscreen} title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa (para proyectar)'}
              style={{ background: 'rgba(255,255,255,.2)', border: 'none', cursor: 'pointer', color: '#fff', marginLeft: 6,
                borderRadius: 8, padding: '6px 10px', fontSize: 16, fontFamily: 'var(--font)' }}>
              {fullscreen ? '🗗' : '⛶'}
            </button>
          </div>
        </div>

        {/* Modo presentación + tiempo por pregunta */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          <Btn variant="gradient" onClick={openPresentation}>🖥️ Modo presentación</Btn>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>
            ⏱ Tiempo por pregunta
            <select value={qSeconds} onChange={e => changeTime(Number(e.target.value))}
              style={{ padding: '7px 10px', borderRadius: 10, border: '1.5px solid var(--border)', fontFamily: 'var(--font)', fontSize: 13, background: 'var(--white)', color: 'var(--dark)' }}>
              {LIVE_TIME_OPTIONS.map(t => <option key={t} value={t}>{t % 60 === 0 ? `${t / 60} min` : `${Math.floor(t / 60)} min ${t % 60} s`}</option>)}
            </select>
          </label>
        </div>

        {/* Secuencia didáctica: la misma barra que ven los estudiantes. El
            profesor puede saltar a un paso con clic o moverse con las flechas. */}
        {!showPodium && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => gotoModuleIdx(currentIdx - 1)} disabled={currentIdx <= 0 || busy} title="Paso anterior"
              style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--white)', flexShrink: 0,
                cursor: currentIdx <= 0 ? 'default' : 'pointer', opacity: currentIdx <= 0 ? .4 : 1, fontSize: 16, marginBottom: 18 }}>←</button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <LiveSequence modules={moduleList} currentId={session.module_id} onSelect={gotoModuleIdx} disabled={busy} />
            </div>
            <button onClick={() => gotoModuleIdx(currentIdx + 1)} disabled={isLastModule || busy} title="Paso siguiente"
              style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--white)', flexShrink: 0,
                cursor: isLastModule ? 'default' : 'pointer', opacity: isLastModule ? .4 : 1, fontSize: 16, marginBottom: 18 }}>→</button>
          </div>
        )}

        {/* Módulo no sincrónico: lección (contenido real, igual al del estudiante) u otro reto */}
        {!showPodium && !isInteractive && (
          currentModule?.type === 'lesson' ? (
            <>
            <ActivityChooser key={currentModule.id} session={session} module={currentModule} onSession={setSession} />
            <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, padding: '8px 12px', borderRadius: 10,
                background: 'var(--orange-bg)', color: 'var(--orange)', fontSize: 12, fontWeight: 700 }}>
                📖 Vista previa — esto es lo que están leyendo tus estudiantes ahora mismo
              </div>
              <LessonBody mod={dbModToAppMod(currentModule)} activityChoice={session.activity_choices?.[currentModule.id]} />
            </div>
            </>
          ) : (
            <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20, textAlign: 'center' }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>⏭️</div>
              <p style={{ fontSize: 14, color: 'var(--muted)' }}>Este reto no es sincrónico — tus estudiantes lo resuelven por su cuenta cuando quieran. Avanza al siguiente módulo cuando quieras.</p>
            </div>
          )
        )}

        {!showPodium && isInteractive && phase === 'round_end' && (
          <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20, textAlign: 'center' }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--dark)', margin: '0 0 4px' }}>🏁 Ronda terminada</h2>
            <p style={{ fontSize: 14, color: 'var(--muted)', margin: 0 }}>Se llegó hasta la pregunta {idx + 1} de {total}. Tus estudiantes ven el ranking y sus resultados.</p>
          </div>
        )}

        {!showPodium && isInteractive && phase === 'lobby' && isQuestionRound(currentModule) && <RoundIntro module={currentModule} seconds={qSeconds} />}

        {/* Pregunta actual (vista del profe) */}
        {showQuestion && (
          <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--orange)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
              Pregunta {idx + 1} de {total} {phase !== 'question' && '· Resultados'}
            </div>
            {phase === 'question' && <Countdown startedAt={session.question_started_at} limit={snapQ.time_limit_s || qSeconds} />}
            {phase === 'question' && <AwayIndicator list={awayNow} style={{ marginBottom: 10 }} />}
            <QuestionMetaChips area={currentModule?.challenge_data?.bank} question={view.question} />
            <LivePassage passage={localQ?.passage || snapQ.passage} maxHeight="50vh" />
            {(localQ?.image || snapQ.image) && (
              <div style={{ marginBottom: 12 }}>
                <ZoomImg src={localQ?.image || snapQ.image} style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 12, background: '#fff' }} />
              </div>
            )}
            <QuestionText as="h2" style={{ fontSize: 24, fontWeight: 800, color: 'var(--dark)', marginBottom: 18, lineHeight: 1.35 }}>{localQ?.question || snapQ.question}</QuestionText>
            {(localQ?.questionAfter || snapQ.questionAfter) && <RichText as="h2" style={{ fontSize: 24, fontWeight: 800, color: 'var(--dark)', marginBottom: 18, lineHeight: 1.35 }}>{localQ?.questionAfter || snapQ.questionAfter}</RichText>}
            {phase === 'question' && (
              <HostHint hint={localQ?.hint || snapQ.hint} startedAt={session.question_started_at}
                limit={snapQ.time_limit_s || qSeconds} open />
            )}
            <div style={optionsLayout(optionImages, 10)}>
              {optionOrder(liveSeed(session, idx), options).map((i, pos) => {
                const opt = options[i]
                const isCorrect = correct === i
                const n = counts[i] || 0
                const pct = answeredCount > 0 ? Math.round((n / answeredCount) * 100) : 0
                const reveal = phase !== 'question'
                return (
                  <div key={i} style={{ position: 'relative', overflow: 'hidden', padding: '14px 16px', borderRadius: 12,
                    border: `2px solid ${reveal && isCorrect ? 'var(--success)' : 'var(--border)'}`,
                    background: 'var(--white)', display: 'flex', alignItems: 'center', gap: 12 }}>
                    {reveal && <div style={{ position: 'absolute', inset: 0, width: pct + '%', background: isCorrect ? '#DCFCE7' : 'var(--bg-alt)', transition: 'width .4s', zIndex: 0 }} />}
                    <span style={{ position: 'relative', zIndex: 1, width: 26, height: 26, borderRadius: 7, background: OPT_COLORS[pos % OPT_COLORS.length], color: '#fff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{String.fromCharCode(65 + pos)}</span>
                    <span style={{ position: 'relative', zIndex: 1, flex: 1, minWidth: 0, fontSize: 17, fontWeight: 600, color: 'var(--dark)' }}>
                      <OptionImage src={optionImages?.[i]} />
                      <RichText>{opt}</RichText>{reveal && isCorrect && ' ✓'}
                    </span>
                    {reveal && <span style={{ position: 'relative', zIndex: 1, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>{n} · {pct}%</span>}
                  </div>
                )
              })}
            </div>
            {phase === 'explanation' && (localQ?.explanation || session.current_reveal?.explanation) && (
              <div style={{ marginTop: 16, padding: '14px 16px', borderRadius: 12, background: 'var(--purple-bg)', borderLeft: '3px solid var(--purple)' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--purple)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>💡 Explicación</div>
                {/* RichText, igual que en `challenges.jsx` y en la vista del
                    estudiante: respeta los saltos de línea e interpreta
                    **negrilla** y {{#hex|color}}. Con un <p> plano, un análisis
                    estructurado se aplastaba en un bloque corrido y los
                    asteriscos salían literales — justo lo que el profesor
                    proyecta en pantalla. */}
                <RichText as="p" style={{ fontSize: 14, color: 'var(--text-sec)', lineHeight: 1.7, margin: 0 }}>{localQ?.explanation || session.current_reveal?.explanation}</RichText>
              </div>
            )}
            {/* Tip de estrategia para responder este tipo de pregunta (solo el profesor). */}
            {phase !== 'question' && !isPoll && <StrategyTip area={currentModule?.challenge_data?.bank} question={view.question} compact />}
          </div>
        )}

        {/* Ranking parcial: visible en la pantalla proyectada durante toda la
            clase, salvo mientras la pregunta está abierta (ahí la atención va
            a responder). Aparece solo cuando alguien ya sumó puntos. */}
        {!showPodium && phase !== 'question' && (
          <div style={{ marginBottom: 20, marginTop: -4 }}>
            <LiveRanking parts={parts} />
          </div>
        )}

        {/* Podio final (fin de la clase en vivo) */}
        {showPodium && (
          <div style={{ padding: '20px 24px', borderRadius: 18, background: 'var(--white)', border: '1px solid var(--border)', marginBottom: 20 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--dark)', marginBottom: 14, textAlign: 'center' }}>{suspense ? '🥁 Y los resultados son…' : '🏆 Clase finalizada'}</h2>
            {!suspense && parts.length > 0 && <Podium top={parts.slice(0, 3)} />}
            {!suspense && <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {parts.map((p, i) => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 12, background: i < 3 ? 'var(--orange-bg)' : 'var(--bg)' }}>
                  <span style={{ fontSize: 16, fontWeight: 800, minWidth: 30 }}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: 'var(--dark)' }}>{p.nombre} {p.apellido || ''}</span>
                  <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--orange)' }}>{p.score}</span>
                </div>
              ))}
              {parts.length === 0 && <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>Sin participantes.</p>}
            </div>}
          </div>
        )}

        {/* Informe de cierre: resultados + comentarios generales de la sesión */}
        {showPodium && <ClosingReport session={session} parts={parts} onSaved={setSession} awayLog={awayLog} exitLog={exitLog} />}

        {/* Controles del profesor */}
        {!showPodium && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Controls />
          </div>
        )}
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          {showPodium ? (
            <Btn variant="secondary" size="lg" onClick={() => { try { sessionStorage.removeItem(HOST_KEY) } catch (_) {} onExit() }}>Nueva clase en vivo</Btn>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <Btn variant="danger" disabled={busy} onClick={endNow}>Finalizar clase en vivo 🏁</Btn>
              <button
                onClick={() => {
                  if (!window.confirm(
                    'Vas a salir del panel SIN finalizar la clase.\n\n'
                    + 'La sesión seguirá activa y tus estudiantes seguirán viendo la invitación '
                    + 'para unirse. Úsalo solo si vas a volver en un momento.'
                  )) return
                  onExit()
                }}
                style={{ background: 'none', border: 'none', color: 'var(--subtle)', cursor: 'pointer', fontSize: 13, fontFamily: 'var(--font)' }}>
                Salir sin finalizar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const LiveHost = () => {
  const [session, setSession]       = React.useState(null)
  const [moduleList, setModuleList] = React.useState([])
  const [checked, setChecked]       = React.useState(false)

  // Reanuda una sesión activa si el profe recarga la página
  React.useEffect(() => {
    let done = false
    try {
      const raw = sessionStorage.getItem(HOST_KEY)
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved?.session && saved?.courseId) {
          Promise.all([
            fetchSession(saved.session),
            supabase.from('course_modules').select('*').eq('course_id', saved.courseId).order('"order"'),
            supabase.auth.getSession(),
          ]).then(([s, { data }, { data: auth }]) => {
            // Solo se retoma una clase de ESTA cuenta (cualquiera puede leer
            // live_sessions; controlarla, solo su host).
            if (s && s.status !== 'ended' && s.host_id === auth?.session?.user?.id) { setSession(s); setModuleList(enabledOnly(data)) }
            else { try { sessionStorage.removeItem(HOST_KEY) } catch (_) {} }
            setChecked(true)
          })
          done = true
        }
      }
    } catch (_) {}
    if (!done) setChecked(true)
  }, [])

  const exit = () => { try { sessionStorage.removeItem(HOST_KEY) } catch (_) {} setSession(null); setModuleList([]) }

  if (!checked) return null
  if (!session) return <Launcher onStarted={(s, courseId, list) => { setSession(s); setModuleList(list) }} />
  return <Control session={session} moduleList={moduleList} onExit={exit} />
}

export default LiveHost
