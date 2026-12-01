// =============================================
// EXPERIA — Informes de la Clase en Vivo (nov 2026): docente (sesión),
// estudiante (los suyos vs. el curso), familia (acompañamiento emocional) y colegio.
// Funciones PURAS (sin React ni Supabase) + los TEXTOS de recomendaciones y tips.
//
// ⚠️ Los textos (RECOMENDACIONES, TIPS_COMPONENTE, CONSEJOS_FAMILIA, TIPS_GENERALES_FAMILIA) son una
// propuesta editorial A REVISAR por el equipo académico: consejos pedagógicos
// generales por competencia, NO contenido sacado de la Guía del Icfes (§14: la
// guía solo pone reglas). Cambiarlos aquí cambia todos los informes y correos.
//
// Una "respuesta" es una fila de live_answers calificada (is_correct no nulo):
// { participant_id, module_id, question_index, is_correct, evidencia, bank, componente }.
// La competencia sale de evidencia + bank con saberGuide (no se guarda).
// =============================================
import { SABER_GUIDES, evidenceInfo } from './saberGuide.js'

// ── Niveles de desempeño (documento "Niveles de Desempeño", CEINFES, dic 2026) ──
// Los ítems son siempre de complejidad media-alta: por eso el primer término es
// constante ("Alto") y el segundo dice qué tan bien los domina el estudiante.
// % de desempeño = correctos ÷ presentados × 100. Con menos de 6 ítems el nivel
// se muestra "En calibración" (no se asigna todavía).
// ⚠️ Los cortes (40 % / 70 %) y el mínimo de 6 ítems son propuesta inicial a
// validar con el equipo pedagógico (lo dice el mismo documento).
export const MIN_ITEMS_NIVEL = 6
export const NIVELES = [
  { id: 'alto-bajo', label: 'Alto-Bajo', rango: '0 % – 40 %', color: '#B91C1C', bg: '#FEE2E2',
    descripcion: 'No domina ítems de nivel medio-alto. Necesita guía experta directa antes de intentar de nuevo.' },
  { id: 'alto-medio', label: 'Alto-Medio', rango: '41 % – 70 %', color: '#B45309', bg: '#FEF3C7',
    descripcion: 'Domina parcialmente. Resuelve con apoyo (pistas) o falla en el tramo superior de complejidad.' },
  { id: 'alto-alto', label: 'Alto-Alto', rango: '71 % – 100 %', color: '#15803D', bg: '#DCFCE7',
    descripcion: 'Domina los ítems. Resuelve de forma autónoma incluso en el tramo más exigente.' },
]
export const EN_CALIBRACION = { id: 'calibracion', label: 'En calibración', rango: `Menos de ${MIN_ITEMS_NIVEL} ítems`, color: '#6B7280', bg: '#F3F4F6',
  descripcion: `Todavía no hay suficientes ítems (mínimo ${MIN_ITEMS_NIVEL}) para asignar un nivel con confianza.` }

// `n` = ítems presentados; si se omite, no se aplica la salvaguarda (promedios de curso).
export const nivel = (pct, n = null) => pct == null ? null
  : n != null && n < MIN_ITEMS_NIVEL ? EN_CALIBRACION
  : pct <= 40 ? NIVELES[0] : pct <= 70 ? NIVELES[1] : NIVELES[2]

// Cuántos estudiantes hay en cada nivel (incluye "En calibración"); ignora a quien no tiene nivel.
export const distribucionNiveles = (niveles) => {
  const out = [...NIVELES].reverse().concat(EN_CALIBRACION).map(n => ({ ...n, count: 0 }))
  niveles.filter(Boolean).forEach(n => { const o = out.find(x => x.id === n.id); if (o) o.count++ })
  return out
}

export const pct = (correct, total) => total ? Math.round((correct / total) * 100) : null

// ── Textos por competencia ──────────────────────────────────────────────────
// docente: qué hacer en las próximas clases · estudiante: qué practicar.
// La familia NO recibe consejos de contenido sino de acompañamiento emocional
// (CONSEJOS_FAMILIA, más abajo): así lo pidió el equipo (nov 2026).
const CIENCIAS = {
  uso: {
    docente: 'Retome los conceptos base con ejemplos cotidianos y pida a los estudiantes que relacionen cada fenómeno con el concepto que lo explica antes de resolver.',
    estudiante: 'Repasa los conceptos clave y explica con tus palabras un ejemplo de la vida diaria para cada uno.',
  },
  explicacion: {
    docente: 'Trabaje el "por qué": que cada respuesta venga con una explicación causa–efecto y que comparen explicaciones correctas e incorrectas de un mismo fenómeno.',
    estudiante: 'Cuando respondas, pregúntate siempre "¿por qué pasa esto?" y escribe la causa y el efecto.',
  },
  indagacion: {
    docente: 'Proponga mini-experimentos y lectura de tablas y gráficas: identificar variables, formular hipótesis y sacar conclusiones a partir de datos.',
    estudiante: 'Practica leer tablas y gráficas: identifica qué se midió, qué cambió y qué conclusión se puede sacar.',
  },
}
export const RECOMENDACIONES = {
  matematicas: {
    interpretacion: {
      docente: 'Dedique tiempo a leer tablas, gráficas y esquemas antes de calcular: que los estudiantes describan qué información hay y la pasen de una representación a otra.',
      estudiante: 'Antes de operar, lee con calma la tabla o la gráfica: ¿qué muestra cada eje o columna? Intenta pasar la información a otra forma (tabla ↔ gráfica).',
    },
    formulacion: {
      docente: 'Modele la resolución paso a paso: identificar datos, plantear la operación o ecuación, resolver y verificar. Practique problemas de varios pasos en contexto.',
      estudiante: 'Resuelve paso a paso: escribe los datos, decide qué operación necesitas, resuelve y comprueba si el resultado tiene sentido.',
    },
    argumentacion: {
      docente: 'Pida justificar: que validen o refuten afirmaciones y procedimientos, y que expliquen por qué una opción es incorrecta, no solo cuál es la correcta.',
      estudiante: 'No te quedes con la respuesta: explica por qué es correcta y por qué las otras opciones no lo son.',
    },
  },
  lectura: {
    local: {
      docente: 'Trabaje la comprensión literal: vocabulario en contexto, quién hace qué y relación entre oraciones cercanas. Use preguntas de localización en el texto.',
      estudiante: 'Lee con atención cada párrafo y subraya las palabras clave; si no conoces una palabra, deduce su sentido por el contexto.',
    },
    global: {
      docente: 'Practique la estructura del texto: idea principal, función de cada párrafo y conectores. Que construyan esquemas o resúmenes del texto completo.',
      estudiante: 'Al terminar de leer, escribe en una frase la idea principal y piensa para qué sirve cada párrafo.',
    },
    reflexion: {
      docente: 'Fomente la lectura crítica: intención del autor, argumentos, supuestos y contraste con otras fuentes. Discuta textos de opinión y publicidad.',
      estudiante: 'Pregúntate qué quiere lograr el autor, si sus argumentos son sólidos y si estás de acuerdo; busca la opinión detrás de los datos.',
    },
  },
  sociales: {
    social: {
      docente: 'Relacione conceptos de historia, geografía, economía y Constitución con situaciones actuales; refuerce derechos, deberes y mecanismos de participación.',
      estudiante: 'Repasa los conceptos clave (derechos, instituciones, mecanismos de participación) y relaciónalos con una noticia actual.',
    },
    perspectivas: {
      docente: 'Analice un mismo problema desde varios actores: qué piensa cada uno, qué intereses tiene y por qué. Use casos y fuentes con posturas distintas.',
      estudiante: 'Ante un problema, ponte en el lugar de cada persona involucrada: ¿qué piensa y por qué?',
    },
    reflexivo: {
      docente: 'Trabaje causas y consecuencias de decisiones y políticas: que identifiquen efectos en distintas dimensiones (social, económica, ambiental).',
      estudiante: 'Piensa en las consecuencias: ¿qué pasaría si se toma esta decisión? ¿a quién afecta y cómo?',
    },
  },
  biologia: CIENCIAS, quimica: CIENCIAS, fisica: CIENCIAS,
}

// Matemáticas: componentes de la rejilla CEINFES.
export const TIPS_COMPONENTE = {
  'Geometría': {
    docente: 'Refuerce medidas, áreas y volúmenes con objetos reales y figuras dibujadas; insista en las unidades y sus conversiones.',
    estudiante: 'Dibuja la figura, anota las medidas con sus unidades y repasa las fórmulas de área y volumen.',
  },
  'Estadística': {
    docente: 'Practique lectura e interpretación de gráficas, promedios y probabilidad con datos reales del grupo.',
    estudiante: 'Practica calcular promedios y leer gráficas; en probabilidad, cuenta primero todos los casos posibles.',
  },
  'Álgebra y cálculo': {
    docente: 'Trabaje el paso del enunciado a la expresión algebraica y la resolución de ecuaciones; use funciones con contextos (costos, crecimiento).',
    estudiante: 'Traduce el problema a una ecuación: ¿cuál es la incógnita? Resuélvela y reemplaza para comprobar.',
  },
}

// ── Familia: acompañamiento emocional (no contenido) ────────────────────────
// Un mensaje principal según cómo le va en general y, si un área le cuesta,
// cómo acompañarlo en ella sin presionar. `{nombre}` y `{area}` se reemplazan.
export const CONSEJOS_FAMILIA = {
  'alto-alto': {
    titulo: 'Va muy bien: ayúdele a mantener la calma y la confianza',
    texto: 'Reconozca su esfuerzo con palabras concretas ("vi lo juicioso que has sido"). Evite cargarle expectativas extra: a quien le va bien también le pesa la presión. Recuérdele que lo importante es disfrutar el proceso y llegar tranquilo.',
  },
  'alto-medio': {
    titulo: 'Va avanzando: celebre cada paso',
    texto: 'Fíjese en lo que ha mejorado, no solo en lo que falta. Pregúntele cómo se siente con la preparación y escúchelo sin juzgar. Frases como "vas por buen camino" o "confío en ti" le dan más impulso que una comparación.',
  },
  'alto-bajo': {
    titulo: 'Le está costando: hoy necesita sobre todo su apoyo',
    texto: 'Es normal sentirse frustrado al principio. Evite regaños o comparaciones con hermanos o compañeros; dígale que equivocarse es parte de aprender y que usted está con él o ella. Un ambiente tranquilo en casa le ayuda más que la presión.',
  },
  area: {
    titulo: 'Si {area} le genera frustración',
    texto: 'Cuando hable de {area}, valide lo que siente ("entiendo que te parezca difícil") antes de animarlo. Celebre los pequeños logros en esa área y evite frases como "es que tú no sirves para eso": la confianza se construye con paciencia.',
  },
}

// Consejos para la familia según los resultados (máximo `max`).
export const consejosFamilia = (agg, max = 2) => {
  const general = pct(agg.all.correct, agg.all.total)
  if (general == null) return []
  const items = [{ ...CONSEJOS_FAMILIA[nivel(general).id], nivel: nivel(general) }]
  const debil = competenciaRows(agg).map(g => ({ area: g.label, rows: g.rows.filter(r => r.pct <= 40) }))
    .filter(g => g.rows.length).sort((a, b) => Math.min(...a.rows.map(r => r.pct)) - Math.min(...b.rows.map(r => r.pct)))[0]
  if (debil && nivel(general).id !== 'alto-bajo') {
    items.push({ titulo: CONSEJOS_FAMILIA.area.titulo.replace('{area}', debil.area),
      texto: CONSEJOS_FAMILIA.area.texto.replaceAll('{area}', debil.area) })
  }
  return items.slice(0, max)
}

// Para toda la preparación: bienestar, hábitos y manejo de los nervios.
export const TIPS_GENERALES_FAMILIA = [
  'Pregúntele cómo se siente con la prueba y escúchelo sin juzgar: nombrar los nervios ya los hace más pequeños.',
  'Valore el esfuerzo y no solo el resultado. Un "estoy orgulloso de lo que has trabajado" vale más que cualquier recompensa.',
  'Evite comparaciones con hermanos, primos o compañeros: cada uno tiene su propio ritmo.',
  'Cuide el descanso: dormir bien, comer a horas y moverse un poco ayudan a concentrarse y a manejar la ansiedad.',
  'Acompañe sin presionar: un espacio tranquilo en casa y una rutina estable le dan seguridad.',
  'Si lo ve muy ansioso, respiren juntos despacio unos minutos y recuérdele que una prueba no define quién es.',
  'La noche anterior: nada de estudiar hasta tarde; mejor un rato en familia, dormir temprano y dejar listo lo necesario.',
  'El día de la prueba: un buen desayuno, palabras de ánimo al despedirse y la certeza de que usted confía en él o ella.',
]

// ── Agregación ──────────────────────────────────────────────────────────────
const slot = () => ({ correct: 0, total: 0 })
const add = (s, ok) => { s.total++; if (ok) s.correct++ }

// Respuestas → aciertos por área/competencia y por componente.
export const aggregate = (answers = []) => {
  const comps = {}, componentes = {}, other = slot(), all = slot()
  for (const a of answers) {
    if (a.is_correct == null && a.correct == null) continue
    const ok = a.is_correct ?? a.correct
    add(all, ok)
    const info = evidenceInfo(a.bank, a.evidencia)
    if (info) add(((comps[a.bank] ||= {})[info.competencia.id] ||= slot()), ok)
    else add(other, ok)
    if (a.componente) add((componentes[`${a.bank || ''}|${a.componente}`] ||= slot()), ok)
  }
  return { all, comps, componentes, other }
}

// Igual que aggregate, pero con filas ya contadas (school_live_report):
// { bank, evidencia, componente, total, correct }. Además, totales por materia.
export const aggregateCounts = (items = []) => {
  const comps = {}, componentes = {}, other = slot(), all = slot(), materias = {}
  const sum = (s, it) => { s.total += Number(it.total) || 0; s.correct += Number(it.correct) || 0 }
  for (const it of items) {
    sum(all, it)
    sum((materias[it.bank || 'otra'] ||= slot()), it)
    const info = evidenceInfo(it.bank, it.evidencia)
    sum(info ? ((comps[it.bank] ||= {})[info.competencia.id] ||= slot()) : other, it)
    if (it.componente) sum((componentes[`${it.bank || ''}|${it.componente}`] ||= slot()), it)
  }
  return { all, comps, componentes, other, materias }
}

// Agregado → filas ordenadas como en la guía, con % y nivel.
export const competenciaRows = (agg) => Object.keys(agg.comps).filter(a => SABER_GUIDES[a]).map(area => ({
  area, label: SABER_GUIDES[area].label,
  rows: SABER_GUIDES[area].competencias.filter(c => agg.comps[area][c.id]).map(c => {
    const s = agg.comps[area][c.id]
    const p = pct(s.correct, s.total)
    return { area, id: c.id, label: c.label, short: c.short, ...s, pct: p, nivel: nivel(p, s.total) }
  }),
}))
// Componentes de la rejilla CEINFES, por área (Matemáticas, Lectura y Sociales
// los traen desde dic 2026). La clave es "área|componente": dos áreas no se
// mezclan. `fullLabel` antepone el área solo si hay más de una.
export const componenteRows = (agg) => {
  const rows = Object.entries(agg.componentes).map(([key, s]) => {
    const [area, label] = key.includes('|') ? key.split('|') : ['', key]
    const p = pct(s.correct, s.total)
    return { key, area, areaLabel: SABER_GUIDES[area]?.label || '', label, ...s, pct: p, nivel: nivel(p, s.total) }
  }).sort((a, b) => a.areaLabel.localeCompare(b.areaLabel) || a.label.localeCompare(b.label))
  const varias = new Set(rows.map(r => r.area)).size > 1
  return rows.map(r => ({ ...r, fullLabel: varias && r.areaLabel ? `${r.areaLabel}: ${r.label}` : r.label }))
}

// Recomendaciones de contenido para 'docente' | 'estudiante' (la familia usa consejosFamilia):
// primero lo más débil (70 % o menos: Alto-Medio o Alto-Bajo), máximo `max`. Si todo va bien, lo dice.
export const recomendaciones = (agg, audiencia, max = 3) => {
  const items = []
  competenciaRows(agg).forEach(g => g.rows.forEach(r => {
    const t = RECOMENDACIONES[r.area]?.[r.id]?.[audiencia]
    if (t && r.pct <= 70) items.push({ pct: r.pct, titulo: `${g.label} · ${r.short}`, texto: t, nivel: r.nivel })
  }))
  componenteRows(agg).forEach(r => {
    const t = TIPS_COMPONENTE[r.label]?.[audiencia]
    if (t && r.pct <= 70) items.push({ pct: r.pct, titulo: `Componente: ${r.label}`, texto: t, nivel: r.nivel })
  })
  return items.sort((a, b) => a.pct - b.pct).slice(0, max)
}

// Fortalezas (> 70 %, Alto-Alto), de mayor a menor.
export const fortalezas = (agg) => competenciaRows(agg).flatMap(g => g.rows.map(r => ({ ...r, area: g.label })))
  .filter(r => r.pct > 70).sort((a, b) => b.pct - a.pct)

// ── Informe de una sesión (docente) ─────────────────────────────────────────
// answers: filas de live_answers de la sesión; parts: participantes (ranking).
export const sessionReport = (answers = [], parts = []) => {
  const graded = answers.filter(a => a.is_correct != null)
  const preguntas = new Set(graded.map(a => `${a.module_id}|${a.question_index}`))
  const total = preguntas.size
  const byPart = {}
  graded.forEach(a => add((byPart[a.participant_id] ||= slot()), a.is_correct))
  const students = parts.map(p => {
    const s = byPart[p.id] || slot()
    const pc = pct(s.correct, total)
    return { id: p.id, name: [p.nombre, p.apellido].filter(Boolean).join(' '), salon: p.salon, score: p.score,
      answered: s.total, correct: s.correct, total, pct: pc, nivel: nivel(pc, total) }
  })
  const conRespuestas = students.filter(s => s.answered > 0)
  const agg = aggregate(graded)
  // Acierto del curso = aciertos / respuestas: la misma vara con la que se
  // compara cada estudiante (liveReport.comparar) y el informe del colegio.
  const promedio = pct(agg.all.correct, agg.all.total)
  const filas = competenciaRows(agg).flatMap(g => g.rows)
  const mejor = [...filas].sort((a, b) => b.pct - a.pct)[0] || null
  const peor = [...filas].sort((a, b) => a.pct - b.pct)[0] || null
  return {
    total, participantes: parts.length, respondieron: conRespuestas.length, promedio, nivelPromedio: nivel(promedio),
    agg, students, mejor, peor,
    niveles: distribucionNiveles(students.filter(x => x.answered > 0).map(x => x.nivel)),
    sinResponder: students.filter(s => s.total && s.answered < s.total).length,
  }
}

// ── Estudiante vs. curso ────────────────────────────────────────────────────
// Une las filas del estudiante con las del curso por competencia/componente.
export const comparar = (mine, curso) => {
  const cursoComp = Object.fromEntries(competenciaRows(curso).flatMap(g => g.rows).map(r => [`${r.area}|${r.id}`, r.pct]))
  const cursoCpt = Object.fromEntries(componenteRows(curso).map(r => [r.key, r.pct]))
  return {
    competencias: competenciaRows(mine).map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, curso: cursoComp[`${r.area}|${r.id}`] ?? null })) })),
    componentes: componenteRows(mine).map(r => ({ ...r, curso: cursoCpt[r.key] ?? null })),
    yo: pct(mine.all.correct, mine.all.total), cursoTotal: pct(curso.all.correct, curso.all.total),
  }
}

// Semana (lunes) en formato legible: "24 nov – 30 nov".
export const semanaLabel = (lunesISO) => {
  if (!lunesISO) return ''
  const d = new Date(lunesISO + 'T12:00:00')
  const f = (x) => x.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
  const fin = new Date(d); fin.setDate(d.getDate() + 6)
  return `${f(d)} – ${f(fin)}`
}
export const hoyBogota = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)
export const restarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10) }
