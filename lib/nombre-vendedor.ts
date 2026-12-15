export function nombreVendedor(vendedor: { nombre?: string | null; apellido?: string | null }) {
  const nombre = vendedor.nombre?.trim() || ''
  const apellido = vendedor.apellido?.trim() || ''
  const nombreNormalizado = nombre.toLowerCase()
  const apellidoNormalizado = apellido.toLowerCase()
  if (apellido && nombreNormalizado.endsWith(` ${apellidoNormalizado}`)) return nombre
  return [nombre, apellido].filter(Boolean).join(' ')
}
