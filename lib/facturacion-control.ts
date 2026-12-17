import type { Prisma, SemanaComercial, User } from '@prisma/client'
import { prisma } from './prisma'
import { nombreVendedor } from './nombre-vendedor'
import { puedeGestionarFacturacion } from './facturacion-acceso'
import { calificacionFacturacion } from './facturacion-pendientes'
import type { getCurrentUser } from './authorization'

export async function permisosEspeciales(usuario: Awaited<ReturnType<typeof getCurrentUser>>) {
  if (!usuario || !puedeGestionarFacturacion(usuario, 'ver')) return null
  const admin = (usuario.role?.nombre || usuario.rol).trim().toUpperCase() === 'ADMIN'
  if (admin) return { admin, reabrir: true, auditoria: true }
  const acceso = await prisma.accesoFacturacion.findUnique({ where: { usuarioId: usuario.id } })
  return { admin, reabrir: !!acceso?.reabrir, auditoria: !!acceso?.auditoria }
}

export const incluirEvaluacion = {
  vendedor: { select: { id: true, nombre: true, apellido: true } },
  semana: true,
  pendientes: {
    orderBy: { creadoEn: 'desc' },
    include: { destino: { select: { semana: { select: { nombre: true } } } } }
  },
  recibidos: { include: { evaluacion: { select: { semana: { select: { nombre: true } } } } } }
} as const

export function auditar(tx: Prisma.TransactionClient, usuario: User, semana: SemanaComercial,
  accion: string, detalle: Prisma.InputJsonObject, vendedor?: { id: number; nombre: string; apellido: string | null }) {
  return tx.auditoriaFacturacion.create({ data: {
    usuarioId: usuario.id, usuario: usuario.username, accion, detalle,
    semanaId: semana.id, semana: semana.nombre, reaperturaId: semana.reaperturaId,
    vendedorId: vendedor?.id, vendedor: vendedor && nombreVendedor(vendedor).slice(0, 191)
  } })
}

export async function fijarCalificaciones(tx: Prisma.TransactionClient, semanaId: number) {
  const filas = await tx.evaluacionVendedor.findMany({
    where: { semanaId, calificacionCierre: null }, include: { pendientes: true }
  })
  for (const fila of filas) {
    await tx.evaluacionVendedor.update({ where: { id: fila.id }, data: { calificacionCierre: calificacionFacturacion(fila) } })
  }
}
