import React from 'react'
import { nav } from '../store/store.jsx'
import { peekPendingCode, clearPendingCode } from '../lib/liveClient.js'

// Entrar con el código (dic 2026, 0091). Lo comparten el aviso de arriba y la
// pantalla del candado. Si el código llegó por enlace o QR (#/live/<código>),
// entra solo apenas hay clase en este curso.
const useCodeJoin = (onJoin, hasSession) => {
  const [code, setCode] = React.useState('')
  const [joining, setJoining] = React.useState(false)
  const [err, setErr] = React.useState('')
  const join = React.useCallback(async (c) => {
    const clean = String(c || '').replace(/\D/g, '')
    if (clean.length < 4) { setErr('Escribe el código que proyecta tu profesor'); return }
    setJoining(true); setErr('')
    try { await onJoin(clean) }
    catch (e) { setErr(e?.message || 'No se pudo entrar a la clase. Intenta de nuevo.') }
    finally { setJoining(false) }
  }, [onJoin])
  React.useEffect(() => {
    if (!hasSession) return
    const pending = peekPendingCode()
    if (!pending) return
    clearPendingCode()
    setCode(pending)
    join(pending)
  }, [hasSession, join])
  const onChange = (e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr('') }
  return { code, onChange, joining, err, submit: (e) => { e.preventDefault(); join(code) } }
}

// Aviso de clase en vivo con la casilla del CÓDIGO, para el estudiante que YA
// tiene habilitado el curso. Aparece cuando hay alguna clase activa en su
// curso. Un mismo curso puede estar en vivo en varios salones a la vez, con
// profesores y estudiantes distintos, así que el aviso NO sabe si esa clase es
// la suya: entra escribiendo el código que proyecta su profesor. Por eso una
// clase activa ya no bloquea la ruta de quien ya tiene el curso habilitado
// (antes RouteLockOverlay): bloquearía a los estudiantes de los otros salones.
const GuidedSessionBanner = ({ session, onJoin }) => {
  const [dismissed, setDismissed] = React.useState(null) // id de la clase cuyo aviso se ocultó
  const { code, onChange, joining, err, submit } = useCodeJoin(onJoin, !!session)
  if (!session || dismissed === session.id) return null

  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px', padding: '10px 16px',
      background: 'var(--gradient-orange)', color: '#fff', flexShrink: 0 }}>
      <span style={{ fontSize: 18, animation: 'glow 2s ease infinite' }}>🔴</span>
      <span style={{ flex: '1 1 220px', fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>
        Hay una clase en vivo en este curso. Si es la tuya, escribe el código que proyecta tu profesor.
      </span>
      <form onSubmit={submit} style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        <input value={code} onChange={onChange}
          inputMode="numeric" autoComplete="off" placeholder="Código" aria-label="Código de la clase"
          style={{ width: 96, padding: '7px 10px', borderRadius: 8, border: 'none', fontFamily: 'var(--font)',
            fontSize: 15, fontWeight: 700, letterSpacing: 2, textAlign: 'center', color: 'var(--dark)', background: '#fff' }} />
        <button type="submit" disabled={joining}
          style={{ padding: '7px 16px', borderRadius: 8, border: '1.5px solid #fff', background: 'transparent', color: '#fff',
            fontWeight: 700, fontSize: 13, cursor: joining ? 'default' : 'pointer', fontFamily: 'var(--font)' }}>
          {joining ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <button onClick={() => setDismissed(session.id)} aria-label="Ocultar aviso"
        style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,.8)', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>
        ✕
      </button>
      {err && (
        <div role="alert" style={{ flexBasis: '100%', fontSize: 12.5, fontWeight: 600, background: 'rgba(0,0,0,.18)',
          padding: '6px 10px', borderRadius: 8 }}>
          {err}
        </div>
      )}
    </div>
  )
}

// Primer paso si el estudiante aún no tiene avatar (cursos con tema): crearlo
// ANTES de unirse — una vez unido, la clase ocupa toda la pantalla y ya no
// podría hacerlo hasta que termine. La pestaña del perfil queda fuera del
// candado (app.jsx), así que el botón lleva directo al estudio del avatar.
const AvatarFirst = ({ onSkip }) => (
  <>
    <div style={{ fontSize: 34, marginBottom: 10 }}>🧑‍🎨</div>
    <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--dark)', marginBottom: 6 }}>Primero, crea tu avatar</h3>
    <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 18, lineHeight: 1.5 }}>
      Tu personaje te acompaña en la clase en vivo y reacciona a tus respuestas. Toma menos de un minuto; después te unes a la clase.
    </p>
    <button onClick={() => nav('profile', 'avatar')}
      style={{ padding: '11px 24px', borderRadius: 10, border: 'none', background: 'var(--gradient-orange)', color: '#fff',
        fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font)', width: '100%' }}>
      Crear mi avatar
    </button>
    {onSkip && (
      <button onClick={onSkip}
        style={{ marginTop: 10, padding: '8px', border: 'none', background: 'none', color: 'var(--muted)', fontSize: 12.5,
          fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font)', width: '100%' }}>
        Unirme sin avatar por ahora
      </button>
    )}
  </>
)

// Candado de TODOS los cursos (dic 2026, 0091): mientras el estudiante no haya
// entrado nunca a una clase en vivo de este curso, la ruta queda bloqueada (de
// fondo y desenfocada; app.jsx aplica el desenfoque). Al entrar con el código
// queda habilitada para siempre (has_joined_live_course). Si hay una clase
// activa en el curso, la tarjeta trae la casilla del código (antes, si le falta
// el avatar, invita a crearlo); si no, pide esperar a que el profesor la inicie.
export const FirstLiveLockOverlay = ({ session, onJoin, needsAvatar = false }) => {
  const [skipAvatar, setSkipAvatar] = React.useState(false)
  const { code, onChange, joining, err, submit } = useCodeJoin(onJoin, !!session)
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: 'rgba(15,15,20,.45)', padding: 20 }}>
      <div style={{ maxWidth: 380, width: '100%', background: 'var(--white)', borderRadius: 18,
        padding: '28px 26px', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
        {session && needsAvatar && !skipAvatar ? <AvatarFirst onSkip={() => setSkipAvatar(true)} /> : <>
          <div style={{ fontSize: 34, marginBottom: 10, ...(session ? { animation: 'glow 2s ease infinite' } : {}) }}>{session ? '🔴' : '🔒'}</div>
          <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--dark)', marginBottom: 6 }}>
            {session ? 'Entra a tu clase en vivo' : 'Tu profesor aún no ha iniciado la clase en vivo'}
          </h3>
          <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, marginBottom: session ? 18 : 0 }}>
            {session
              ? 'Escribe el código que proyecta tu profesor. Después de tu primera clase, este curso queda abierto para que avances por tu cuenta.'
              : 'Este curso se abre en tu primera clase en vivo. Cuando tu profesor la inicie, aquí podrás escribir el código para entrar.'}
          </p>
          {session && (
            <form onSubmit={submit}>
              <input value={code} onChange={onChange} autoFocus
                inputMode="numeric" autoComplete="off" placeholder="------" aria-label="Código de la clase"
                style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: '1.5px solid var(--border)',
                  fontFamily: 'var(--font)', fontSize: 26, fontWeight: 800, letterSpacing: 8, textAlign: 'center',
                  color: 'var(--dark)', background: 'var(--white)', marginBottom: 12 }} />
              {err && <p role="alert" style={{ fontSize: 12.5, color: 'var(--error)', fontWeight: 600, margin: '0 0 12px' }}>{err}</p>}
              <button type="submit" disabled={joining}
                style={{ padding: '11px 24px', borderRadius: 10, border: 'none', background: 'var(--gradient-orange)',
                  color: '#fff', fontWeight: 700, fontSize: 14, cursor: joining ? 'default' : 'pointer',
                  fontFamily: 'var(--font)', width: '100%' }}>
                {joining ? 'Entrando…' : 'Entrar a la clase'}
              </button>
            </form>
          )}
          {!session && needsAvatar && (
            <button onClick={() => nav('profile', 'avatar')}
              style={{ marginTop: 16, padding: '11px 24px', borderRadius: 10, border: 'none', background: 'var(--gradient-orange)', color: '#fff',
                fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font)', width: '100%' }}>
              🧑‍🎨 Mientras tanto, crea tu avatar
            </button>
          )}
        </>}
      </div>
    </div>
  )
}

export default GuidedSessionBanner
