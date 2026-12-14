import type { Prisma } from '@prisma/client'

export const usuarioActivo = { activo: true, estado: 'Activo' } satisfies Prisma.UserWhereInput

export function estaActivo(usuario: { activo: boolean; estado: string }) {
  return usuario.activo && usuario.estado === usuarioActivo.estado
}

// Standalone vendor records have their own status. Linked accounts must also be enabled.
export const vendedorActivo = {
  activo: true,
  OR: [{ usuarioId: null }, { usuario: { is: usuarioActivo } }]
} satisfies Prisma.VendedorWhereInput
