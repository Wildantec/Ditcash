import type { Prisma } from '@prisma/client'

export const usuarioActivo = { activo: true, estado: 'Activo' } satisfies Prisma.UserWhereInput

export function estaActivo(usuario: { activo: boolean; estado: string }) {
  return usuario.activo && usuario.estado === usuarioActivo.estado
}

export const vendedorActivo = {
  activo: true,
  usuario: { is: usuarioActivo }
} satisfies Prisma.VendedorWhereInput
