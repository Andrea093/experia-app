// =============================================
// EXPERIA — Correo del informe para la familia (nov 2026). HTML con estilos en
// línea y tablas (lo único que respetan los clientes de correo). Lo arma el
// navegador del docente y lo envía la Edge Function send-parent-reports, que
// pone el destinatario (el acudiente registrado) y el asunto.
// =============================================
import { comparar, consejosFamilia, fortalezas, nivel, NIVELES, TIPS_GENERALES_FAMILIA } from './liveReport.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const barra = (label, p, curso) => {
  const n = nivel(p)   // solo da el color de la barra
  return `<tr><td style="padding:6px 0;font-size:14px;color:#1A1A2E">${esc(label)}</td>
    <td style="padding:6px 0;width:52%">
      <div style="background:#EEF0F4;border-radius:6px;height:10px;width:100%"><div style="background:${n?.color || '#7B3FA0'};height:10px;border-radius:6px;width:${p || 0}%"></div></div>
    </td>
    <td style="padding:6px 0 6px 10px;font-size:13px;white-space:nowrap;color:#1A1A2E"><b>${p ?? '—'}%</b>${curso != null ? ` <span style="color:#6B7280">(curso ${curso}%)</span>` : ''}</td></tr>`
}

// mine / curso: agregados de liveReport.aggregate.
export const parentEmailHtml = ({ studentName, sessionTitle, fecha, mine, curso, puesto = null, total = null }) => {
  const cmp = comparar(mine, curso)
  const nv = nivel(cmp.yo, mine.all.total)
  const recos = consejosFamilia(mine, 2)
  const buenas = fortalezas(mine).slice(0, 2)
  const nombre = esc((studentName || '').split(' ')[0] || 'su hijo(a)')
  const filas = [
    ...cmp.competencias.flatMap(g => g.rows.map(r => barra(cmp.competencias.length > 1 ? `${g.label}: ${r.short}` : r.label, r.pct, r.curso))),
    ...cmp.componentes.map(r => barra(`Componente ${r.fullLabel}`, r.pct, r.curso)),
  ].join('')
  return `<div style="font-family:Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;color:#1A1A2E">
  <div style="background:linear-gradient(120deg,#7B3FA0,#B84B8A,#E87A48);padding:24px;border-radius:12px 12px 0 0;text-align:center">
    <div style="color:#fff;font-size:12px;letter-spacing:2px;text-transform:uppercase;opacity:.85">Experia · CEINFES</div>
    <div style="color:#fff;font-size:22px;font-weight:800;margin-top:6px">Informe para la familia</div>
    <div style="color:#fff;font-size:14px;opacity:.9;margin-top:4px">${esc(sessionTitle || 'Clase en vivo')} · ${esc(fecha)}</div>
  </div>
  <div style="padding:22px 24px;border:1px solid #E5E7EB;border-top:none;border-radius:0 0 12px 12px">
    <p style="font-size:15px;line-height:1.6;margin:0 0 14px">Estimada familia de <b>${esc(studentName)}</b>:</p>
    <p style="font-size:15px;line-height:1.6;margin:0 0 18px">Así le fue a ${nombre} en la clase en vivo de preparación para la Prueba Saber:</p>
    <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:6px"><tr>
      <td style="padding:12px;background:#F5F3FF;border-radius:10px;text-align:center">
        <div style="font-size:12px;color:#6B7280">Respuestas correctas</div>
        <div style="font-size:28px;font-weight:900;color:#7B3FA0">${cmp.yo ?? 0}%</div>
        <div style="font-size:12px;color:#6B7280">${mine.all.correct} de ${mine.all.total}</div>
      </td><td style="width:10px"></td>
      <td style="padding:12px;background:#F9FAFB;border-radius:10px;text-align:center">
        <div style="font-size:12px;color:#6B7280">Promedio del curso</div>
        <div style="font-size:28px;font-weight:900;color:#1A1A2E">${cmp.cursoTotal ?? 0}%</div>
        ${puesto ? `<div style="font-size:12px;color:#6B7280">Puesto ${puesto}${total ? ` de ${total}` : ''}</div>` : ''}
      </td></tr></table>
    ${nv ? `<div style="background:${nv.bg};border:1.5px solid ${nv.color};border-radius:10px;padding:12px 14px;margin:12px 0 4px">
      <div style="font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${nv.color}">Nivel de desempeño</div>
      <div style="font-size:20px;font-weight:900;color:${nv.color};margin-top:2px">${esc(nv.label)}</div>
      <div style="font-size:14px;line-height:1.5;margin-top:4px">${esc(nv.descripcion)}</div>
    </div>
    <table role="presentation" style="width:100%;border-collapse:collapse;font-size:12.5px;color:#374151;margin-bottom:4px">${[...NIVELES].reverse().map(x =>
      `<tr><td style="padding:4px 8px 4px 0;white-space:nowrap;vertical-align:top"><b style="color:${x.color}">${esc(x.label)}</b><br><span style="color:#6B7280">${esc(x.rango)}</span></td><td style="padding:4px 0;vertical-align:top">${esc(x.descripcion)}</td></tr>`).join('')}</table>` : ''}
    ${filas ? `<div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#7B3FA0;margin:18px 0 6px">Por competencia</div>
    <table role="presentation" style="width:100%;border-collapse:collapse">${filas}</table>` : ''}
    ${buenas.length ? `<p style="font-size:14px;line-height:1.6;margin:16px 0 0">🌟 <b>Lo que mejor le fue:</b> ${buenas.map(b => esc(b.short)).join(' y ')}.</p>` : ''}
    <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#EC671A;margin:22px 0 8px">Cómo acompañar a ${nombre} antes de la prueba</div>
    ${recos.map(r => `<div style="background:#FFF7ED;border-left:5px solid #EC671A;border-radius:8px;padding:10px 12px;margin-bottom:8px">
      <div style="font-size:13px;font-weight:800">${esc(r.titulo)}</div><div style="font-size:14px;line-height:1.55;margin-top:2px">${esc(r.texto)}</div></div>`).join('')}
    <ul style="font-size:14px;line-height:1.6;padding-left:20px;margin:10px 0 0">${TIPS_GENERALES_FAMILIA.slice(0, 5).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    <p style="font-size:13px;color:#6B7280;line-height:1.6;margin:20px 0 0">Puede ver el informe completo y más recomendaciones entrando con la cuenta de ${nombre} a Experia → «Informe para mi familia», con más consejos para acompañarlo.</p>
  </div>
  <p style="font-size:11px;color:#9CA3AF;text-align:center;margin:12px 0 0">Enviado por el docente desde Experia · CEINFES.</p>
</div>`
}
