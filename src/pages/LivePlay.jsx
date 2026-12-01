import React from 'react'
import { Btn } from '../components/ui.jsx'
import { useStore, nav } from '../store/store.jsx'
import { savePendingCode } from '../lib/liveClient.js'

// =============================================
// EXPERIA — Clase en Vivo · entrada por enlace o QR (#/live/<código>)
//
// ⚠️ Desde dic 2026 (0088) todo estudiante entra con SU CUENTA: ya no hay
// participantes anónimos (nombre/correo/salón escritos a mano). Esta página
// solo recibe el código del enlace o QR que proyecta el profesor, lo guarda y
// lleva al estudiante a iniciar sesión o, si ya la tiene, a su curso. Allí el
// aviso de clase en vivo (GuidedSessionBanner) lo usa y lo hace entrar solo.
// La clase la sigue en la vista guiada (GuidedClassView), con su avatar,
// su ruta y su progreso.
// =============================================

const codeFromHash = () => {
  const m = window.location.hash.match(/#\/live\/?([0-9]+)?/)
  return m && m[1] ? m[1] : ''
}

const Center = ({ children }) => (
  <div style={{ height: '100vh', overflowY: 'auto', WebkitOverflowScrolling: 'touch', background: 'var(--bg, #F9FAFB)' }}>
    <div style={{ minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px', fontFamily: 'var(--font)', boxSizing: 'border-box' }}>
      <div style={{ width: '100%', maxWidth: 420, margin: 'auto' }}>{children}</div>
    </div>
  </div>
)

const LivePlay = () => {
  const isLoggedIn = useStore(s => s.isLoggedIn)
  const [code, setCode] = React.useState(codeFromHash())
  const [err, setErr] = React.useState('')

  const go = React.useCallback((c) => {
    const clean = String(c || '').replace(/\D/g, '')
    if (clean.length < 4) { setErr('Escribe el código que proyecta tu profesor'); return }
    savePendingCode(clean)
    nav(isLoggedIn ? 'map' : 'login')
  }, [isLoggedIn])

  // Con sesión y código en el enlace: directo al curso, sin pasos de más.
  React.useEffect(() => {
    const c = codeFromHash()
    if (isLoggedIn && c) go(c)
  }, [isLoggedIn, go])

  const inp = { padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', fontFamily: 'var(--font)',
    outline: 'none', width: '100%', boxSizing: 'border-box', background: 'var(--white)',
    textAlign: 'center', fontSize: 28, letterSpacing: 8, fontWeight: 800 }

  return (
    <Center>
      <form onSubmit={e => { e.preventDefault(); go(code) }}
        style={{ background: 'var(--white)', borderRadius: 20, padding: '28px 24px', boxShadow: 'var(--sh-lg)', border: '1px solid var(--border)' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div style={{ fontSize: 40 }}>🎮</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--dark)', margin: '8px 0 4px' }}>Clase en vivo</h1>
          <p style={{ fontSize: 14, color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
            {isLoggedIn
              ? 'Escribe el código que proyecta tu profesor para entrar a tu clase.'
              : 'Para entrar a la clase necesitas iniciar sesión con tu cuenta de Experia.'}
          </p>
        </div>
        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', display: 'block', marginBottom: 5 }}>Código de la clase</label>
        <input value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr('') }}
          inputMode="numeric" autoComplete="off" placeholder="------" aria-label="Código de la clase" style={inp} />
        {err && <p role="alert" style={{ fontSize: 13, color: 'var(--error)', margin: '10px 0 0', fontWeight: 600 }}>{err}</p>}
        <div style={{ marginTop: 18 }}>
          {/* Sin onClick: el botón envía el formulario (también con Enter). */}
          <Btn variant="gradient" size="lg" full>
            {isLoggedIn ? 'Entrar a la clase 🚀' : 'Iniciar sesión y entrar'}
          </Btn>
        </div>
        <p style={{ fontSize: 12, color: 'var(--subtle)', margin: '14px 0 0', textAlign: 'center', lineHeight: 1.5 }}>
          Si tienes varios cursos, entra a la sala del curso de la clase.
        </p>
      </form>
    </Center>
  )
}

export default LivePlay
