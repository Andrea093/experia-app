// Prueba de la lógica pura de los informes (src/lib/liveReport.js y
// parentEmail.js), sin base de datos: agregados por competencia y componente,
// informe de la sesión, comparativo estudiante vs. curso, recomendaciones y
// el HTML del correo para la familia.
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const L = await import(pathToFileURL(path.join(ROOT, 'src/lib/liveReport.js')).href)
const { parentEmailHtml } = await import(pathToFileURL(path.join(ROOT, 'src/lib/parentEmail.js')).href)
let fallos = 0
const esperar = (n, real, esp) => {
  const [a, b] = [JSON.stringify(real), JSON.stringify(esp)]
  if (a === b) console.log(`  OK    ${n} = ${a}`); else { fallos++; console.log(`  FALLO ${n}: esperado ${b}, obtenido ${a}`) }
}

const M = 'mod-1'
const r = (pid, idx, ok, evidencia, componente) => ({ participant_id: pid, module_id: M, question_index: idx, is_correct: ok, bank: 'matematicas', evidencia, componente })
const answers = [
  r('ana', 0, true, '1.1', 'Geometría'), r('ana', 1, true, '2.3', 'Estadística'), r('ana', 2, false, '3.1', 'Geometría'),
  r('beto', 0, false, '1.1', 'Geometría'), r('beto', 1, false, '2.3', 'Estadística'),
]
const parts = [{ id: 'ana', nombre: 'Ana', score: 1800 }, { id: 'beto', nombre: 'Beto', score: 0 }, { id: 'cami', nombre: 'Cami', score: 0 }]

const rep = L.sessionReport(answers, parts)
esperar('preguntas de la sesión', rep.total, 3)
esperar('participaron', [rep.respondieron, rep.participantes], [2, 3])
esperar('Ana 2/3 = 67 %, solo 3 ítems → en calibración', ['ana'].map(id => { const s = rep.students.find(x => x.id === id); return [s.correct, s.total, s.pct, s.nivel.id] })[0], [2, 3, 67, 'calibracion'])
esperar('distribución de niveles del curso', rep.niveles.map(n => [n.id, n.count]), [['alto-alto', 0], ['alto-medio', 0], ['alto-bajo', 0], ['calibracion', 2]])
esperar('Cami sin responder', rep.students.find(x => x.id === 'cami').answered, 0)
esperar('acierto del curso (2 de 5 respuestas)', rep.promedio, 40)
esperar('sin responder todo (Beto 2/3, Cami 0/3)', rep.sinResponder, 2)
const comps = L.competenciaRows(rep.agg)[0].rows.map(x => [x.id, x.correct, x.total])
esperar('por competencia en orden de la guía', comps, [['interpretacion', 1, 2], ['formulacion', 1, 2], ['argumentacion', 0, 1]])
esperar('por componente', L.componenteRows(rep.agg).map(x => [x.label, x.pct]), [['Estadística', 50], ['Geometría', 33]])
const recos = L.recomendaciones(rep.agg, 'docente', 3)
esperar('recomendaciones: lo más débil primero', recos[0].titulo, 'Matemáticas · Argumentación')
esperar('recomendaciones del componente', recos.some(x => x.titulo === 'Componente: Geometría'), true)

const mine = L.aggregate(answers.filter(a => a.participant_id === 'ana'))
const cmp = L.comparar(mine, rep.agg)
esperar('comparativo total', [cmp.yo, cmp.cursoTotal], [67, 40])
esperar('comparativo por competencia lleva el del curso', cmp.competencias[0].rows.map(x => [x.id, x.pct, x.curso]),
  [['interpretacion', 100, 50], ['formulacion', 100, 50], ['argumentacion', 0, 0]])
esperar('todo bien → sin recomendaciones', L.recomendaciones(L.aggregate([r('x', 0, true, '1.1')]), 'estudiante').length, 0)
esperar('familia: le va bien → mensaje de confianza', L.consejosFamilia(L.aggregate([r('x', 0, true, '1.1')]))[0].titulo.startsWith('Va muy bien'), true)
const flojo = L.aggregate([r('x', 0, true, '1.1'), r('x', 1, true, '1.1'), r('x', 2, false, '3.1')])
esperar('familia: área difícil → acompañamiento, sin contenido', L.consejosFamilia(flojo).map(c => c.titulo), ['Va avanzando: celebre cada paso', 'Si Matemáticas le genera frustración'])
esperar('familia: le cuesta → un solo mensaje de apoyo', L.consejosFamilia(L.aggregate([r('x', 0, false, '1.1')])).map(c => c.titulo), ['Le está costando: hoy necesita sobre todo su apoyo'])
esperar('ningún consejo de contenido para la familia', JSON.stringify(L.RECOMENDACIONES).includes('familia'), false)

const html = parentEmailHtml({ studentName: 'Ana <script>', sessionTitle: 'Mate', fecha: '30 de noviembre', mine, curso: rep.agg, puesto: 1, total: 3 })
esperar('correo escapa el nombre', html.includes('<script>'), false)
esperar('correo trae el acompañamiento para la familia', html.includes('Cómo acompañar'), true)
esperar('correo trae el comparativo', html.includes('curso 50%'), true)

// Niveles de desempeño (documento CEINFES): cortes 40 / 70 y mínimo 6 ítems.
esperar('niveles: cortes', [0, 40, 41, 70, 71, 100].map(p => L.nivel(p, 10).id),
  ['alto-bajo', 'alto-bajo', 'alto-medio', 'alto-medio', 'alto-alto', 'alto-alto'])
esperar('niveles: 5 ítems → en calibración, 6 → nivel', [L.nivel(100, 5).id, L.nivel(100, 6).id], ['calibracion', 'alto-alto'])
esperar('niveles: sin n no aplica la salvaguarda (promedio de curso)', L.nivel(55).id, 'alto-medio')
esperar('niveles: cada uno con descriptor', L.NIVELES.every(n => n.descripcion && n.rango), true)
esperar('fortaleza = más de 70 %', L.fortalezas(L.aggregate([...Array(10)].map((_, i) => r('x', i, i < 7, '1.1')))).length, 0)
esperar('correo trae el nivel y su descriptor', html.includes('Nivel de desempeño') && html.includes('En calibración') && html.includes('Domina parcialmente'), true)

// Componentes por área (dic 2026: Lectura y Sociales también los traen): no se mezclan.
const mezcla = L.componenteRows(L.aggregate([r('x', 0, true, '1.1', 'Geometría'), { participant_id: 'x', module_id: 'm2', question_index: 0, is_correct: false, bank: 'lectura', evidencia: '1.1', componente: 'Dimensión valorativa' }]))
esperar('componentes de dos áreas, con el área en la etiqueta', mezcla.map(x => x.fullLabel), ['Lectura crítica: Dimensión valorativa', 'Matemáticas: Geometría'])
esperar('una sola área: sin prefijo', L.componenteRows(rep.agg).map(x => x.fullLabel), ['Estadística', 'Geometría'])

const counts = L.aggregateCounts([{ bank: 'matematicas', evidencia: '1.1', componente: 'Geometría', total: 10, correct: 7 }, { bank: 'lectura', evidencia: '1.1', total: 4, correct: 1 }])
esperar('informe del colegio: por materia', Object.keys(counts.materias), ['matematicas', 'lectura'])
esperar('informe del colegio: total', [counts.all.total, counts.all.correct], [14, 8])
esperar('semana legible', typeof L.semanaLabel('2026-11-30'), 'string')

console.log(`\n=== RESULTADO: ${fallos === 0 ? 'TODO OK' : fallos + ' FALLO(S)'} ===`)
process.exit(fallos === 0 ? 0 : 1)
