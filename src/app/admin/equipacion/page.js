'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { TALLAS, nombreSocio, ordenSocios } from '@/lib/equipacion'

const PRENDAS_DEFECTO = [
  { nombre: 'Camiseta de entreno', corto: 'Camiseta' },
  { nombre: 'Pantalón corto de entreno', corto: 'Pant. corto' },
  { nombre: 'Sudadera de entreno', corto: 'Sudadera' },
  { nombre: 'Polo de paseo', corto: 'Polo' },
  { nombre: 'Pantalón corto de paseo', corto: 'Pant. paseo' },
]

function clavePrenda(nombre) {
  return nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

const btn = { padding: '8px 14px', borderRadius: '8px', fontSize: '13px', cursor: 'pointer', border: '1px solid var(--azul-claro)', backgroundColor: 'var(--blanco)', color: 'var(--azul-marino)' }
const btnPrimario = { ...btn, backgroundColor: 'var(--azul-marino)', color: 'var(--blanco)', border: '1px solid var(--azul-marino)' }

export default function AdminEquipacion() {
  const [campanas, setCampanas] = useState([])
  const [campanaId, setCampanaId] = useState('')
  const [socios, setSocios] = useState([])
  const [tallas, setTallas] = useState({})
  const [loading, setLoading] = useState(true)
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [modoImpresion, setModoImpresion] = useState('hoja')
  const [mostrarNueva, setMostrarNueva] = useState(false)
  const [formNueva, setFormNueva] = useState({ nombre: '', marca: 'Patrick', prendas: PRENDAS_DEFECTO.map(p => p.nombre).join('\n') })
  const [mensaje, setMensaje] = useState('')
  const router = useRouter()

  useEffect(() => {
    async function iniciar() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/admin'); return }
      const { data: soc } = await supabase.from('socios').select('id, apodo, nombre_completo').eq('activo', true)
      setSocios((soc || []).sort(ordenSocios))
      const { data: camps } = await supabase.from('campanas_equipacion').select('*').order('created_at', { ascending: false })
      setCampanas(camps || [])
      if (camps?.length) setCampanaId(camps[0].id)
      setLoading(false)
    }
    iniciar()
  }, [])

  useEffect(() => {
    async function cargarTallas() {
      if (!campanaId) { setTallas({}); return }
      const { data } = await supabase.from('tallas_equipacion').select('socio_id, prenda, talla').eq('campana_id', campanaId)
      const t = {}
      data?.forEach(r => { t[`${r.socio_id}|${r.prenda}`] = r.talla })
      setTallas(t)
    }
    cargarTallas()
  }, [campanaId])

  const campana = campanas.find(c => c.id === campanaId)
  const prendas = campana?.prendas || []
  const respondidos = socios.filter(s => prendas.some(p => tallas[`${s.id}|${p.clave}`])).length
  const completos = socios.filter(s => prendas.length > 0 && prendas.every(p => tallas[`${s.id}|${p.clave}`])).length
  const sociosVisibles = soloPendientes ? socios.filter(s => !prendas.every(p => tallas[`${s.id}|${p.clave}`])) : socios
  const urlPublica = typeof window !== 'undefined' && campana ? `${window.location.origin}/equipacion/${campana.id}` : ''

  const totales = {}
  prendas.forEach(p => {
    totales[p.clave] = Object.fromEntries(TALLAS.map(t => [t, 0]))
    socios.forEach(s => {
      const t = tallas[`${s.id}|${p.clave}`]
      if (t && totales[p.clave][t] !== undefined) totales[p.clave][t]++
    })
  })

  async function cambiarTalla(socioId, prenda, talla) {
    const k = `${socioId}|${prenda}`
    const anterior = tallas[k]
    setTallas(prev => {
      const n = { ...prev }
      if (talla) n[k] = talla; else delete n[k]
      return n
    })
    const { error } = talla
      ? await supabase.from('tallas_equipacion').upsert({ campana_id: campanaId, socio_id: socioId, prenda, talla, updated_at: new Date().toISOString() }, { onConflict: 'campana_id,socio_id,prenda' })
      : await supabase.from('tallas_equipacion').delete().eq('campana_id', campanaId).eq('socio_id', socioId).eq('prenda', prenda)
    if (error) {
      setMensaje('Error al guardar: ' + error.message)
      setTallas(prev => {
        const n = { ...prev }
        if (anterior) n[k] = anterior; else delete n[k]
        return n
      })
    } else setMensaje('')
  }

  async function alternarAbierta() {
    const abierta = !campana.abierta
    const { error } = await supabase.from('campanas_equipacion').update({ abierta }).eq('id', campana.id)
    if (error) { setMensaje('Error: ' + error.message); return }
    setCampanas(prev => prev.map(c => c.id === campana.id ? { ...c, abierta } : c))
  }

  async function crearCampana(e) {
    e.preventDefault()
    const lista = formNueva.prendas.split('\n').map(x => x.trim()).filter(Boolean)
    if (!formNueva.nombre.trim() || lista.length === 0) { setMensaje('Indica un nombre y al menos una prenda'); return }
    const prendasJson = lista.map(nombre => {
      const def = PRENDAS_DEFECTO.find(p => p.nombre === nombre)
      return { clave: clavePrenda(nombre), nombre, corto: def?.corto || (nombre.length > 12 ? nombre.slice(0, 11) + '.' : nombre) }
    })
    const { data, error } = await supabase.from('campanas_equipacion')
      .insert({ nombre: formNueva.nombre.trim(), marca: formNueva.marca.trim() || null, prendas: prendasJson, abierta: true })
      .select().single()
    if (error) { setMensaje('Error: ' + error.message); return }
    setCampanas(prev => [data, ...prev])
    setCampanaId(data.id)
    setMostrarNueva(false)
    setFormNueva({ nombre: '', marca: 'Patrick', prendas: PRENDAS_DEFECTO.map(p => p.nombre).join('\n') })
    setMensaje('')
  }

  async function copiarEnlace() {
    try {
      await navigator.clipboard.writeText(urlPublica)
      setMensaje('Enlace copiado. Pégalo en el grupo de WhatsApp.')
    } catch {
      setMensaje('Copia este enlace: ' + urlPublica)
    }
  }

  async function exportarExcel() {
    const XLSX = await import('xlsx')
    const resumen = [['Prenda', ...TALLAS, 'Total']]
    prendas.forEach(p => {
      const fila = TALLAS.map(t => totales[p.clave][t])
      resumen.push([p.nombre, ...fila, fila.reduce((a, b) => a + b, 0)])
    })
    const detalle = [['Socio', ...prendas.map(p => p.nombre)]]
    socios.forEach(s => detalle.push([nombreSocio(s), ...prendas.map(p => tallas[`${s.id}|${p.clave}`] || '')]))
    const wb = XLSX.utils.book_new()
    const ws1 = XLSX.utils.aoa_to_sheet(resumen)
    ws1['!cols'] = [{ wch: 30 }, ...TALLAS.map(() => ({ wch: 7 })), { wch: 8 }]
    const ws2 = XLSX.utils.aoa_to_sheet(detalle)
    ws2['!cols'] = [{ wch: 34 }, ...prendas.map(() => ({ wch: 24 }))]
    XLSX.utils.book_append_sheet(wb, ws1, 'Pedido')
    XLSX.utils.book_append_sheet(wb, ws2, 'Tallas por socio')
    XLSX.writeFile(wb, `Equipacion ${campana.nombre}.xlsx`)
  }

  function imprimir(modo) {
    setModoImpresion(modo)
    setTimeout(() => window.print(), 100)
  }

  if (loading) return <div style={{ padding: '40px', textAlign: 'center', color: 'var(--azul-medio)' }}>Cargando...</div>

  const cabeceraImpresion = (titulo) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
      <img src="/logo-cfv-transparente.png" alt="AFV Nerja" style={{ height: '13mm' }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: '12pt', fontWeight: 700, color: '#000' }}>AFV Nerja · Equipación {campana?.nombre}</div>
        <div style={{ fontSize: '8pt', color: '#333' }}>{titulo}</div>
      </div>
    </div>
  )

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <style>{`
        #zona-impresion { display: none; }
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          nav, footer, .no-print { display: none !important; }
          #zona-impresion { display: block !important; color: #000; background: #fff; }
          html, body { background: #fff !important; }
          main { padding: 0 !important; margin: 0 !important; }
          .hoja { width: 100%; border-collapse: collapse; font-size: 8pt; }
          .hoja thead { display: table-header-group; }
          .hoja th, .hoja td { border: 0.25mm solid #777; padding: 0.3mm 1mm; text-align: center; }
          .hoja th { background: #e8e8e8; font-size: 7.5pt; }
          .hoja td.nom { text-align: left; white-space: nowrap; }
          .hoja tr { page-break-inside: avoid; }
          .cas { display: inline-block; width: 4.6mm; height: 3.8mm; line-height: 3.8mm; border: 0.25mm solid #000; font-size: 6.5pt; text-align: center; margin: 0 0.15mm; }
        }
      `}</style>

      <div className="no-print">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <div>
            <a href="/admin/dashboard" style={{ fontSize: '13px', color: 'var(--azul-medio)', textDecoration: 'none' }}>← Panel</a>
            <h1 style={{ color: 'var(--azul-marino)', fontSize: '24px', fontWeight: '600', margin: '4px 0 0' }}>👕 Equipación — tallas</h1>
          </div>
          <button onClick={() => setMostrarNueva(!mostrarNueva)} style={btn}>{mostrarNueva ? 'Cancelar' : '+ Nueva campaña'}</button>
        </div>

        {mostrarNueva && (
          <form onSubmit={crearCampana} style={{ backgroundColor: 'var(--blanco)', border: '1px solid var(--azul-claro)', borderRadius: '12px', padding: '20px', marginBottom: '20px', display: 'grid', gap: '12px', maxWidth: '520px' }}>
            <input placeholder="Nombre (ej. Patrick 2027-28)" value={formNueva.nombre} onChange={e => setFormNueva({ ...formNueva, nombre: e.target.value })} required style={{ padding: '10px', border: '1px solid var(--azul-claro)', borderRadius: '8px', fontSize: '14px' }} />
            <input placeholder="Marca" value={formNueva.marca} onChange={e => setFormNueva({ ...formNueva, marca: e.target.value })} style={{ padding: '10px', border: '1px solid var(--azul-claro)', borderRadius: '8px', fontSize: '14px' }} />
            <label style={{ fontSize: '12px', color: 'var(--azul-medio)' }}>Prendas (una por línea)</label>
            <textarea rows={6} value={formNueva.prendas} onChange={e => setFormNueva({ ...formNueva, prendas: e.target.value })} style={{ padding: '10px', border: '1px solid var(--azul-claro)', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit' }} />
            <button type="submit" style={btnPrimario}>Crear campaña</button>
          </form>
        )}

        {mensaje && <div style={{ backgroundColor: 'var(--azul-palido)', color: 'var(--azul-marino)', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', marginBottom: '16px' }}>{mensaje}</div>}

        {!campana ? (
          <p style={{ color: 'var(--azul-medio)' }}>No hay campañas todavía. Crea la primera.</p>
        ) : (
          <>
            <div style={{ backgroundColor: 'var(--blanco)', border: '1px solid var(--azul-claro)', borderRadius: '12px', padding: '16px 20px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <select value={campanaId} onChange={e => setCampanaId(e.target.value)} style={{ padding: '8px 12px', border: '1px solid var(--azul-claro)', borderRadius: '8px', fontSize: '14px', color: 'var(--azul-marino)' }}>
                  {campanas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <span style={{ fontSize: '12px', padding: '3px 10px', borderRadius: '8px', backgroundColor: campana.abierta ? '#e8f8f2' : '#fef0e7', color: campana.abierta ? '#1D9E75' : 'var(--naranja)', fontWeight: '600' }}>
                  {campana.abierta ? 'Abierta' : 'Cerrada'}
                </span>
                <span style={{ fontSize: '13px', color: 'var(--azul-medio)' }}>
                  {respondidos} de {socios.length} socios han respondido · {completos} completos
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button onClick={copiarEnlace} style={btnPrimario}>🔗 Copiar enlace para WhatsApp</button>
                <button onClick={alternarAbierta} style={btn}>{campana.abierta ? 'Cerrar campaña' : 'Reabrir campaña'}</button>
                <button onClick={exportarExcel} style={btn}>📊 Excel</button>
                <button onClick={() => imprimir('pedido')} style={btn}>📄 PDF del pedido</button>
                <button onClick={() => imprimir('hoja')} style={btn}>🖨️ Hoja para imprimir</button>
              </div>
              <p style={{ fontSize: '11px', color: '#888', margin: '10px 0 0' }}>
                En el diálogo de impresión elige «Guardar como PDF» para obtener el archivo. Las tallas de quien las entregue en papel se marcan directamente en la tabla.
              </p>
            </div>

            <div style={{ backgroundColor: 'var(--blanco)', border: '1px solid var(--azul-claro)', borderRadius: '12px', padding: '16px 20px', marginBottom: '16px', overflowX: 'auto' }}>
              <h2 style={{ color: 'var(--azul-marino)', fontSize: '15px', fontWeight: '600', margin: '0 0 10px' }}>Total del pedido</h2>
              <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: '520px', fontSize: '13px' }}>
                <thead>
                  <tr style={{ color: 'var(--azul-medio)' }}>
                    <th style={{ textAlign: 'left', padding: '6px 8px' }}>Prenda</th>
                    {TALLAS.map(t => <th key={t} style={{ padding: '6px 8px' }}>{t}</th>)}
                    <th style={{ padding: '6px 8px' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {prendas.map(p => (
                    <tr key={p.clave} style={{ borderTop: '1px solid var(--azul-palido)' }}>
                      <td style={{ padding: '6px 8px' }}>{p.nombre}</td>
                      {TALLAS.map(t => <td key={t} style={{ textAlign: 'center', padding: '6px 8px', color: totales[p.clave][t] ? 'var(--azul-marino)' : '#bbb', fontWeight: totales[p.clave][t] ? '600' : '400' }}>{totales[p.clave][t]}</td>)}
                      <td style={{ textAlign: 'center', padding: '6px 8px', fontWeight: '700' }}>{TALLAS.reduce((a, t) => a + totales[p.clave][t], 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ backgroundColor: 'var(--blanco)', border: '1px solid var(--azul-claro)', borderRadius: '12px', padding: '16px 20px', overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <h2 style={{ color: 'var(--azul-marino)', fontSize: '15px', fontWeight: '600', margin: 0 }}>Tallas por socio</h2>
                <label style={{ fontSize: '13px', color: 'var(--azul-medio)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={soloPendientes} onChange={e => setSoloPendientes(e.target.checked)} /> Solo incompletos ({socios.length - completos})
                </label>
              </div>
              <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: '640px', fontSize: '13px' }}>
                <thead>
                  <tr style={{ color: 'var(--azul-medio)' }}>
                    <th style={{ textAlign: 'left', padding: '6px 8px' }}>Socio</th>
                    {prendas.map(p => <th key={p.clave} style={{ padding: '6px 8px' }}>{p.corto || p.nombre}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {sociosVisibles.map(s => (
                    <tr key={s.id} style={{ borderTop: '1px solid var(--azul-palido)' }}>
                      <td style={{ padding: '4px 8px' }}>{nombreSocio(s)}</td>
                      {prendas.map(p => {
                        const v = tallas[`${s.id}|${p.clave}`] || ''
                        return (
                          <td key={p.clave} style={{ textAlign: 'center', padding: '4px 6px' }}>
                            <select
                              value={v}
                              onChange={e => cambiarTalla(s.id, p.clave, e.target.value)}
                              aria-label={`${p.nombre} de ${nombreSocio(s)}`}
                              style={{ padding: '4px 6px', border: `1px solid ${v ? 'var(--azul-claro)' : 'var(--naranja)'}`, borderRadius: '6px', fontSize: '13px', color: 'var(--azul-marino)', backgroundColor: 'var(--blanco)' }}
                            >
                              <option value="">—</option>
                              {TALLAS.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {campana && (
        <div id="zona-impresion">
          {modoImpresion === 'hoja' ? (
            <>
              {cabeceraImpresion('Marca con una X tu talla en cada prenda')}
              <table className="hoja">
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>Socio</th>
                    {prendas.map(p => <th key={p.clave}>{p.corto || p.nombre}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {socios.map(s => (
                    <tr key={s.id}>
                      <td className="nom">{nombreSocio(s)}</td>
                      {prendas.map(p => (
                        <td key={p.clave}>{TALLAS.map(t => <span key={t} className="cas">{t}</span>)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <>
              {cabeceraImpresion(`Pedido de equipación${campana.marca ? ' ' + campana.marca : ''} · ${respondidos} de ${socios.length} socios con tallas`)}
              <table className="hoja" style={{ marginBottom: '4mm' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>Prenda</th>
                    {TALLAS.map(t => <th key={t}>{t}</th>)}
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {prendas.map(p => (
                    <tr key={p.clave}>
                      <td className="nom">{p.nombre}</td>
                      {TALLAS.map(t => <td key={t}>{totales[p.clave][t]}</td>)}
                      <td><b>{TALLAS.reduce((a, t) => a + totales[p.clave][t], 0)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="hoja">
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left' }}>Socio</th>
                    {prendas.map(p => <th key={p.clave}>{p.corto || p.nombre}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {socios.map(s => (
                    <tr key={s.id}>
                      <td className="nom">{nombreSocio(s)}</td>
                      {prendas.map(p => <td key={p.clave}>{tallas[`${s.id}|${p.clave}`] || '—'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  )
}
