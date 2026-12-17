import { cookies } from 'next/headers'
import type { Prisma } from '@prisma/client'
import { getCurrentUser, userHasPermission, type AccionPermiso } from '@/lib/authorization'

type Usuario = Awaited<ReturnType<typeof getCurrentUser>>

export function esVendedor(usuario: Usuario) {
  return (usuario?.role?.nombre || usuario?.rol || '').trim().toUpperCase() === 'VENDEDOR'
}

export function puedeGestionarFacturacion(usuario: Usuario, accion: AccionPermiso) {
  return !esVendedor(usuario) && userHasPermission(usuario, 'facturacion', accion)
}

export function evaluacionesPropias(usuarioId: number): Prisma.EvaluacionVendedorWhereInput {
  return { vendedor: { usuarioId } }
}

export async function ultimaEvaluacionVista(usuarioId: number) {
  const valor = Number((await cookies()).get(`ventas-vistas-${usuarioId}`)?.value)
  return Number.isSafeInteger(valor) && valor > 0 ? valor : 0
}

export async function guardarEvaluacionVista(usuarioId: number, evaluacionId: number) {
  const ultimaVista = await ultimaEvaluacionVista(usuarioId)
  if (evaluacionId <= ultimaVista) return
  const cookieStore = await cookies()
  cookieStore.set(`ventas-vistas-${usuarioId}`, String(evaluacionId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/dashboard',
    maxAge: 365 * 24 * 60 * 60
  })
}
