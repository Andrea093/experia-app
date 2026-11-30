import React from 'react'
import { useStore } from '../store/store.jsx'
import { useMobile } from '../components/ui.jsx'
import { fetchWeeklyRanking } from '../lib/liveClient.js'
import { semanaLabel, hoyBogota, restarDias } from '../lib/liveReport.js'
import { useMyInstitutions, InstitutionSelect } from '../lib/useMyInstitutions.jsx'
// =============================================
// EXPERIA — Ranking semanal del colegio (nov 2026, 0090). Suma los puntos de
// la Clase en Vivo de TODAS las materias de cada estudiante en la semana
// (lunes a domingo). Los 3 primeros de la semana anterior reciben la MENCIÓN
// DE HONOR. Lo ven los estudiantes (su colegio), sus docentes y el admin.
// =============================================

const MEDAL = ['🥇', '🥈', '🥉']

const Tabla = ({ rows, meId }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    {rows.map(r => {
      const me = r.student_id === meId
      return (
        <div key={r.student_id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 12,
          background: me ? 'var(--purple-bg)' : 'var(--white)', border: `1.5px solid ${me ? 'var(--purple)' : 'var(--border)'}` }}>
          <span style={{ width: 34, textAlign: 'center', fontSize: Number(r.rank) <= 3 ? 20 : 14, fontWeight: 900, color: 'var(--muted)' }}>
            {Number(r.rank) <= 3 ? MEDAL[Number(r.rank) - 1] : r.rank}
          </span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: me ? 900 : 700, color: 'var(--dark)' }}>
            {r.name}{me && ' (tú)'}
            <span style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--muted)' }}>
              {r.classes} {Number(r.classes) === 1 ? 'clase' : 'clases'} · {r.subjects} {Number(r.subjects) === 1 ? 'materia' : 'materias'}
            </span>
          </span>
          <span style={{ fontSize: 16, fontWeight: 900, color: 'var(--orange)' }}>{Number(r.points).toLocaleString('es-CO')} pts</span>
        </div>
      )
    })}
  </div>
)

const SchoolRanking = () => {
  const isMobile = useMobile()
  const user = useStore(s => s.user)
  const list = useMyInstitutions()
  const [inst, setInst] = React.useState(() => list.length === 1 ? list[0].id : '')
  React.useEffect(() => { if (!inst && list.length === 1) setInst(list[0].id) }, [list, inst])
  const [week, setWeek] = React.useState(null)
  const [prev, setPrev] = React.useState(null)
  const [err, setErr] = React.useState('')

  React.useEffect(() => {
    if (!inst) return
    setWeek(null); setPrev(null); setErr('')
    const hoy = hoyBogota()
    Promise.all([fetchWeeklyRanking(inst, hoy), fetchWeeklyRanking(inst, restarDias(hoy, 7))])
      .then(([w, p]) => { setWeek(w); setPrev(p) })
      .catch(e => setErr(e?.message || String(e)))
  }, [inst])

  const honor = (prev || []).filter(r => Number(r.rank) <= 3)
  const lunes = week?.[0]?.week_start || null
  const lunesPrev = prev?.[0]?.week_start || null

  return (
    <div style={{ height: '100%', overflow: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg)' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: isMobile ? '16px 14px 60px' : '24px 24px 60px' }}>
        <h1 style={{ fontSize: isMobile ? 20 : 24, fontWeight: 900, color: 'var(--dark)', margin: '0 0 6px' }}>🏆 Ranking del colegio</h1>
        <p style={{ fontSize: 14, color: 'var(--muted)', margin: '0 0 16px', lineHeight: 1.55 }}>
          Puntos de las clases en vivo de todas las materias, sumados cada semana (lunes a domingo). Los tres primeros de cada semana reciben mención de honor.
        </p>
        <div style={{ marginBottom: 16 }}><InstitutionSelect list={list} value={inst} onChange={setInst} /></div>

        {!list.length ? <p style={{ color: 'var(--muted)' }}>Tu cuenta no tiene colegio asignado.</p>
        : !inst ? null
        : err ? <p style={{ color: 'var(--error)' }}>No se pudo cargar el ranking: {err}</p>
        : week === null ? <p style={{ color: 'var(--muted)' }}>Cargando…</p>
        : <>
          {honor.length > 0 && (
            <div style={{ padding: '18px 20px', borderRadius: 18, marginBottom: 18, background: 'linear-gradient(120deg,#FEF3C7,#FDE68A)', border: '1.5px solid #F59E0B' }}>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#78350F' }}>🏅 Mención de honor · semana {semanaLabel(lunesPrev)}</div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 10, marginTop: 12 }}>
                {honor.map(r => (
                  <div key={r.student_id} style={{ padding: '12px', borderRadius: 14, background: '#fff', textAlign: 'center', boxShadow: '0 4px 14px rgba(120,53,15,.12)' }}>
                    <div style={{ fontSize: 30 }}>{MEDAL[Number(r.rank) - 1]}</div>
                    <div style={{ fontSize: 15, fontWeight: 900, color: '#1A1A2E' }}>{r.name}</div>
                    <div style={{ fontSize: 13, color: '#92400E', fontWeight: 700 }}>{Number(r.points).toLocaleString('es-CO')} pts</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div style={{ fontSize: 13, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--muted)', margin: '0 0 10px' }}>
            Esta semana {lunes && `· ${semanaLabel(lunes)}`}
          </div>
          {week.length ? <Tabla rows={week} meId={user?.id} />
            : <p style={{ color: 'var(--muted)', fontSize: 14 }}>Esta semana aún no hay clases en vivo terminadas. ¡El ranking arranca con la primera!</p>}
        </>}
      </div>
    </div>
  )
}

export default SchoolRanking
