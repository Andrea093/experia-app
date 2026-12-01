import React from 'react'
import { useStore } from '../store/store.jsx'
import { useMobile } from '../components/ui.jsx'
import { fetchMyLiveHistory, fetchWeeklyRanking } from '../lib/liveClient.js'
import { aggregate, competenciaRows, componenteRows, consejosFamilia, fortalezas, pct, nivel, TIPS_GENERALES_FAMILIA, restarDias, hoyBogota } from '../lib/liveReport.js'
import { Kpi, KpiRow, CompetenciaBars, BarRow, SectionTitle, RecoList, NivelDestacado, NivelesGuia } from '../components/ReportBlocks.jsx'
// =============================================
// EXPERIA — Informe para mi familia (nov 2026). Lo ve el estudiante (y su
// acudiente, entrando con la cuenta del estudiante): cómo le ha ido en las
// clases en vivo, en qué es fuerte, qué reforzar y cómo ayudarle en casa
// antes de la Prueba Saber. Se arma con live_my_history (0088): todas sus
// clases terminadas, hasta antes de la prueba.
// =============================================

const card = { padding: '18px 20px', borderRadius: 18, background: '#fff', border: '1px solid #E5E7EB', marginBottom: 16 }

const FamilyReport = () => {
  const isMobile = useMobile()
  const user = useStore(s => s.user)
  const [list, setList] = React.useState(null)
  const [err, setErr] = React.useState(false)
  const [honor, setHonor] = React.useState(null)   // puesto la semana pasada (si quedó en el top 3)

  React.useEffect(() => {
    fetchMyLiveHistory().then(setList).catch(() => setErr(true))
    if (user?.institution_id) {
      fetchWeeklyRanking(user.institution_id, restarDias(hoyBogota(), 7))
        .then(r => { const me = r.find(x => x.student_id === user.id); if (me && me.rank <= 3) setHonor(me) })
        .catch(() => {})
    }
  }, [user?.id, user?.institution_id])

  const answers = React.useMemo(() => (list || []).flatMap(s => (s.items || []).map(i => ({
    bank: i.bank, evidencia: i.question?.evidencia, componente: i.question?.componente, correct: !!i.correct,
  }))), [list])
  const agg = React.useMemo(() => aggregate(answers), [answers])
  const ultima = list?.[0]
  const aggUltima = React.useMemo(() => aggregate((ultima?.items || []).map(i => ({
    bank: i.bank, evidencia: i.question?.evidencia, componente: i.question?.componente, correct: !!i.correct }))), [ultima])
  const nombre = (user?.name || '').split(' ')[0] || 'tu hijo(a)'
  const total = pct(agg.all.correct, agg.all.total)
  const nivelGeneral = nivel(total, agg.all.total)

  return (
    <div style={{ height: '100%', overflow: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg)' }}>
      <div style={{ maxWidth: 820, margin: '0 auto', padding: isMobile ? '16px 14px 60px' : '24px 24px 60px' }}>
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: isMobile ? 20 : 24, fontWeight: 900, color: 'var(--dark)', margin: '0 0 6px' }}>👨‍👩‍👧 Informe para mi familia</h1>
            <p style={{ fontSize: 14, color: 'var(--muted)', margin: '0 0 18px', lineHeight: 1.55 }}>
              Para mostrárselo a tu familia: cómo te ha ido en las clases en vivo y cómo pueden ayudarte a prepararte para la Prueba Saber.
            </p>
          </div>
          <button onClick={() => window.print()} style={{ padding: '8px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--white)',
            cursor: 'pointer', fontFamily: 'var(--font)', fontWeight: 700, color: 'var(--dark)' }}>🖨️ Imprimir</button>
        </div>

        {err ? <p style={{ color: 'var(--muted)' }}>No pudimos cargar tus clases. Intenta más tarde.</p>
        : list === null ? <p style={{ color: 'var(--muted)' }}>Cargando…</p>
        : !agg.all.total ? (
          <div style={{ ...card, textAlign: 'center' }}>
            <div style={{ fontSize: 40 }}>📭</div>
            <p style={{ fontSize: 15, fontWeight: 700, color: '#1A1A2E', margin: '8px 0 4px' }}>Aún no hay clases en vivo para el informe</p>
            <p style={{ fontSize: 13, color: '#6B7280', margin: 0 }}>Aparecerá cuando participes en una clase en vivo y tu profesor la finalice.</p>
          </div>
        ) : <>
          {honor && (
            <div style={{ ...card, background: 'linear-gradient(120deg,#FEF3C7,#FDE68A)', border: '1.5px solid #F59E0B' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#78350F' }}>🏅 Mención de honor</div>
              <p style={{ fontSize: 14, color: '#78350F', margin: '4px 0 0' }}>
                {nombre} quedó en el <b>puesto {honor.rank}</b> de su colegio la semana pasada, con {honor.points} puntos en las clases en vivo. ¡Felicitaciones!
              </p>
            </div>
          )}
          <div style={card}>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#1A1A2E', marginBottom: 4 }}>Así le ha ido a {nombre}</div>
            <KpiRow>
              <Kpi icon="🎮" label="Clases en vivo" value={list.length} />
              <Kpi icon="❓" label="Preguntas" value={agg.all.total} />
              <Kpi icon="🎯" label="Respuestas correctas" value={`${total}%`} color={nivelGeneral?.color} hint={nivelGeneral?.label} />
              {ultima && <Kpi icon="📅" label="Última clase" value={`${pct(aggUltima.all.correct, aggUltima.all.total) ?? 0}%`}
                hint={`${ultima.course_name || ''} · ${new Date(ultima.ended_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}`} />}
            </KpiRow>
            <NivelDestacado nivel={nivelGeneral} pct={total} quien={`Nivel de desempeño de ${nombre}`} />
            <SectionTitle>Qué significa cada nivel</SectionTitle>
            <NivelesGuia actual={nivelGeneral?.id} />
            {competenciaRows(agg).length > 0 && <>
              <SectionTitle>Por competencia (todas sus clases)</SectionTitle>
              <CompetenciaBars groups={competenciaRows(agg)} />
            </>}
            {componenteRows(agg).length > 0 && <>
              <SectionTitle>Matemáticas por componente</SectionTitle>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {componenteRows(agg).map(r => <BarRow key={r.label} label={r.label} pct={r.pct} correct={r.correct} total={r.total} nivel={r.nivel} />)}
              </div>
            </>}
            {fortalezas(agg).length > 0 && (
              <p style={{ fontSize: 14, color: '#14532D', margin: '16px 0 0' }}>🌟 <b>Sus fortalezas:</b> {fortalezas(agg).slice(0, 3).map(f => f.short).join(', ')}.</p>
            )}
          </div>

          <div style={card}>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#1A1A2E', marginBottom: 2 }}>Cómo acompañar a {nombre} antes de la prueba</div>
            <p style={{ fontSize: 13, color: '#6B7280', margin: '0 0 12px' }}>Más que estudiar con él o ella, lo que más ayuda es su apoyo y su tranquilidad:</p>
            <RecoList items={consejosFamilia(agg, 2)} />
            <SectionTitle color="#EC671A">Bienestar y confianza para toda la preparación</SectionTitle>
            <ul style={{ fontSize: 14, color: '#374151', lineHeight: 1.65, paddingLeft: 20, margin: 0 }}>
              {TIPS_GENERALES_FAMILIA.map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </div>
        </>}
      </div>
    </div>
  )
}

export default FamilyReport
