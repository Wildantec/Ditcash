import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { vendedorActivo } from '@/lib/usuario-activo'
import { getCurrentUser } from '@/lib/authorization'
import { puedeGestionarFacturacion } from '@/lib/facturacion-acceso'
import { auditar, incluirEvaluacion } from '@/lib/facturacion-control'
import { calificacionFacturacion, semanaCerrada, validarDatosPendiente, validarPendiente } from '@/lib/facturacion-pendientes'

function respuestaError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) return NextResponse.json({ success: false, error: 'La evaluación cambió mientras guardabas. Recarga e inténtalo de nuevo.' }, { status: 409 })
  if (error instanceof SyntaxError) return NextResponse.json({ success: false, error: 'Solicitud inválida.' }, { status: 400 })
  if (error instanceof Prisma.PrismaClientKnownRequestError) return NextResponse.json({ success: false, error: 'No se pudo guardar el pendiente.' }, { status: 500 })
  return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'No se pudo guardar el pendiente.' }, { status: 400 })
}

export async function POST(request: Request) {
  try {
    const usuario = await getCurrentUser()
    if (!usuario || (!puedeGestionarFacturacion(usuario, 'editar') && !puedeGestionarFacturacion(usuario, 'crear'))) {
      return NextResponse.json({ success: false, error: 'Sin permiso para registrar pendientes.' }, { status: 403 })
    }
    const body = await request.json()
    if (!body || typeof body !== 'object') throw new Error('Solicitud inválida.')
    const porId = Object.hasOwn(body, 'evaluacionId')
    const evaluacionId = porId ? validarPendiente(body).evaluacionId : null
    const datos = validarDatosPendiente(body)
    const semanaId = Number(body.semanaId)
    const vendedorId = Number(body.vendedorId)
    if (!porId && ![semanaId, vendedorId].every(id => Number.isSafeInteger(id) && id > 0 && id <= 2147483647)) {
      throw new Error('Selecciona una semana y un vendedor válidos.')
    }
    const data = await prisma.$transaction(async tx => {
      const existente = await tx.evaluacionVendedor.findUnique({
        where: evaluacionId === null ? { semanaId_vendedorId: { semanaId, vendedorId } } : { id: evaluacionId },
        include: incluirEvaluacion
      })
      if (porId && !existente) throw new Error('No se encontró la evaluación.')
      if (!puedeGestionarFacturacion(usuario, existente ? 'editar' : 'crear')) return null
      const semana = existente?.semana ?? await tx.semanaComercial.findUnique({ where: { id: semanaId } })
      if (!semana || semanaCerrada(semana)) throw new Error('Selecciona una semana abierta para registrar pendientes.')
      const vendedor = await tx.vendedor.findUnique({
        where: { id: existente?.vendedorId ?? vendedorId, ...vendedorActivo },
        select: { id: true, nombre: true, apellido: true }
      })
      if (!vendedor) throw new Error('El vendedor no existe o está inactivo.')
      const evaluacion = existente ?? await tx.evaluacionVendedor.create({ data: { semanaId, vendedorId } })
      const pendiente = await tx.pendienteFacturacion.create({
        data: { ...datos, evaluacionId: evaluacion.id, creadoPor: usuario.nombre || usuario.username }
      })
      await auditar(tx, usuario, semana, 'Pendiente registrado', { ...datos, evaluacionId: evaluacion.id, pendiente: pendiente.id }, vendedor)
      return tx.evaluacionVendedor.update({
        where: { id: evaluacion.id }, data: { revision: { increment: 1 } }, include: incluirEvaluacion
      })
    }, { isolationLevel: 'Serializable' })
    if (!data) return NextResponse.json({ success: false, error: 'Sin permiso para registrar pendientes en esta evaluación.' }, { status: 403 })
    return NextResponse.json({ success: true, data })
  } catch (error) { return respuestaError(error) }
}

export async function PATCH(request: Request) {
  try {
    const usuario = await getCurrentUser()
    if (!usuario || !puedeGestionarFacturacion(usuario, 'editar')) return NextResponse.json({ success: false, error: 'No tienes permiso para editar facturación.' }, { status: 403 })
    const body = await request.json()
    const id = Number(body?.id)
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('El pendiente no es válido.')
    const resultado = await prisma.$transaction(async tx => {
      const pendiente = await tx.pendienteFacturacion.findUnique({
        where: { id }, include: { evaluacion: { include: incluirEvaluacion } }
      })
      if (!pendiente || pendiente.regularizadoEn) throw new Error('Pendiente inexistente o ya regularizado. Recarga la semana.')
      const origen = pendiente.evaluacion
      const { vendedor, semana } = origen
      const detalle = {
        pendiente: id, referencia: pendiente.referencia, cantidad: pendiente.cantidad,
        valor: Number(pendiente.valor), motivo: pendiente.motivo
      }
      if (Object.hasOwn(body, 'motivo')) {
        if (semanaCerrada(semana)) throw new Error('No puedes editar pendientes en una semana cerrada.')
        const datos = validarDatosPendiente({ ...detalle, ...body })
        await tx.pendienteFacturacion.update({ where: { id }, data: datos })
        await auditar(tx, usuario, semana, 'Pendiente editado', {
          pendiente: id,
          cantidad: { antes: detalle.cantidad, despues: datos.cantidad },
          valor: { antes: detalle.valor, despues: datos.valor },
          motivo: { antes: detalle.motivo, despues: datos.motivo },
          referencia: { antes: detalle.referencia, despues: datos.referencia }
        }, vendedor)
        const data = await tx.evaluacionVendedor.update({
          where: { id: origen.id }, data: { revision: { increment: 1 } }, include: incluirEvaluacion
        })
        return { data, destino: null }
      }

      const traslado = Object.hasOwn(body, 'semanaDestinoId')
      const novedad = typeof body.novedad === 'string' ? body.novedad.trim() : ''
      let destino = origen
      if (traslado) {
        const semanaId = body.semanaDestinoId
        if (!Number.isSafeInteger(semanaId) || semanaId <= 0 || semanaId === semana.id || semanaId > 2147483647) {
          throw new Error('Selecciona otra semana.')
        }
        if (!novedad || novedad.length > 1000) throw new Error('Indica la novedad del traslado.')
        const otra = await tx.semanaComercial.findUnique({ where: { id: semanaId } })
        if (!otra || semanaCerrada(otra)) throw new Error('La semana de destino debe estar abierta.')
        const vendedorId = vendedor.id
        destino = await tx.evaluacionVendedor.findUnique({
          where: { semanaId_vendedorId: { semanaId, vendedorId } }, include: incluirEvaluacion
        }) ?? await tx.evaluacionVendedor.create({
          data: { vendedorId, semanaId }, include: incluirEvaluacion
        })
      }
      const numContratos = destino.numContratos + pendiente.cantidad
      const totalVentas = Math.round((destino.totalVentas + detalle.valor) * 100) / 100
      if (numContratos > 2147483647 || totalVentas >= 1e12) throw new Error('El total supera el límite permitido.')
      const tomado = await tx.pendienteFacturacion.updateMany({
        where: { id, regularizadoEn: null },
        data: {
          regularizadoEn: new Date(), regularizadoPor: usuario.nombre || usuario.username,
          destinoId: traslado ? destino.id : null, novedad: traslado ? novedad : null
        }
      })
      if (!tomado.count) throw new Error('El pendiente ya se sumó.')
      const cambioOrigen = {
        revision: { increment: 1 },
        ...(semanaCerrada(semana) ? { calificacionCierre: calificacionFacturacion(origen) } : {})
      }
      const origenActualizado = traslado ? await tx.evaluacionVendedor.update({
        where: { id: origen.id }, data: cambioOrigen, include: incluirEvaluacion
      }) : null
      const actualizada = await tx.evaluacionVendedor.update({
        where: { id: destino.id },
        data: { ...(traslado ? { revision: { increment: 1 } } : cambioOrigen), numContratos, totalVentas },
        include: incluirEvaluacion
      })
      await auditar(tx, usuario, semana, traslado ? 'Sumado a otra semana' : 'Regularizado en origen', {
        ...detalle, destino: destino.semana.nombre, semanaDestinoId: destino.semanaId,
        reaperturaDestino: destino.semana.reaperturaId, novedad: traslado ? novedad : null,
        numContratos: { antes: destino.numContratos, despues: numContratos },
        totalVentas: { antes: destino.totalVentas, despues: totalVentas }
      }, vendedor)
      return { data: origenActualizado ?? actualizada, destino: traslado ? actualizada : null }
    }, { isolationLevel: 'Serializable' })
    return NextResponse.json({ success: true, ...resultado })
  } catch (error) { return respuestaError(error) }
}

export async function DELETE(request: Request) {
  try {
    const usuario = await getCurrentUser()
    if (!usuario || !puedeGestionarFacturacion(usuario, 'eliminar')) {
      return NextResponse.json({ success: false, error: 'No tienes permiso para eliminar pendientes.' }, { status: 403 })
    }
    const body = await request.json()
    const id = Number(body?.id)
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) throw new Error('El pendiente no es válido.')
    const data = await prisma.$transaction(async tx => {
      const pendiente = await tx.pendienteFacturacion.findUnique({
        where: { id }, include: { evaluacion: { include: { semana: true, vendedor: true } } }
      })
      if (!pendiente || pendiente.regularizadoEn) throw new Error('Pendiente inexistente o ya regularizado. Recarga la semana.')
      const { semana, vendedor } = pendiente.evaluacion
      if (semanaCerrada(semana)) throw new Error('No puedes eliminar pendientes en una semana cerrada.')
      await tx.pendienteFacturacion.delete({ where: { id, regularizadoEn: null } })
      await auditar(tx, usuario, semana, 'Pendiente eliminado', {
        pendiente: id, cantidad: pendiente.cantidad, valor: Number(pendiente.valor),
        motivo: pendiente.motivo, referencia: pendiente.referencia
      }, vendedor)
      return tx.evaluacionVendedor.update({
        where: { id: pendiente.evaluacionId }, data: { revision: { increment: 1 } }, include: incluirEvaluacion
      })
    }, { isolationLevel: 'Serializable' })
    return NextResponse.json({ success: true, data })
  } catch (error) { return respuestaError(error) }
}
