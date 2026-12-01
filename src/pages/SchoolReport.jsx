import React from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { useMobile, Btn } from '../components/ui.jsx'
import { fetchSchoolReport, fetchWeeklyRanking } from '../lib/liveClient.js'
import { BANK_AREAS } from '../lib/questionBankMeta.js'
import { aggregateCounts, competenciaRows, componenteRows, recomendaciones, pct, nivel, distribucionNiveles, semanaLabel, hoyBogota, restarDias } from '../lib/liveReport.js'
import { Kpi, KpiRow, BarRow, CompetenciaBars, SectionTitle, RecoList, NivelChip, NivelesGuia } from '../components/ReportBlocks.jsx'
import { useMyInstitutions, InstitutionSelect } from '../lib/useMyInstitutions.jsx'
// =============================================
// EXPERIA — Informe general del colegio (nov 2026, 0090). Para el admin
// CEINFES y los docentes del colegio: todas las clases en vivo del rango, por
// materia, competencia y componente, los mejores estudiantes, la mención de
// honor y recomendaciones. Se imprime/descarga para entregarlo al colegio.
// Abajo: correos de los acudientes (carga por Excel y corrección a mano).
// =============================================

const card = { padding: '18px 20px', borderRadius: 18, background: '#fff', border: '1px solid #E5E7EB', marginBottom: 16 }
const inp = { padding: '8px 10px', borderRadius: 10, border: '1.5px solid var(--border)', fontFamily: 'var(--font)', fontSize: 14, color: 'var(--dark)', background: 'var(--white)' }
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// ── Correos de acudientes ───────────────────────────────────────────────────
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const col = (row, ...names) => {
  const k = Object.keys(row).find(k => names.some(n => norm(k).includes(n)))
  return k ? String(row[k] || '').trim() : ''
}

const Guardians = ({ inst }) => {
  const [students, setStudents] = React.useState(null)
  const [emails, setEmails] = React.useState({})        // student_id → { email, name }
  const [edit, setEdit] = React.useState({})
  const [msg, setMsg] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const load = React.useCallback(async () => {
    const { data: st } = await supabase.from('profiles').select('id, name, email').eq('institution_id', inst).eq('role', 'student').order('name')
    setStudents(st || [])
    const ids = (st || []).map(s => s.id)
    const out = {}
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabase.from('student_guardians').select('student_id, email, name').in('student_id', ids.slice(i, i + 200))
      ;(data || []).forEach(g => { out[g.student_id] = g })
    }
    setEmails(out)
  }, [inst])
  React.useEffect(() => { if (open) load() }, [open, load])

  const guardar = async (rows) => {
    const bad = rows.filter(r => !EMAIL.test(r.email))
    const good = rows.filter(r => EMAIL.test(r.email))
    if (good.length) {
      const { error } = await supabase.from('student_guardians').upsert(good.map(r => ({ student_id: r.student_id, email: r.email.toLowerCase(), name: r.name || null, updated_at: new Date().toISOString() })))
      if (error) throw error
    }
    return { ok: good.length, bad: bad.length }
  }

  const subirExcel = async (file) => {
    setMsg('Leyendo el archivo…')
    try {
      const XLSX = (await import('xlsx')).default || await import('xlsx')
      const wb = XLSX.read(await file.arrayBuffer())
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
      const byEmail = Object.fromEntries((students || []).map(s => [norm(s.email), s]))
      const toSave = [], noEncontrados = []
      rows.forEach(r => {
        const est = col(r, 'correo estudiante', 'email estudiante', 'estudiante')
        const acu = col(r, 'correo acudiente', 'email acudiente', 'acudiente', 'padre', 'madre')
        const nom = col(r, 'nombre acudiente', 'nombre del acudiente')
        if (!est && !acu) return
        const s = byEmail[norm(est)]
        if (!s) noEncontrados.push(est || '(vacío)')
        else toSave.push({ student_id: s.id, email: acu, name: nom })
      })
      const { ok, bad } = await guardar(toSave)
      setMsg(`✅ ${ok} correo(s) guardado(s).${bad ? ` ${bad} con correo inválido.` : ''}${noEncontrados.length ? ` No se encontraron en este colegio: ${noEncontrados.slice(0, 8).join(', ')}${noEncontrados.length > 8 ? '…' : ''}.` : ''}`)
      load()
    } catch (e) { setMsg('No se pudo cargar: ' + (e?.message || e)) }
  }

  const plantilla = async () => {
    const XLSX = (await import('xlsx')).default || await import('xlsx')
    const ws = XLSX.utils.json_to_sheet((students || []).map(s => ({
      'Nombre estudiante': s.name, 'Correo estudiante': s.email, 'Correo acudiente': emails[s.id]?.email || '', 'Nombre acudiente': emails[s.id]?.name || '' })))
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Acudientes')
    XLSX.writeFile(wb, 'acudientes.xlsx')
  }

  const sinCorreo = (students || []).filter(s => !emails[s.id]).length
  return (
    <div style={card} className="no-print">
      <button onClick={() => setOpen(o => !o)} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'var(--font)', fontSize: 15, fontWeight: 800, color: '#1A1A2E' }}>
        📧 Correos de acudientes {open ? '▴' : '▾'}
      </button>
      {open && <>
        <p style={{ fontSize: 13, color: '#6B7280', lineHeight: 1.5, margin: '6px 0 12px' }}>
          A estos correos llega el informe para la familia cuando el docente lo envía al terminar la clase. Descarga la plantilla, llénala y súbela;
          o corrige un correo aquí mismo.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
          <Btn variant="secondary" size="sm" onClick={plantilla} disabled={!students}>⬇ Plantilla con los estudiantes</Btn>
          <label style={{ ...inp, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
            ⬆ Subir Excel
            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) subirExcel(f); e.target.value = '' }} />
          </label>
          {students && <span style={{ fontSize: 12.5, color: sinCorreo ? '#B45309' : '#15803D', fontWeight: 700 }}>
            {students.length - sinCorreo} de {students.length} con correo</span>}
        </div>
        {msg && <p style={{ fontSize: 13, color: '#374151', margin: '0 0 10px' }}>{msg}</p>}
        {students === null ? <p style={{ fontSize: 13, color: '#6B7280' }}>Cargando estudiantes…</p>
        : !students.length ? <p style={{ fontSize: 13, color: '#6B7280' }}>No hay estudiantes de este colegio visibles para tu cuenta.</p>
        : (
          <div style={{ maxHeight: 380, overflow: 'auto', border: '1px solid #E5E7EB', borderRadius: 12 }}>
            {students.map(s => {
              const v = edit[s.id] ?? emails[s.id]?.email ?? ''
              const changed = edit[s.id] != null && edit[s.id] !== (emails[s.id]?.email || '')
              return (
                <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid #F3F4F6', flexWrap: 'wrap' }}>
                  <span style={{ flex: '1 1 180px', fontSize: 13.5, fontWeight: 600, color: '#1A1A2E' }}>{s.name}</span>
                  <input value={v} placeholder="correo del acudiente" onChange={e => setEdit(x => ({ ...x, [s.id]: e.target.value }))}
                    style={{ ...inp, flex: '1 1 220px', fontSize: 13, borderColor: v && !EMAIL.test(v) ? '#EF4444' : 'var(--border)' }} />
                  {changed && <Btn size="sm" variant="primary" disabled={!EMAIL.test(v)} onClick={async () => {
                    try { await guardar([{ student_id: s.id, email: v, name: emails[s.id]?.name }]); setEdit(x => { const n = { ...x }; delete n[s.id]; return n }); load() }
                    catch (e) { setMsg('No se pudo guardar: ' + (e?.message || e)) }
                  }}>Guardar</Btn>}
                </div>
              )
            })}
          </div>
        )}
      </>}
    </div>
  )
}

// ── Informe ─────────────────────────────────────────────────────────────────
const SchoolReport = () => {
  const isMobile = useMobile()
  const list = useMyInstitutions()
  const [inst, setInst] = React.useState(() => list.length === 1 ? list[0].id : '')
  React.useEffect(() => { if (!inst && list.length === 1) setInst(list[0].id) }, [list, inst])
  const [to, setTo] = React.useState(hoyBogota())
  const [from, setFrom] = React.useState(restarDias(hoyBogota(), 30))
  const [data, setData] = React.useState(null)
  const [honor, setHonor] = React.useState([])
  const [err, setErr] = React.useState('')

  React.useEffect(() => {
    if (!inst || !from || !to) return
    setData(null); setErr('')
    fetchSchoolReport(inst, from, to).then(setData).catch(e => setErr(e?.message || String(e)))
    fetchWeeklyRanking(inst, restarDias(hoyBogota(), 7)).then(r => setHonor(r.filter(x => Number(x.rank) <= 3))).catch(() => setHonor([]))
  }, [inst, from, to])

  const agg = React.useMemo(() => aggregateCounts(data?.items || []), [data])
  const nombreColegio = list.find(i => i.id === inst)?.name || ''
  const general = pct(agg.all.correct, agg.all.total)
  const materias = Object.entries(agg.materias).map(([bank, s]) => {
    const p = pct(s.correct, s.total)
    return { bank, label: BANK_AREAS[bank]?.label || 'Otras preguntas', icon: BANK_AREAS[bank]?.icon || '❓', ...s, pct: p, nivel: nivel(p, s.total) }
  }).sort((a, b) => b.total - a.total)
  // Todos los estudiantes con su nivel (orden: puntos). El % es aciertos ÷ preguntas respondidas.
  const estudiantes = (data?.students || []).map(s => { const p = pct(s.correct, s.total); return { ...s, pct: p, nivel: nivel(p, s.total) } })
  const conteoNiveles = distribucionNiveles(estudiantes.map(s => s.nivel))

  return (
    <div style={{ height: '100%', overflow: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg)' }}>
      <style>{`@media print { .no-print { display: none !important } body * { visibility: hidden } #school-report-print, #school-report-print * { visibility: visible } #school-report-print { position: absolute; left: 0; top: 0; width: 100% } }`}</style>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: isMobile ? '16px 14px 60px' : '24px 24px 60px' }}>
        <div className="no-print">
          <h1 style={{ fontSize: isMobile ? 20 : 24, fontWeight: 900, color: 'var(--dark)', margin: '0 0 6px' }}>🏫 Informe del colegio</h1>
          <p style={{ fontSize: 14, color: 'var(--muted)', margin: '0 0 14px', lineHeight: 1.55 }}>
            Resultados de todas las clases en vivo del colegio en el rango elegido. Solo cuentan los estudiantes que entran con su cuenta.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
            <InstitutionSelect list={list} value={inst} onChange={setInst} />
            <label style={{ fontSize: 13, color: 'var(--muted)' }}>Desde <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inp} /></label>
            <label style={{ fontSize: 13, color: 'var(--muted)' }}>Hasta <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inp} /></label>
            {data && <Btn variant="gradient" size="sm" onClick={() => window.print()}>🖨️ Descargar informe</Btn>}
          </div>
        </div>

        {!list.length ? <p style={{ color: 'var(--muted)' }}>Tu cuenta no tiene colegios asignados.</p>
        : !inst ? null
        : err ? <p style={{ color: 'var(--error)' }}>No se pudo cargar el informe: {err}</p>
        : !data ? <p style={{ color: 'var(--muted)' }}>Cargando…</p>
        : (
          <div id="school-report-print" style={{ ...card, color: '#1A1A2E' }}>
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <div style={{ fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: '#6B7280', fontWeight: 700 }}>Experia by CEINFES</div>
              <h2 style={{ fontSize: 20, fontWeight: 900, margin: '6px 0 2px' }}>INFORME GENERAL — CLASES EN VIVO</h2>
              <div style={{ fontSize: 14, color: '#374151' }}>{nombreColegio} · {new Date(from + 'T12:00').toLocaleDateString('es-CO')} a {new Date(to + 'T12:00').toLocaleDateString('es-CO')}</div>
            </div>
            {!data.sessions.length ? <p style={{ textAlign: 'center', color: '#6B7280' }}>No hubo clases en vivo terminadas en este rango.</p> : <>
              <KpiRow>
                <Kpi icon="🎮" label="Clases en vivo" value={data.sessions.length} />
                <Kpi icon="👥" label="Estudiantes" value={data.students.length} />
                <Kpi icon="❓" label="Respuestas" value={agg.all.total.toLocaleString('es-CO')} />
                <Kpi icon="🎯" label="Acierto general" value={general != null ? `${general}%` : '—'} color={nivel(general)?.color} hint={nivel(general)?.label} />
              </KpiRow>

              {estudiantes.some(s => s.nivel) && <>
                <SectionTitle>Niveles de desempeño de los estudiantes</SectionTitle>
                <NivelesGuia conteo={conteoNiveles} />
              </>}

              {materias.length > 0 && <>
                <SectionTitle>Por materia</SectionTitle>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {materias.map(m => <BarRow key={m.bank} label={`${m.icon} ${m.label}`} pct={m.pct} correct={m.correct} total={m.total} nivel={m.nivel} />)}
                </div>
              </>}
              {competenciaRows(agg).length > 0 && <>
                <SectionTitle>Por competencia</SectionTitle>
                <CompetenciaBars groups={competenciaRows(agg)} />
              </>}
              {componenteRows(agg).length > 0 && <>
                <SectionTitle>Matemáticas por componente</SectionTitle>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {componenteRows(agg).map(r => <BarRow key={r.label} label={r.label} pct={r.pct} correct={r.correct} total={r.total} nivel={r.nivel} />)}
                </div>
              </>}

              <SectionTitle color="#EC671A">Recomendaciones para el colegio</SectionTitle>
              <RecoList items={recomendaciones(agg, 'docente', 5)} empty="El colegio está en Alto-Alto (más del 70 %) en todas las competencias evaluadas." />

              {honor.length > 0 && <>
                <SectionTitle color="#B45309">🏅 Mención de honor · semana {semanaLabel(honor[0].week_start)}</SectionTitle>
                <p style={{ fontSize: 14, margin: 0 }}>{honor.map(h => `${['🥇', '🥈', '🥉'][Number(h.rank) - 1]} ${h.name} (${Number(h.points).toLocaleString('es-CO')} pts)`).join(' · ')}</p>
              </>}

              <SectionTitle color="#1A1A2E">Nivel de desempeño de cada estudiante</SectionTitle>
              <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <thead><tr style={{ borderBottom: '2px solid #1A1A2E' }}>
                  <th style={{ textAlign: 'left', padding: '6px 4px' }}>#</th><th style={{ textAlign: 'left', padding: '6px 4px' }}>Estudiante</th>
                  <th style={{ textAlign: 'right', padding: '6px 4px' }}>Clases</th><th style={{ textAlign: 'right', padding: '6px 4px' }}>Aciertos</th>
                  <th style={{ textAlign: 'right', padding: '6px 4px' }}>Nivel de desempeño</th><th style={{ textAlign: 'right', padding: '6px 4px' }}>Puntos</th>
                </tr></thead>
                <tbody>{estudiantes.map((s, i) => {
                  const p = s.pct
                  return <tr key={i} style={{ borderBottom: '1px solid #E5E7EB' }}>
                    <td style={{ padding: '5px 4px', color: '#6B7280' }}>{i + 1}</td><td style={{ padding: '5px 4px' }}>{s.name}</td>
                    <td style={{ padding: '5px 4px', textAlign: 'right' }}>{s.classes}</td>
                    <td style={{ padding: '5px 4px', textAlign: 'right' }}>{s.correct}/{s.total}{p != null && <span style={{ color: '#6B7280' }}> ({p}%)</span>}</td>
                    <td style={{ padding: '5px 4px', textAlign: 'right' }}><NivelChip nivel={s.nivel} /></td>
                    <td style={{ padding: '5px 4px', textAlign: 'right', fontWeight: 800 }}>{Number(s.points).toLocaleString('es-CO')}</td>
                  </tr>
                })}</tbody>
              </table>

              <SectionTitle color="#6B7280">Clases incluidas</SectionTitle>
              <ul style={{ fontSize: 12.5, color: '#374151', lineHeight: 1.6, paddingLeft: 18, margin: 0 }}>
                {data.sessions.map(s => <li key={s.id}>{new Date(s.ended_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · {s.course_name || s.title || 'Clase'} · {s.participants} estudiantes</li>)}
              </ul>
            </>}
          </div>
        )}
        {inst && <Guardians inst={inst} />}
      </div>
    </div>
  )
}

export default SchoolReport
