import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { reintentarConflicto } from '@/lib/reintentar-conflicto'

export { reintentarConflicto }

export function transaccionSerializable<T>(
  operacion: (tx: Prisma.TransactionClient) => Promise<T>,
  opciones?: { timeout?: number }
): Promise<T> {
  return reintentarConflicto(() => prisma.$transaction(operacion, { ...opciones, isolationLevel: 'Serializable' }))
}
