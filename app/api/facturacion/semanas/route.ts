import { auditar, fijarCalificaciones } from '@/lib/facturacion-control'
import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { transaccionSerializable } from '@/lib/transaccion-serializable'
import { getCurrentUser } from '@/lib/authorization'
import { puedeGestionarFacturacion } from '@/lib/facturacion-acceso'

export async function GET() {
  try {
    if (!puedeGestionarFacturacion(await getCurrentUser(), 'ver')) {
      return NextResponse.json({ success: false, error: 'Acceso denegado.' }, { status: 403 })
    }

    const semanas = await prisma.semanaComercial.findMany({
      orderBy: { fechaInicio: 'desc' }
    })
    return NextResponse.json({ success: true, data: semanas })
  } catch (error) {
    console.error('Error al cargar las semanas comerciales:', error)
    return NextResponse.json({ success: false, error: 'Error al cargar las semanas.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const usuario = await getCurrentUser()
    if (!usuario || !puedeGestionarFacturacion(usuario, 'crear')) {
      return NextResponse.json({ success: false, error: 'No tienes permiso para crear semanas.' }, { status: 403 })
    }

    const body: unknown = await request.json()
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Los datos de la semana no son válidos.' }, { status: 400 })
    }

    const data = body as Record<string, unknown>
    const nombre = typeof data.nombre === 'string' ? data.nombre.trim() : ''
    const fechaInicioTexto = typeof data.fechaInicio === 'string' ? data.fechaInicio : ''
    const fechaFinTexto = typeof data.fechaFin === 'string' ? data.fechaFin : ''
    const mes = typeof data.mes === 'string' ? data.mes.trim() : null
    if (!nombre || !fechaInicioTexto || !fechaFinTexto) {
      return NextResponse.json({ success: false, error: 'Completa el nombre y las fechas de la semana.' }, { status: 400 })
    }
    if (nombre.length > 120 || (mes && mes.length > 40)) {
      return NextResponse.json({ success: false, error: 'El nombre o el mes comercial supera la longitud permitida.' }, { status: 400 })
    }

    const datePattern = /^\d{4}-\d{2}-\d{2}$/
    if (!datePattern.test(fechaInicioTexto) || !datePattern.test(fechaFinTexto)) {
      return NextResponse.json({ success: false, error: 'El formato de fecha no es válido.' }, { status: 400 })
    }

    const fechaInicio = new Date(`${fechaInicioTexto}T12:00:00.000Z`)
    const fechaFin = new Date(`${fechaFinTexto}T12:00:00.000Z`)
    if (
      Number.isNaN(fechaInicio.getTime()) ||
      Number.isNaN(fechaFin.getTime()) ||
      fechaInicio.toISOString().slice(0, 10) !== fechaInicioTexto ||
      fechaFin.toISOString().slice(0, 10) !== fechaFinTexto
    ) {
      return NextResponse.json({ success: false, error: 'Las fechas ingresadas no son válidas.' }, { status: 400 })
    }
    if (fechaInicio > fechaFin) {
      return NextResponse.json({ success: false, error: 'La fecha de inicio no puede ser posterior a la fecha de fin.' }, { status: 400 })
    }

    const resultado = await transaccionSerializable(async tx => {
      const traslapada = await tx.semanaComercial.findFirst({
        where: { fechaInicio: { lte: fechaFin }, fechaFin: { gte: fechaInicio } }
      })
      if (traslapada) return { error: `Las fechas se cruzan con la semana "${traslapada.nombre}".` }

      const posterior = await tx.semanaComercial.findFirst({ where: { fechaInicio: { gt: fechaInicio } } })
      const semana = await tx.semanaComercial.create({
        data: { nombre, mes: mes || null, fechaInicio, fechaFin, cierreManual: !!posterior }
      })
      if (!posterior) {
        const anteriores = await tx.semanaComercial.findMany({
          where: { fechaInicio: { lt: fechaInicio }, cierreManual: false, reaperturaId: null }
        })
        for (const anterior of anteriores) {
          await fijarCalificaciones(tx, anterior.id)
          await tx.semanaComercial.update({ where: { id: anterior.id }, data: { cierreManual: true } })
          await auditar(tx, usuario, anterior, 'Cierre automático', { nuevaSemana: semana.nombre })
        }
      }
      const semanas = await tx.semanaComercial.findMany({ orderBy: { fechaInicio: 'desc' } })
      return { semana, semanas }
    }, { timeout: 30000 })
    if (!resultado.semana) return NextResponse.json({ success: false, error: resultado.error }, { status: 409 })
    return NextResponse.json({ success: true, data: resultado.semana, semanas: resultado.semanas }, { status: 201 })
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, error: 'El cuerpo de la solicitud no contiene JSON válido.' }, { status: 400 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ success: false, error: 'Otra operación cambió las semanas. Vuelve a intentar.' }, { status: 409 })
    }
    console.error('Error al crear la semana comercial:', error)
    return NextResponse.json({ success: false, error: 'Error al crear la semana comercial.' }, { status: 500 })
  }
}
