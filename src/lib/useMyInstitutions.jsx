import React from 'react'
import { useStore } from '../store/store.jsx'

// Colegios que puede consultar el usuario (mismo criterio que el análisis de
// ítems y el editor de ruta): admin → todos; docente → los asignados en
// instructor_institutions o, si no tiene, el de su perfil; estudiante → el suyo.
export const useMyInstitutions = () => {
  const user = useStore(s => s.user)
  const institutions = useStore(s => s.institutions || [])
  const instructorInstitutions = useStore(s => s.instructorInstitutions || [])
  return React.useMemo(() => {
    if (user?.role === 'admin') return institutions
    const assigned = user?.role === 'instructor'
      ? instructorInstitutions.filter(ii => ii.instructor_id === user?.id)
          .map(ii => institutions.find(i => i.id === ii.institution_id)).filter(Boolean)
      : []
    if (assigned.length) return assigned
    const own = institutions.find(i => i.id === user?.institution_id)
    if (own) return [own]
    return user?.institution_id ? [{ id: user.institution_id, name: 'Mi colegio' }] : []
  }, [user, institutions, instructorInstitutions])
}

export const InstitutionSelect = ({ list, value, onChange }) => list.length <= 1 ? null : (
  <select value={value || ''} onChange={e => onChange(e.target.value)}
    style={{ padding: '8px 12px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--white)',
      fontFamily: 'var(--font)', fontSize: 14, color: 'var(--dark)', minWidth: 220 }}>
    <option value="">Elige un colegio…</option>
    {list.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
  </select>
)
