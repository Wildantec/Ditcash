import type { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/authorization'
import { tienePermiso, type PermisoModulo } from '@/lib/permisos'
import { auditar, fijarCalificaciones, permisosEspeciales } from '@/lib/facturacion-control'
import { semanaCerrada } from '@/lib/facturacion-pendientes'
import { transaccionSerializable } from '@/lib/transaccion-serializable'

const denegado = () => NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 })

export async function GET(request: Request) {
  const permisos = await permisosEspeciales(await getCurrentUser())
  const filtros = new URL(request.url).searchParams
  if (filtros.has('usuarios')) {
    if (!permisos?.admin) return denegado()
    const usuarios = await prisma.user.findMany({
      select: { id: true, nombre: true, username: true, rol: true, role: true },
      orderBy: { username: 'asc' }
    })
    const accesos = await prisma.accesoFacturacion.findMany()
    return NextResponse.json(usuarios.filter(u => {
      const rol = (u.role?.nombre || u.rol).trim().toUpperCase()
      return !['ADMIN', 'VENDEDOR', 'CLIENTE'].includes(rol) &&
        tienePermiso(u.role?.permisos as PermisoModulo[] | null | undefined, rol, 'facturacion', 'ver')
    }).map(u => ({ id: u.id, nombre: u.username, ...accesos.find(a => a.usuarioId === u.id) })))
  }
  if (!permisos?.auditoria) return denegado()
  const busqueda = filtros.get('q')?.trim().slice(0, 150)
  const reapertura = Number(filtros.get('reapertura'))
  const paginaSolicitada = Number(filtros.get('pagina'))
  const where: Prisma.AuditoriaFacturacionWhereInput = { AND: [
    ...(Number.isInteger(reapertura) && reapertura > 0 && reapertura <= 2147483647 ? [{ OR: [
      { id: reapertura }, { reaperturaId: reapertura }, { detalle: { path: ['reaperturaDestino'], equals: reapertura } }
    ] }] : []),
    ...(busqueda ? [{ OR: [
      { semana: { contains: busqueda, mode: 'insensitive' as const } }, { vendedor: { contains: busqueda, mode: 'insensitive' as const } },
      { usuario: { contains: busqueda, mode: 'insensitive' as const } }, { accion: { contains: busqueda, mode: 'insensitive' as const } },
      ...['referencia', 'novedad', 'destino', 'motivo'].map(campo =>
        ({ detalle: { path: [campo], string_contains: busqueda } })),
      ...(/^#?\d{1,9}$/.test(busqueda) ? [
        { id: Number(busqueda.replace('#', '')) },
        { detalle: { path: ['pendiente'], equals: Number(busqueda.replace('#', '')) } }
      ] : [])
    ] }] : [])
  ] }
  const [total, reaperturas] = await Promise.all([
    prisma.auditoriaFacturacion.count({ where }),
    prisma.auditoriaFacturacion.findMany({
      where: { accion: 'Reapertura' }, select: { id: true, semana: true, usuario: true }, orderBy: { id: 'desc' }
    })
  ])
  const paginas = Math.max(1, Math.ceil(total / 20))
  const pagina = Number.isInteger(paginaSolicitada) ? Math.min(paginas, Math.max(1, paginaSolicitada)) : 1
  const registros = await prisma.auditoriaFacturacion.findMany({
    where, orderBy: { id: 'desc' }, skip: (pagina - 1) * 20, take: 20
  })
  return NextResponse.json({ registros, reaperturas, pagina, paginas, total })
}

export async function PATCH(request: Request) {
  const usuario = await getCurrentUser()
  const permisos = await permisosEspeciales(usuario)
  if (!usuario || !permisos) return denegado()
  const body = await request.json().catch(() => null)
  const id = body?.id
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return denegado()
  if (body.accion === 'permisos') {
    if (!permisos.admin || typeof body.reabrir !== 'boolean' || typeof body.auditoria !== 'boolean') return denegado()
    const data = { reabrir: body.reabrir, auditoria: body.auditoria }
    if (!await prisma.user.findUnique({ where: { id }, select: { id: true } })) return denegado()
    await prisma.accesoFacturacion.upsert({ where: { usuarioId: id }, create: { usuarioId: id, ...data }, update: data })
    return NextResponse.json(data)
  }
  if (!permisos.reabrir || !['reabrir', 'cerrar'].includes(body.accion)) return denegado()
  const abrir = body.accion === 'reabrir'
  const novedad = typeof body.novedad === 'string' ? body.novedad.trim() : ''
  if (abrir && (!novedad || novedad.length > 1000)) {
    return NextResponse.json({ error: 'Indica una novedad de hasta 1000 caracteres.' }, { status: 400 })
  }
  try {
    const resultado = await transaccionSerializable(async tx => {
      const semana = await tx.semanaComercial.findUniqueOrThrow({ where: { id } })
      if ((!abrir && !semana.reaperturaId) || semanaCerrada(semana) !== abrir || semana.reaperturaId !== body.reaperturaId) throw new Error('Estado distinto')
      const registro = await auditar(tx, usuario, semana, abrir ? 'Reapertura' : 'Cierre', abrir ? { novedad } : {})
      await fijarCalificaciones(tx, semana.id)
      return tx.semanaComercial.update({ where: { id }, data: { cierreManual: !abrir, reaperturaId: abrir ? registro.id : null } })
    }, { timeout: 30000 })
    return NextResponse.json(resultado)
  } catch (error) {
    console.error('Cambio de estado de semana', error)
    return NextResponse.json({ error: 'No se pudo cambiar el estado. Recarga la semana e inténtalo de nuevo.' }, { status: 409 })
  }
}
