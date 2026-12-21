export const TALLAS = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL']

export function nombreSocio(s) {
  if (!s) return ''
  if (s.apodo && s.nombre_completo && s.apodo !== s.nombre_completo) return `${s.nombre_completo} (${s.apodo})`
  return s.nombre_completo || s.apodo || ''
}

export function ordenSocios(a, b) {
  return (a.nombre_completo || a.apodo || '').localeCompare(b.nombre_completo || b.apodo || '', 'es')
}
