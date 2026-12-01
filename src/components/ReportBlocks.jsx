import React from 'react'
import { NIVELES, EN_CALIBRACION } from '../lib/liveReport.js'
// =============================================
// EXPERIA — Bloques visuales de los informes de la Clase en Vivo (nov 2026):
// indicadores, barras con nivel y marca del curso, recomendaciones. Colores
// LITERALES (no variables CSS): estos bloques también se imprimen y se copian
// al correo de los padres, donde no hay tema.
// =============================================

const INK = '#1A1A2E', MUTED = '#6B7280', LINE = '#E5E7EB'

export const NivelChip = ({ nivel }) => !nivel ? null : (
  <span style={{ display: 'inline-block', padding: '2px 9px', borderRadius: 20, fontSize: 11.5, fontWeight: 800,
    background: nivel.bg, color: nivel.color, whiteSpace: 'nowrap' }} title={nivel.descripcion}>{nivel.label}</span>
)

export const Kpi = ({ icon, value, label, hint, color = INK }) => (
  <div style={{ flex: '1 1 140px', minWidth: 130, padding: '12px 14px', borderRadius: 14, border: `1px solid ${LINE}`, background: '#fff' }}>
    <div style={{ fontSize: 12, color: MUTED, fontWeight: 700 }}>{icon} {label}</div>
    <div style={{ fontSize: 24, fontWeight: 900, color, lineHeight: 1.2, marginTop: 4 }}>{value}</div>
    {hint && <div style={{ fontSize: 11.5, color: MUTED, marginTop: 2, lineHeight: 1.35 }}>{hint}</div>}
  </div>
)
export const KpiRow = ({ children }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '6px 0 18px' }}>{children}</div>
)

// Barra de % con su nivel; `curso` dibuja la marca del promedio del curso.
export const BarRow = ({ label, sub, pct, correct, total, nivel, curso = null, cursoLabel = 'Curso' }) => (
  <div style={{ breakInside: 'avoid' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 13.5, fontWeight: 700, color: INK, lineHeight: 1.35 }}>{label}{sub && <span style={{ fontWeight: 500, color: MUTED }}> · {sub}</span>}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: INK }}>
        <b>{pct ?? '—'}%</b>
        {total != null && <span style={{ color: MUTED }}>({correct}/{total})</span>}
        <NivelChip nivel={nivel} />
      </span>
    </div>
    <div style={{ position: 'relative', height: 10, borderRadius: 6, background: '#EEF0F4' }}>
      <div style={{ height: '100%', width: `${pct || 0}%`, borderRadius: 6, background: nivel?.color || '#7B3FA0' }} />
      {curso != null && (
        <div title={`${cursoLabel}: ${curso}%`} style={{ position: 'absolute', top: -3, bottom: -3, left: `calc(${curso}% - 1.5px)`, width: 3, borderRadius: 2, background: INK }} />
      )}
    </div>
    {curso != null && <div style={{ fontSize: 11, color: MUTED, marginTop: 3 }}>▮ {cursoLabel}: {curso}%</div>}
  </div>
)

export const SectionTitle = ({ children, color = '#7B3FA0' }) => (
  <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1, color, margin: '20px 0 10px',
    paddingBottom: 6, borderBottom: `2px solid ${color}` }}>{children}</div>
)

// Grupos de competencias (de liveReport.competenciaRows / comparar).
export const CompetenciaBars = ({ groups, cursoLabel }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    {groups.map(g => (
      <React.Fragment key={g.area}>
        {groups.length > 1 && <div style={{ fontSize: 13, fontWeight: 900, color: INK, marginTop: 4 }}>{g.label}</div>}
        {g.rows.map(r => <BarRow key={r.id} label={r.label} pct={r.pct} correct={r.correct} total={r.total} nivel={r.nivel} curso={r.curso ?? null} cursoLabel={cursoLabel} />)}
      </React.Fragment>
    ))}
  </div>
)

export const RecoList = ({ items, empty = '¡Muy bien! Todas las competencias están en Alto-Alto (más del 70 %).' }) => (
  !items.length ? <p style={{ fontSize: 13.5, color: '#15803D', fontWeight: 700, margin: 0 }}>🌟 {empty}</p> : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((it, i) => (
        <div key={i} style={{ padding: '10px 12px', borderRadius: 12, background: '#FFF7ED', borderLeft: '5px solid #EC671A', breakInside: 'avoid' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 3 }}>
            <b style={{ fontSize: 13, color: INK }}>{it.titulo}</b>
            {it.pct != null && <span style={{ fontSize: 12, color: MUTED }}>{it.pct}%</span>}
            <NivelChip nivel={it.nivel} />
          </div>
          <div style={{ fontSize: 13.5, color: '#374151', lineHeight: 1.5 }}>{it.texto}</div>
        </div>
      ))}
    </div>
  )
)

// Nivel de desempeño de UNA persona, con su descriptor (estudiante y familia).
export const NivelDestacado = ({ nivel, pct = null, quien = 'Tu nivel de desempeño' }) => !nivel ? null : (
  <div style={{ padding: '12px 14px', borderRadius: 14, background: nivel.bg, border: `1.5px solid ${nivel.color}`, breakInside: 'avoid' }}>
    <div style={{ fontSize: 12, fontWeight: 800, color: nivel.color, textTransform: 'uppercase', letterSpacing: 1 }}>{quien}</div>
    <div style={{ fontSize: 22, fontWeight: 900, color: nivel.color, lineHeight: 1.25, marginTop: 2 }}>
      {nivel.label}{pct != null && <span style={{ fontSize: 14, fontWeight: 700 }}> · {pct}% de acierto</span>}
    </div>
    <div style={{ fontSize: 13.5, color: INK, lineHeight: 1.5, marginTop: 4 }}>{nivel.descripcion}</div>
  </div>
)

// Los 3 niveles con su rango y descriptor; resalta `actual` (id) y, si se pasa
// `conteo` (de liveReport.distribucionNiveles), dice cuántos estudiantes hay en cada uno.
export const NivelesGuia = ({ actual = null, conteo = null }) => {
  const filas = [...NIVELES].reverse()
  if (actual === EN_CALIBRACION.id || conteo?.some(c => c.id === EN_CALIBRACION.id && c.count)) filas.push(EN_CALIBRACION)
  const cuenta = (id) => conteo?.find(c => c.id === id)?.count ?? null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {filas.map(n => {
        const on = actual === n.id
        const c = cuenta(n.id)
        return (
          <div key={n.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 10px', borderRadius: 10, breakInside: 'avoid',
            background: on ? n.bg : '#fff', border: `${on ? 2 : 1}px solid ${on ? n.color : LINE}` }}>
            <span style={{ minWidth: 104, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <b style={{ fontSize: 13.5, color: n.color }}>{n.label}{on ? ' ◀' : ''}</b>
              <span style={{ fontSize: 11.5, color: MUTED }}>{n.rango}</span>
            </span>
            <span style={{ flex: 1, fontSize: 13, color: '#374151', lineHeight: 1.45 }}>{n.descripcion}</span>
            {c != null && <span style={{ fontSize: 13, fontWeight: 900, color: n.color, whiteSpace: 'nowrap' }}>{c} {c === 1 ? 'estudiante' : 'estudiantes'}</span>}
          </div>
        )
      })}
    </div>
  )
}
