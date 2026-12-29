import { categoriasEmpresa } from '@/lib/gastos-empresa'
import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getCurrentUser, userHasPermission, AccionPermiso } from '@/lib/authorization'
import { transaccionSerializable } from '@/lib/transaccion-serializable'

type Recurso = 'meses' | 'equipos' | 'reparaciones' | 'gastos-empresa' | 'cobros'
class DatosServicioTecnicoInvalidos extends Error { }
function exigir(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new DatosServicioTecnicoInvalidos(mensaje)
}
function idValido(valor: unknown) {
  const id = Number(valor)
  exigir(Number.isSafeInteger(id) && id > 0, 'Identificador inválido')
  return id
}
function dinero(valor: unknown) {
  exigir(valor !== null && valor !== undefined && valor !== '' && (typeof valor === 'number' || typeof valor === 'string'), 'Importe inválido')
  const numero = Number(valor)
  exigir(Number.isFinite(numero) && numero >= 0 && numero <= 999999999, 'El importe debe ser válido y no negativo')
  return Math.round(numero * 100) / 100
}
function texto(valor: unknown, obligatorio = false, maximo = 191) {
  exigir(typeof valor === 'string' && valor.trim().length <= maximo && (!obligatorio || valor.trim().length > 0), 'Texto vacío o demasiado largo')
  return valor.trim()
}
function solicitudValida(valor: unknown) {
  exigir(typeof valor === 'string' && /^[a-f0-9-]{36}$/i.test(valor), 'Identificador de cobro no valido')
  return valor
}
async function recepcionCobro(tx: Prisma.TransactionClient, valor: unknown) {
  exigir(typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor), 'Fecha de cobro inválida')
  const fecha = new Date(valor + 'T00:00:00.000Z')
  exigir(Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor, 'Fecha de cobro inválida')
  exigir(valor <= new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' }), 'No registres cobros futuros')
  const mes = await tx.mesServicioTecnico.findUnique({ where: { mesAnio: valor.slice(0, 7) } })
  exigir(mes?.estado === 'ABIERTO', 'El mes de recepción del cobro debe estar abierto')
  return { fecha, mesId: mes.id }
}
export async function servicioTecnicoAPI(req: Request, recurso: Recurso) {
  try {
    const usuario = await getCurrentUser()
    if (!usuario) return NextResponse.json({ success: false, error: 'Sesión requerida' }, { status: 401 })
    if (!userHasPermission(usuario, 'servicio_tecnico', 'ver')) return NextResponse.json({ success: false, error: 'Sin permiso' }, { status: 403 })
    const metodo = req.method
    if (metodo === 'GET') {
      const data = recurso === 'meses' ? await prisma.mesServicioTecnico.findMany({ orderBy: { mesAnio: 'desc' } })
        : recurso === 'equipos' ? await prisma.equipoServicioTecnico.findMany({ orderBy: { nombre: 'asc' } })
          : recurso === 'gastos-empresa' ? await prisma.gastoEmpresa.findMany({ orderBy: [{ fecha: 'desc' }, { id: 'desc' }] })
            : recurso === 'cobros' ? await prisma.cobroServicioTecnico.findMany({ orderBy: { fecha: 'desc' } })
              : await prisma.reparacionServicioTecnico.findMany({ include: { equipo: true, mes: true, cobros: true, ajustes: { orderBy: { creadoEn: 'desc' } } }, orderBy: { fecha: 'desc' } })
      return NextResponse.json({ success: true, data })
    }
    const body = metodo === 'DELETE' ? {} : await req.json()
    const accion: AccionPermiso = metodo === 'DELETE' ? 'eliminar' : metodo === 'PATCH' || (recurso === 'reparaciones' && body.id) ? 'editar' : 'crear'
    if (!userHasPermission(usuario, 'servicio_tecnico', accion)) return NextResponse.json({ success: false, error: 'Sin permiso para esta operación' }, { status: 403 })
    const data = await transaccionSerializable(async tx => {
      if (recurso === 'cobros') {
        exigir(metodo === 'POST' || metodo === 'PATCH', 'Operación no permitida')
        if (metodo === 'PATCH' && body.cobroId) {
          const cobro = await tx.cobroServicioTecnico.findUnique({ where: { id: idValido(body.cobroId) }, include: { mes: true } })
          exigir(cobro && cobro.reparacionId === idValido(body.reparacionId), 'Cobro no encontrado')
          exigir(cobro.mes.estado === 'ABIERTO', 'Reabre el mes del cobro antes de anularlo')
          exigir(!cobro.anuladoEn, 'Este cobro ya fue anulado')
          const motivoAnulacion = texto(body.motivo, true, 2000)
          return tx.cobroServicioTecnico.update({ where: { id: cobro.id }, data: { anuladoEn: new Date(), motivoAnulacion, usuarioAnulacionId: usuario.id } })
        }
        if (metodo === 'POST') {
          const existente = await tx.cobroServicioTecnico.findUnique({ where: { solicitudId: solicitudValida(body.solicitudId) } })
          if (existente) {
            exigir(existente.reparacionId === idValido(body.reparacionId), 'Referencia de cobro no valida')
            return existente
          }
        }
        const reparacion = await tx.reparacionServicioTecnico.findUnique({ where: { id: idValido(body.reparacionId) }, include: { cobros: true } })
        exigir(reparacion, 'Reparación no encontrada')
        const recibido = Math.round((reparacion.valorRecuperado + reparacion.cobros.filter(c => !c.anuladoEn).reduce((a, c) => a + Number(c.importe), 0)) * 100) / 100
        if (metodo === 'POST' && body.confirmarHistorico === true) {
          // El importe sale del dato guardado, nunca de la petición, y se pone en 0 en la misma transacción para no contarlo dos veces.
          const importe = Math.round(reparacion.valorRecuperado * 100) / 100
          exigir(importe > 0, 'La reparación no tiene un cobro histórico por confirmar')
          const recepcion = await recepcionCobro(tx, body.fecha)
          const cobro = await tx.cobroServicioTecnico.create({ data: { solicitudId: body.solicitudId, reparacionId: reparacion.id, ...recepcion, importe, comprobante: texto(body.comprobante || '') || null } })
          await tx.reparacionServicioTecnico.update({ where: { id: reparacion.id }, data: { valorRecuperado: 0 } })
          const condiciones = { valorACobrar: reparacion.valorACobrar === null ? null : Number(reparacion.valorACobrar), motivoSinCobro: reparacion.motivoSinCobro, fechaSinCobro: reparacion.fechaSinCobro?.toISOString() ?? null }
          await tx.ajusteCobroServicioTecnico.create({
            data: {
              reparacionId: reparacion.id, usuarioId: usuario.id,
              anterior: condiciones,
              nuevo: { ...condiciones, historicoConfirmado: { importe, fecha: body.fecha } }
            }
          })
          return cobro
        }
        if (metodo === 'PATCH') {
          const valorACobrar = body.valorACobrar === '' || body.valorACobrar === null ? null : dinero(body.valorACobrar)
          exigir(valorACobrar === null || valorACobrar >= recibido, 'El importe a cobrar no puede ser menor a lo recibido')
          const motivoSinCobro = body.sinCobro === true ? texto(body.motivo, true, 2000) : null
          const fechaSinCobro = motivoSinCobro ? reparacion.fechaSinCobro ?? new Date() : null
          await tx.ajusteCobroServicioTecnico.create({
            data: {
              reparacionId: reparacion.id, usuarioId: usuario.id,
              anterior: { valorACobrar: reparacion.valorACobrar === null ? null : Number(reparacion.valorACobrar), motivoSinCobro: reparacion.motivoSinCobro, fechaSinCobro: reparacion.fechaSinCobro?.toISOString() ?? null },
              nuevo: { valorACobrar, motivoSinCobro, fechaSinCobro: fechaSinCobro?.toISOString() ?? null }
            }
          })
          return tx.reparacionServicioTecnico.update({ where: { id: reparacion.id }, data: { valorACobrar, motivoSinCobro, fechaSinCobro } })
        }
        exigir(!reparacion.motivoSinCobro, 'La reparación tiene un saldo asumido autorizado')
        exigir(reparacion.valorACobrar !== null, 'Define primero el importe total a cobrar')
        const recepcion = await recepcionCobro(tx, body.fecha)
        const importe = dinero(body.importe)
        exigir(importe > 0 && Math.round((recibido + importe) * 100) <= Math.round(Number(reparacion.valorACobrar) * 100), 'El cobro debe ser positivo y no superar el pendiente; ajusta el importe total si corresponde')
        return tx.cobroServicioTecnico.create({ data: { solicitudId: body.solicitudId, reparacionId: reparacion.id, ...recepcion, importe, comprobante: texto(body.comprobante || '') || null } })
      }
      if (recurso === 'gastos-empresa') {
        if (metodo === 'DELETE') return tx.gastoEmpresa.delete({ where: { id: idValido(new URL(req.url).searchParams.get('id')) } })
        exigir(typeof body?.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.fecha), 'Fecha inválida')
        const fecha = new Date(body.fecha + 'T00:00:00.000Z')
        exigir(Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === body.fecha, 'Fecha inválida')
        exigir(categoriasEmpresa.includes(body.categoria), 'Selecciona una categoría válida')
        const valor = dinero(body.valor)
        exigir(valor > 0, 'El valor del gasto debe ser mayor que cero')
        const datos = {
          fecha, valor, categoria: body.categoria, concepto: texto(body.concepto, true),
          descripcion: texto(body.descripcion ?? '', false, 2000) || null,
          proveedor: texto(body.proveedor ?? '') || null,
          comprobante: texto(body.comprobante ?? '') || null,
          observacion: texto(body.observacion ?? '', false, 2000) || null
        }
        return metodo === 'PATCH'
          ? tx.gastoEmpresa.update({ where: { id: idValido(body.id) }, data: datos })
          : tx.gastoEmpresa.create({ data: datos })
      }
      if (recurso === 'equipos') {
        if (metodo === 'DELETE') return tx.equipoServicioTecnico.update({ where: { id: idValido(new URL(req.url).searchParams.get('id')) }, data: { habilitado: false } })
        const nombre = texto(body.nombre, true).toUpperCase()
        if (metodo === 'PATCH') return tx.equipoServicioTecnico.update({ where: { id: idValido(body.id) }, data: { nombre } })
        return tx.equipoServicioTecnico.upsert({ where: { nombre }, create: { nombre }, update: { habilitado: true } })
      }
      if (recurso === 'meses') {
        if (metodo === 'PATCH') {
          exigir(body.estado === undefined || ['ABIERTO', 'CERRADO'].includes(body.estado), 'Estado inválido')
          exigir(body.estado !== undefined || body.presupuesto !== undefined, 'No hay cambios')
          return tx.mesServicioTecnico.update({ where: { id: idValido(body.id) }, data: { ...(body.estado !== undefined ? { estado: body.estado } : {}), ...(body.presupuesto !== undefined ? { presupuesto: dinero(body.presupuesto) } : {}) } })
        }
        exigir(typeof body.mesAnio === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(body.mesAnio), 'Mes inválido')
        return tx.mesServicioTecnico.create({ data: { mesAnio: body.mesAnio, presupuesto: dinero(body.presupuesto) } })
      }
      if (metodo === 'DELETE') {
        const registro = await tx.reparacionServicioTecnico.findUnique({ where: { id: idValido(new URL(req.url).searchParams.get('id')) }, include: { mes: true, cobros: true } })
        exigir(registro?.mes.estado === 'ABIERTO' && !registro.cobros.length && !registro.valorRecuperado, 'No se puede eliminar una reparación cerrada o con cobros')
        await tx.ajusteCobroServicioTecnico.deleteMany({ where: { reparacionId: registro.id } })
        return tx.reparacionServicioTecnico.delete({ where: { id: registro.id } })
      }
      const yaPagada = !body.id && body.pagado === true
      if (yaPagada) {
        // Un reintento del mismo envío no debe duplicar la reparación ni su cobro.
        const existente = await tx.cobroServicioTecnico.findUnique({ where: { solicitudId: solicitudValida(body.solicitudId) }, include: { reparacion: true } })
        if (existente) return existente.reparacion
      }
      const mesId = idValido(body.mesId)
      const mes = await tx.mesServicioTecnico.findUnique({ where: { id: mesId } })
      exigir(mes?.estado === 'ABIERTO', 'Reabre el mes antes de registrar o editar reparaciones')
      const anterior = body.id ? await tx.reparacionServicioTecnico.findUnique({ where: { id: idValido(body.id) } }) : null
      if (body.id) exigir(anterior && anterior.mesId === mesId, 'Edita la reparación dentro de su mes original')
      const equipoId = idValido(body.equipoId)
      const equipo = await tx.equipoServicioTecnico.findUnique({ where: { id: equipoId } })
      exigir(equipo && (equipo.habilitado || anterior?.equipoId === equipoId), 'Selecciona un producto habilitado')
      exigir(typeof body.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.fecha), 'Fecha inválida')
      const fecha = new Date(body.fecha + 'T00:00:00.000Z')
      exigir(Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === body.fecha, 'Fecha inválida')
      const valorGastado = dinero(body.valorGastado)
      const valorRecuperado = anterior?.valorRecuperado ?? 0
      const valorACobrar = body.valorACobrar === '' || body.valorACobrar == null ? null : dinero(body.valorACobrar)
      exigir(!yaPagada || (valorACobrar !== null && valorACobrar > 0), 'Indica el total cobrado para registrar la reparación como pagada')
      const cobros = anterior ? await tx.cobroServicioTecnico.aggregate({ where: { reparacionId: anterior.id, anuladoEn: null }, _sum: { importe: true } }) : null
      exigir(valorACobrar === null || valorACobrar >= valorRecuperado + Number(cobros?._sum.importe || 0), 'El total a cobrar no puede ser menor a lo recibido')
      exigir(fecha.toISOString().slice(0, 7) === mes.mesAnio, 'La fecha debe pertenecer al mes operativo')
      const resultadoNeto = Math.round((valorRecuperado - valorGastado) * 100) / 100
      const datos = { valorACobrar, mesId, equipoId, fecha, cliente: texto(body.cliente, true), descripcion: texto(body.descripcion || '', false, 10000), comprobante: texto(body.comprobante || ''), valorGastado, valorRecuperado, resultadoNeto, estadoRentabilidad: resultadoNeto > 0 ? 'GANANCIA' : resultadoNeto < 0 ? 'PERDIDA' : 'EMPATE' }
      const registro = anterior ? await tx.reparacionServicioTecnico.update({ where: { id: anterior.id }, data: datos }) : await tx.reparacionServicioTecnico.create({ data: datos })
      if (!anterior || Number(anterior.valorACobrar) !== Number(valorACobrar) || (anterior.valorACobrar === null) !== (valorACobrar === null)) {
        await tx.ajusteCobroServicioTecnico.create({
          data: {
            reparacionId: registro.id, usuarioId: usuario.id,
            anterior: { valorACobrar: anterior?.valorACobrar === undefined || anterior.valorACobrar === null ? null : Number(anterior.valorACobrar), motivoSinCobro: anterior?.motivoSinCobro ?? null, fechaSinCobro: anterior?.fechaSinCobro?.toISOString() ?? null },
            nuevo: { valorACobrar, motivoSinCobro: registro.motivoSinCobro, fechaSinCobro: registro.fechaSinCobro?.toISOString() ?? null }
          }
        })
      }
      if (yaPagada && valorACobrar !== null) {
        const recepcion = await recepcionCobro(tx, body.fechaCobro)
        await tx.cobroServicioTecnico.create({ data: { solicitudId: body.solicitudId, reparacionId: registro.id, ...recepcion, importe: valorACobrar, comprobante: texto(body.comprobanteCobro || '') || null } })
      }
      return registro
    })
    return NextResponse.json({ success: true, data })
  } catch (error) {
    console.error('Servicio técnico:', error)
    const mensajesPrisma: Record<string, string> = {
      P2002: 'El mes o producto ya existe',
      P2025: 'Registro no encontrado',
      P2034: 'Otra operación modificó estos datos. Vuelve a intentar.'
    }
    const mensajePrisma = error instanceof Prisma.PrismaClientKnownRequestError ? mensajesPrisma[error.code] : undefined
    const mensaje = error instanceof DatosServicioTecnicoInvalidos ? error.message
      : mensajePrisma || 'No se pudo completar la operación de Servicio Técnico. Intenta nuevamente.'
    const status = error instanceof DatosServicioTecnicoInvalidos || mensajePrisma ? 400 : 500
    return NextResponse.json({ success: false, error: mensaje }, { status })
  }
}
