'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { TALLAS, nombreSocio, ordenSocios } from '@/lib/equipacion'

export default function EquipacionSocio() {
  const { id } = useParams()
  const [campana, setCampana] = useState(null)
  const [socios, setSocios] = useState([])
  const [socioId, setSocioId] = useState('')
  const [tallas, setTallas] = useState({})
  const [loading, setLoading] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' })

  useEffect(() => {
    async function cargar() {
      const { data: c } = await supabase.from('campanas_equipacion').select('*').eq('id', id).single()
      setCampana(c)
      const { data: soc } = await supabase.from('socios').select('id, apodo, nombre_completo').eq('activo', true)
      setSocios((soc || []).sort(ordenSocios))
      setLoading(false)
    }
    if (id) cargar()
  }, [id])

  async function elegirSocio(sid) {
    setSocioId(sid)
    setMensaje({ tipo: '', texto: '' })
    setTallas({})
    if (!sid) return
    const { data } = await supabase.from('tallas_equipacion').select('prenda, talla').eq('campana_id', id).eq('socio_id', sid)
    const t = {}
    data?.forEach(r => { t[r.prenda] = r.talla })
    setTallas(t)
  }

  function marcar(clave, talla) {
    setTallas(prev => ({ ...prev, [clave]: talla }))
    setMensaje({ tipo: '', texto: '' })
  }

  async function guardar() {
    if (!socioId) { setMensaje({ tipo: 'error', texto: 'Elige primero tu nombre' }); return }
    const filas = campana.prendas
      .filter(p => tallas[p.clave])
      .map(p => ({ campana_id: id, socio_id: socioId, prenda: p.clave, talla: tallas[p.clave], updated_at: new Date().toISOString() }))
    if (filas.length === 0) { setMensaje({ tipo: 'error', texto: 'Marca al menos una talla' }); return }
    setGuardando(true)
    const { error } = await supabase.from('tallas_equipacion').upsert(filas, { onConflict: 'campana_id,socio_id,prenda' })
    setGuardando(false)
    if (error) { setMensaje({ tipo: 'error', texto: 'No se pudo guardar. ¿La campaña sigue abierta?' }); return }
    const faltan = campana.prendas.length - filas.length
    setMensaje({
      tipo: 'ok',
      texto: faltan > 0
        ? `Guardado. Te faltan ${faltan} prenda${faltan > 1 ? 's' : ''} por marcar.`
        : 'Tallas guardadas. Puedes volver a cambiarlas mientras la campaña esté abierta.',
    })
  }

  if (loading) return <div style={{ padding: '40px', textAlign: 'center', color: 'var(--azul-medio)' }}>Cargando...</div>
  if (!campana) return <div style={{ padding: '40px', textAlign: 'center', color: 'var(--azul-medio)' }}>Campaña no encontrada</div>

  const cerrada = !campana.abierta

  return (
    <div style={{ maxWidth: '520px', margin: '0 auto', padding: '32px 20px' }}>
      <div style={{ backgroundColor: 'var(--blanco)', border: '1px solid var(--azul-claro)', borderRadius: '16px', padding: '24px' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <img src="/logo-cfv-transparente.png" alt="AFV Nerja" style={{ height: '56px', marginBottom: '10px' }} />
          <h1 style={{ color: 'var(--azul-marino)', fontSize: '20px', fontWeight: '600', margin: 0 }}>Equipación {campana.nombre}</h1>
          <p style={{ color: 'var(--azul-medio)', fontSize: '13px', marginTop: '6px' }}>
            {cerrada ? 'Esta campaña está cerrada' : 'Elige tu nombre y marca tu talla en cada prenda. Puedes cambiarla cuando quieras mientras esté abierta.'}
          </p>
        </div>

        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: 'var(--azul-marino)', marginBottom: '6px' }}>¿Quién eres?</label>
        <select
          value={socioId}
          onChange={e => elegirSocio(e.target.value)}
          style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--azul-claro)', borderRadius: '8px', fontSize: '14px', color: 'var(--azul-marino)', marginBottom: '20px', backgroundColor: 'var(--blanco)' }}
        >
          <option value="">Selecciona tu nombre</option>
          {socios.map(s => <option key={s.id} value={s.id}>{nombreSocio(s)}</option>)}
        </select>

        {socioId && campana.prendas.map(p => (
          <div key={p.clave} style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--azul-marino)', marginBottom: '6px' }}>{p.nombre}</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {TALLAS.map(t => {
                const activa = tallas[p.clave] === t
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={cerrada}
                    aria-pressed={activa}
                    onClick={() => marcar(p.clave, t)}
                    style={{
                      minWidth: '48px', padding: '9px 0', borderRadius: '8px', fontSize: '14px',
                      border: `1px solid ${activa ? 'var(--azul-marino)' : 'var(--azul-claro)'}`,
                      backgroundColor: activa ? 'var(--azul-marino)' : 'var(--blanco)',
                      color: activa ? 'var(--blanco)' : 'var(--azul-marino)',
                      fontWeight: activa ? '600' : '400',
                      cursor: cerrada ? 'default' : 'pointer',
                    }}
                  >{t}</button>
                )
              })}
            </div>
          </div>
        ))}

        {socioId && !cerrada && (
          <button
            onClick={guardar}
            disabled={guardando}
            style={{ width: '100%', padding: '12px', backgroundColor: 'var(--azul-marino)', color: 'var(--blanco)', border: 'none', borderRadius: '8px', fontSize: '15px', fontWeight: '600', cursor: 'pointer', marginTop: '4px' }}
          >
            {guardando ? 'Guardando...' : 'Guardar mis tallas'}
          </button>
        )}

        <p
          aria-live="polite"
          style={{ fontSize: '13px', marginTop: '12px', textAlign: 'center', minHeight: '18px', color: mensaje.tipo === 'error' ? '#C92F2F' : '#1D9E75' }}
        >{mensaje.texto}</p>
      </div>
    </div>
  )
}
