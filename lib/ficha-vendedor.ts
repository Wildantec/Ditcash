import type { Prisma, User } from '@prisma/client'

export async function asegurarFichaVendedor(
  tx: Prisma.TransactionClient,
  usuario: Pick<User, 'id' | 'cedula' | 'nombre' | 'rol'>,
  cedulaAnterior = usuario.cedula
) {
  const vinculada = await tx.vendedor.findUnique({ where: { usuarioId: usuario.id }, select: { id: true } })
  if (vinculada) return

  const existente = await tx.vendedor.findUnique({ where: { cedula: cedulaAnterior } })
    ?? await tx.vendedor.findUnique({ where: { cedula: usuario.cedula } })
  if (existente) {
    const vinculadas = await tx.vendedor.updateMany({
      where: { id: existente.id, usuarioId: null },
      data: {
        usuarioId: usuario.id,
        cedula: usuario.cedula,
        ...(usuario.nombre?.trim() ? { nombre: usuario.nombre.trim(), apellido: null } : {})
      }
    })
    if (!vinculadas.count) throw new Error('La ficha de vendedor ya pertenece a otra cuenta.')
    return
  }

  if (usuario.rol.trim().toUpperCase() !== 'VENDEDOR') return

  await tx.vendedor.create({
    data: { usuarioId: usuario.id, cedula: usuario.cedula, nombre: usuario.nombre?.trim() || 'VENDEDOR' }
  })
}
