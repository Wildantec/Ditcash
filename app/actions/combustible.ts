'use server'

import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { currentUserHasPermission, getCurrentUser } from '@/lib/authorization'
import { usuarioActivo } from '@/lib/usuario-activo'
import { validarServicio } from '@/lib/control-aceite'
import { transaccionSerializable } from '@/lib/transaccion-serializable'

async function validarAccionSesion(moduloId: string, accion: 'ver' | 'crear' | 'editar' | 'eliminar') {
  return currentUserHasPermission(moduloId, accion)
}

async function buscarFacturaRegistrada(numero: string, gasolineraId: number) {
  const factura = await prisma.registroCombustible.findFirst({
    where: { gasolineraId, numFactura: numero },
    include: {
      user: {
        select: {
          id: true,
          nombre: true,
          vendedor: { select: { nombre: true, apellido: true } }
        },
      },
      gasolinera: {
        select: { nombre: true }
      }
    }
  })

  if (!factura) return null
  const nombreResponsable = factura.user.vendedor
    ? `${factura.user.vendedor.nombre} ${factura.user.vendedor.apellido || ''}`.trim()
    : factura.user.nombre

  return {
    numero,
    responsable: nombreResponsable || `usuario #${factura.user.id}`,
    estacion: factura.gasolinera.nombre
  }
}

function mensajeFacturaRegistrada(factura: { numero: string; responsable: string; estacion: string }) {
  return `La factura ${factura.numero} ya está registrada para ${factura.estacion} a nombre de ${factura.responsable}.`
}

function crearClaveFacturaConvenio(gasolineraId: number, numero: string) {
  return createHash('sha256')
    .update(`${gasolineraId}:${numero.trim().toUpperCase()}`)
    .digest('hex')
}

export async function registrarCierreRutaDiario(data: {
  userId: number
  placaCarro: string
  kmRecorridos: number
}) {
  try {
    const usuarioActual = await getCurrentUser()
    const autorizado = await validarAccionSesion('vehiculos', 'crear')
    if (!usuarioActual || !autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para REGISTRAR cierre de rutas.' }
    }

    const placaNormalizada = data.placaCarro.toUpperCase().trim()

    const vehiculo = await prisma.vehiculo.findFirst({
      where: {
        placa: placaNormalizada,
        asignaciones: {
          some: { userId: usuarioActual.id, fechaFin: null }
        }
      }
    })
    
    if (!vehiculo) {
      return { success: false, error: 'El vehículo con esa placa no está registrado en Ditcash.' }
    }

    const rutaActiva = await prisma.registroRutaDiaria.findFirst({
      where: {
        userId: usuarioActual.id,
        placaCarro: placaNormalizada,
        procesado: false,
        kmRecorridos: 0
      },
      orderBy: { createdAt: 'desc' }
    })

    if (!rutaActiva) {
      return { success: false, error: 'No se encontró una ruta matutina activa para cerrar en este vehículo.' }
    }

    const nuevoKmActual = vehiculo.kmActual + data.kmRecorridos
    const kmDesdeUltimoAceite = nuevoKmActual - (vehiculo.kmUltimoAceite || 0)
    const dispararAlerta = kmDesdeUltimoAceite >= vehiculo.intervaloAlerta

    await prisma.$transaction([
      prisma.registroRutaDiaria.update({
        where: { id: rutaActiva.id },
        data: {
          kmRecorridos: data.kmRecorridos,
          procesado: true
        }
      }),
      prisma.vehiculo.update({
        where: { id: vehiculo.id },
        data: {
          kmActual: nuevoKmActual,
          alertaMantenimiento: dispararAlerta
        }
      })
    ])

    revalidatePath('/dashboard/combustible/mantenimiento')
    return { success: true, mensaje: `Jornada finalizada. Se registraron ${data.kmRecorridos.toFixed(2)} KM de recorrido automático.` }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function registrarFacturaCombustible(data: {
  id?: number              
  userId?: number
  chofer?: string          
  placaCarro: string      
  gasolineraId: number    
  nombreEstacionManual?: string
  numFactura: string     
  precioTotal: number    
  galones: number        
  fechaFactura: Date      
  metodoPago: string
}) {
  let finalGasolineraId: number | null = null
  let numeracionIngresada = ''
  let fueraDeConvenio = false
  try {
    if (data.id) {
      return await editarFacturaCombustibleAction(data.id, data);
    }

    const autorizado = await validarAccionSesion('facturas_comb', 'crear')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para REGISTRAR facturas de combustible.' }
    }

    const responsable = data.userId && await prisma.user.findUnique({ where: { id: data.userId, ...usuarioActivo } })
    if (!responsable) return { success: false, error: 'Selecciona un responsable activo.' }
    const finalUserId = responsable.id

    numeracionIngresada = data.numFactura.trim().toUpperCase()

    let vehiculo = await prisma.vehiculo.findFirst();
    if (!vehiculo) {
      vehiculo = await prisma.vehiculo.create({
        data: { placa: "DIT-000", marcaModelo: "INTERNO" }
      });
    }

    finalGasolineraId = data.gasolineraId;
    fueraDeConvenio = data.metodoPago === 'NO CONVENIO';

    if (fueraDeConvenio) {
      const nombreEstacion = data.nombreEstacionManual?.trim().toUpperCase() || 'ESTACIÓN EXTERNA';
      let gasolineraExterna = await prisma.gasolinera.findFirst({ where: { nombre: nombreEstacion } });
      
      if (!gasolineraExterna) {
        gasolineraExterna = await prisma.gasolinera.create({
          data: {
            nombre: nombreEstacion,
            tieneConvenio: false
          }
        });
      }
      finalGasolineraId = gasolineraExterna.id;
    } else {
      const gasolineraReferencia = await prisma.gasolinera.findUnique({ where: { id: data.gasolineraId } });
      if (!gasolineraReferencia) return { success: false, error: 'La estación con convenio seleccionada no existe.' };

      const todasLasAcreditaciones = await prisma.gasolinera.findMany({
        where: { nombre: gasolineraReferencia.nombre, tieneConvenio: true }
      });

      const saldoConsolidado = todasLasAcreditaciones.reduce((sum, item) => sum + Number(item.montoActual || 0), 0);

      if (saldoConsolidado < data.precioTotal) {
        return { success: false, error: `Transacción denegada. El saldo disponible de la estación ${gasolineraReferencia.nombre} ($${saldoConsolidado.toFixed(2)}) es insuficiente.` };
      }
    }

    if (!fueraDeConvenio && numeracionIngresada) {
      const facturaExistente = await buscarFacturaRegistrada(numeracionIngresada, finalGasolineraId)
      if (facturaExistente) {
        return { success: false, error: mensajeFacturaRegistrada(facturaExistente) }
      }
    }

    let numeracionFinal = numeracionIngresada;
    if (!numeracionFinal) {
      const prefijo = fueraDeConvenio ? 'EXT' : 'CONV';
      const totalRegistros = await prisma.registroCombustible.count({ where: { metodoPago: data.metodoPago } });
      numeracionFinal = `${prefijo}-SEC-${String(totalRegistros + 1).padStart(6, '0')}`;
    }

    await prisma.registroCombustible.create({
      data: {
        userId: finalUserId,
        vehiculoId: vehiculo.id,
        gasolineraId: finalGasolineraId,
        kmRecorridos: 0,
        precioTotal: data.precioTotal,
        galones: 0,
        numFactura: numeracionFinal,
        claveFacturaConvenio: fueraDeConvenio
          ? null
          : crearClaveFacturaConvenio(finalGasolineraId, numeracionFinal),
        fueraDeConvenio: fueraDeConvenio,
        metodoPago: data.metodoPago,
        fechaFactura: data.fechaFactura
      }
    });

    if (!fueraDeConvenio) {
      const estacionBase = await prisma.gasolinera.findUnique({ where: { id: finalGasolineraId } });
      if (estacionBase) {
        const bolsasConSaldo = await prisma.gasolinera.findMany({
          where: { nombre: estacionBase.nombre, tieneConvenio: true, montoActual: { gt: 0 } },
          orderBy: { createdAt: 'asc' } 
        });

        let saldoADescontar = data.precioTotal;

        for (const bolsa of bolsasConSaldo) {
          if (saldoADescontar <= 0) break;

          if (bolsa.montoActual >= saldoADescontar) {
            await prisma.gasolinera.update({
              where: { id: bolsa.id },
              data: { montoActual: { decrement: saldoADescontar } }
            });
            saldoADescontar = 0;
          } else {
            saldoADescontar -= bolsa.montoActual;
            await prisma.gasolinera.update({
              where: { id: bolsa.id },
              data: { montoActual: 0 }
            });
          }
        }
      }
    }

    revalidatePath('/dashboard/combustible/facturas');
    revalidatePath('/dashboard/combustible/estaciones');
    return { success: true };
  } catch (error: unknown) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2002' &&
      !fueraDeConvenio
    ) {
      const numero = numeracionIngresada || data.numFactura.trim().toUpperCase()
      const facturaExistente = numero && finalGasolineraId
        ? await buscarFacturaRegistrada(numero, finalGasolineraId)
        : null
      if (facturaExistente) {
        return { success: false, error: mensajeFacturaRegistrada(facturaExistente) }
      }
      return { success: false, error: 'Ya existe una factura con ese número para esta estación.' }
    }
    return { success: false, error: error instanceof Error ? error.message : 'No se pudo registrar la factura.' };
  }
}

export async function crearVehiculoAction(data: { 
  placa: string; 
  marcaModelo: string; 
  kmActual: number; 
  userId?: number 
}) {
  try {
    const autorizado = await validarAccionSesion('vehiculos', 'crear')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para CREAR vehículos.' }
    }

    const placaNormalizada = data.placa.toUpperCase().trim()
    const existente = await prisma.vehiculo.findUnique({ where: { placa: placaNormalizada } })
    if (existente) return { success: false, error: 'Esta placa ya está registrada.' }
    
    const usuario = data.userId ? await prisma.user.findUnique({ where: { id: data.userId, ...usuarioActivo } }) : null
    if (data.userId && !usuario) return { success: false, error: 'Selecciona un conductor activo.' }

    const nuevoVehiculo = await prisma.vehiculo.create({
      data: {
        placa: placaNormalizada,
        marcaModelo: data.marcaModelo.toUpperCase().trim(),
        kmActual: data.kmActual,
        kmUltimoAceite: data.kmActual,
        tallerMantenimiento: "INGRESO INICIAL",
        numFacturaMantenimiento: "S/N"
      }
    })
    
    let nombreChofer = "SIN ASIGNAR"
    if (usuario) {
      nombreChofer = usuario.nombre || usuario.username

      await prisma.asignacionVehiculo.create({
        data: { userId: usuario.id, vehiculoId: nuevoVehiculo.id, kmEntrega: data.kmActual }
      })
    }

    await prisma.kardexVehiculo.create({
      data: {
        vehiculoId: nuevoVehiculo.id,
        tipoMovimiento: "INGRESO",
        kmEnEseMomento: data.kmActual,
        kmMantenimiento: data.kmActual,
        costoTransaccion: 0,
        taller: "ALTA SISTEMA",
        factura: "S/N",
        choferEnEseMomento: nombreChofer.toUpperCase(),
        observaciones: "ALTA INICIAL DE LA UNIDAD EN EL PANEL"
      }
    })

    revalidatePath('/dashboard/combustible/mantenimiento')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function registrarMantenimientoAction(data: {
  placa: string;
  kmMantenimiento: number | null;
  esCambioAceite: boolean;
  taller: string;
  factura: string;
  costo: number;
  fechaFactura: Date;
  descripcion: string;
}) {
  try {
    const autorizado = await validarAccionSesion('vehiculos', 'crear')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para REGISTRAR mantenimientos.' }
    }

    validarServicio(data)
    const fecha = new Date(data.fechaFactura)
    const registro = await transaccionSerializable(async tx => {
      const vehiculo = await tx.vehiculo.findUnique({
        where: { placa: data.placa.trim().toUpperCase() },
        include: { asignaciones: { where: { fechaFin: null }, include: { user: true } } }
      })
      if (!vehiculo) throw new Error('Vehículo no encontrado.')

      const ultimoAceite = await tx.kardexVehiculo.findFirst({
        where: { vehiculoId: vehiculo.id, esCambioAceite: true },
        orderBy: [{ fechaTransaccion: 'desc' }, { id: 'desc' }]
      })
      if (data.esCambioAceite) {
        const anterior = await tx.kardexVehiculo.findFirst({
          where: { vehiculoId: vehiculo.id, esCambioAceite: true, fechaTransaccion: { lte: fecha } },
          orderBy: [{ fechaTransaccion: 'desc' }, { id: 'desc' }]
        })
        const siguiente = await tx.kardexVehiculo.findFirst({
          where: { vehiculoId: vehiculo.id, esCambioAceite: true, fechaTransaccion: { gt: fecha } },
          orderBy: [{ fechaTransaccion: 'asc' }, { id: 'asc' }]
        })
        const km = data.kmMantenimiento!
        if ((anterior?.kilometrajeServicio != null && km < anterior.kilometrajeServicio) ||
            (siguiente?.kilometrajeServicio != null && km > siguiente.kilometrajeServicio)) {
          throw new Error('El kilometraje no concuerda con los cambios de aceite anteriores o posteriores.')
        }
      }
      const actual = Math.max(vehiculo.kmActual, data.kmMantenimiento ?? vehiculo.kmActual)
      const esUltimoAceite = data.esCambioAceite && (!ultimoAceite || fecha >= ultimoAceite.fechaTransaccion)
      const baseAceite = esUltimoAceite ? data.kmMantenimiento! : vehiculo.kmUltimoAceite
      const ultimoServicio = await tx.kardexVehiculo.findFirst({
        where: { vehiculoId: vehiculo.id, tipoMovimiento: 'MANTENIMIENTO' },
        orderBy: [{ fechaTransaccion: 'desc' }, { id: 'desc' }]
      })
      const esUltimoServicio = !ultimoServicio || fecha >= ultimoServicio.fechaTransaccion

      await tx.vehiculo.update({ where: { id: vehiculo.id }, data: {
        kmActual: actual,
        ...(esUltimoAceite ? { kmUltimoAceite: baseAceite } : {}),
        alertaMantenimiento: actual - baseAceite >= vehiculo.intervaloAlerta,
        ...(esUltimoServicio ? {
          tallerMantenimiento: data.taller.toUpperCase().trim(),
          numFacturaMantenimiento: data.factura.toUpperCase().trim() || 'S/N',
          costoUltimoMantenimiento: data.costo,
          fechaMantenimiento: fecha
        } : {})
      } })
      return tx.kardexVehiculo.create({ data: {
        vehiculoId: vehiculo.id,
        fechaTransaccion: fecha,
        tipoMovimiento: 'MANTENIMIENTO',
        esCambioAceite: data.esCambioAceite,
        kilometrajeServicio: data.kmMantenimiento,
        kmEnEseMomento: data.kmMantenimiento ?? vehiculo.kmActual,
        kmMantenimiento: Math.min(vehiculo.kmActual, data.kmMantenimiento ?? vehiculo.kmActual),
        costoTransaccion: data.costo,
        taller: data.taller.toUpperCase().trim(),
        factura: data.factura.toUpperCase().trim() || 'S/N',
        choferEnEseMomento: (vehiculo.asignaciones[0]?.user?.nombre || 'SIN ASIGNAR').toUpperCase(),
        observaciones: data.descripcion.toUpperCase().trim()
      }, include: { vehiculo: { include: { asignaciones: { where: { fechaFin: null }, include: { user: true } } } } } })
    })

    revalidatePath('/dashboard/combustible/vehiculos')
    revalidatePath('/dashboard/control-flota')
    revalidatePath('/dashboard')
    return { success: true, registro }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function actualizarIntervaloAceiteAction(vehiculoId: number, intervalo: number) {
  try {
    if (!await validarAccionSesion('vehiculos', 'editar')) return { success: false, error: 'No tienes permiso para editar el intervalo.' }
    if (!Number.isSafeInteger(intervalo) || intervalo <= 0) return { success: false, error: 'Ingresa un intervalo entero mayor a cero.' }
    await transaccionSerializable(async tx => {
      const vehiculo = await tx.vehiculo.findUniqueOrThrow({ where: { id: vehiculoId } })
      await tx.vehiculo.update({ where: { id: vehiculoId }, data: {
        intervaloAlerta: intervalo,
        alertaMantenimiento: vehiculo.kmActual - vehiculo.kmUltimoAceite >= intervalo
      } })
    })
    revalidatePath('/dashboard/combustible/vehiculos')
    revalidatePath('/dashboard/control-flota')
    revalidatePath('/dashboard')
    return { success: true }
  } catch {
    return { success: false, error: 'No se pudo actualizar el intervalo.' }
  }
}

export async function editarVehiculoAction(
  id: number, 
  data: { 
    placa: string; 
    marcaModelo: string; 
    kmActual: number;
    kmRecorridosInput?: number;
    userId?: number 
  }
) {
  try {
    const autorizado = await validarAccionSesion('vehiculos', 'editar')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para EDITAR vehículos.' }
    }

    const placaNormalizada = data.placa.toUpperCase().trim()
    const vehiculoBase = await prisma.vehiculo.findUnique({ 
      where: { id },
      include: { asignaciones: { where: { fechaFin: null }, include: { user: true } } }
    })
    if (!vehiculoBase) return { success: false, error: 'El vehículo no existe.' }

    const reasignar = data.userId && data.userId !== vehiculoBase.asignaciones[0]?.userId
    const nuevoChoferUser = reasignar
      ? await prisma.user.findUnique({ where: { id: data.userId, ...usuarioActivo } })
      : null
    if (reasignar && !nuevoChoferUser) return { success: false, error: 'Selecciona un conductor activo.' }

    const kmRecorridos = data.kmRecorridosInput ?? 0
    const nuevoKmActualCalculado = kmRecorridos > 0 ? vehiculoBase.kmActual + kmRecorridos : data.kmActual

    await prisma.vehiculo.update({
      where: { id },
      data: {
        placa: placaNormalizada,
        marcaModelo: data.marcaModelo.toUpperCase().trim(),
        kmActual: nuevoKmActualCalculado
      }
    })

    let tipoMov = "ACTUALIZACION_KM"
    let txtObs = kmRecorridos > 0 
      ? `ACTUALIZACIÓN DE KILÓMETROS. ENTRADA DE RUTAS: ${kmRecorridos} KM`
      : `MODIFICACIÓN MANUAL DE REGISTRO / DATOS DE UNIDAD`
    
    let nombreChofer = vehiculoBase.asignaciones?.[0]?.user?.nombre || "SIN ASIGNAR"

    if (nuevoChoferUser) {
      tipoMov = "CAMBIO_CHOFER"
      if (vehiculoBase.asignaciones?.[0]) {
        await prisma.asignacionVehiculo.update({
          where: { id: vehiculoBase.asignaciones[0].id },
          data: { fechaFin: new Date(), kmRecepcion: nuevoKmActualCalculado }
        })
      }
      nombreChofer = nuevoChoferUser.nombre || nuevoChoferUser.username
      txtObs = `REASIGNACIÓN DE CONDUCTOR: ${nombreChofer.toUpperCase()}`

      await prisma.asignacionVehiculo.create({
        data: { userId: nuevoChoferUser.id, vehiculoId: id, kmEntrega: nuevoKmActualCalculado }
      })
    }

    await prisma.kardexVehiculo.create({
      data: {
        vehiculoId: id,
        tipoMovimiento: tipoMov,
        kmEnEseMomento: nuevoKmActualCalculado,
        kmMantenimiento: nuevoKmActualCalculado,
        costoTransaccion: 0,
        choferEnEseMomento: nombreChofer.toUpperCase(),
        observaciones: txtObs
      }
    })

    revalidatePath('/dashboard/combustible/mantenimiento')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

// 🛡️ Eliminar Vehículo (Requiere permiso 'eliminar' en módulo 'vehiculos')
export async function eliminarVehiculoAction(id: number) {
  try {
    const autorizado = await validarAccionSesion('vehiculos', 'eliminar')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para ELIMINAR vehículos.' }
    }

    await prisma.vehiculo.delete({ where: { id } })
    revalidatePath('/dashboard/combustible/mantenimiento')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: 'No se puede eliminar el vehículo porque contiene historiales vinculados.' }
  }
}

export async function crearGasolineraAction(data: { 
  nombre: string; 
  numFactura: string; 
  tieneConvenio: boolean; 
  montoRecarga?: number;
  createdAt?: Date;
}) {
  try {
    const autorizado = await validarAccionSesion('estaciones', 'crear')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para CREAR estaciones de combustible.' }
    }

    const totalRecarga = data.tieneConvenio ? (data.montoRecarga ?? 0) : 0
    await prisma.gasolinera.create({
      data: {
        nombre: data.nombre.toUpperCase().trim(),
        numFactura: data.numFactura.toUpperCase().trim(),
        tieneConvenio: data.tieneConvenio,
        montoRecarga: totalRecarga,
        montoActual: totalRecarga,
        ...(data.createdAt && { createdAt: new Date(data.createdAt) })
      }
    })
    revalidatePath('/dashboard/combustible/estaciones')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function editarGasolineraAction(
  id: number, 
  payload: { 
    nombre: string; 
    numFactura: string; 
    tieneConvenio: boolean; 
    montoRecarga?: number;
    createdAt?: Date;
  }
) {
  try {
    const autorizado = await validarAccionSesion('estaciones', 'editar')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para EDITAR estaciones de combustible.' }
    }

    const totalRecarga = payload.tieneConvenio ? (payload.montoRecarga ?? 0) : 0
    
    await prisma.gasolinera.update({
      where: { id: Number(id) },
      data: {
        nombre: payload.nombre.toUpperCase().trim(),
        numFactura: payload.numFactura.toUpperCase().trim(), 
        tieneConvenio: payload.tieneConvenio,
        montoRecarga: totalRecarga,
        montoActual: totalRecarga,
        ...(payload.createdAt && { createdAt: new Date(payload.createdAt) })
      }
    })
    revalidatePath('/dashboard/combustible/estaciones')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function eliminarGasolineraAction(id: number) {
  try {
    const autorizado = await validarAccionSesion('estaciones', 'eliminar')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para ELIMINAR estaciones de combustible.' }
    }

    await prisma.gasolinera.delete({ where: { id } })
    revalidatePath('/dashboard/combustible/estaciones')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: 'No se puede eliminar la estación porque contiene historiales vinculados.' }
  }
}
export async function editarFacturaCombustibleAction(id: number, data: any) {
  try {
    const autorizado = await validarAccionSesion('facturas_comb', 'editar')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para EDITAR facturas de combustible.' }
    }

    const facturaVieja = await prisma.registroCombustible.findUnique({ where: { id: Number(id) } });
    if (!facturaVieja) return { success: false, error: 'El registro no existe.' };

    // 1. Resolver el nuevo UserId / Vendedor si cambió
    const finalUserId = data.userId ?? facturaVieja.userId
    if (finalUserId !== facturaVieja.userId &&
        !await prisma.user.findUnique({ where: { id: finalUserId, ...usuarioActivo }, select: { id: true } })) {
      return { success: false, error: 'Selecciona un responsable activo.' }
    }

    // 2. Reintegrar temporalmente el monto anterior para calcular disponibilidades reales
    if (!facturaVieja.fueraDeConvenio && facturaVieja.gasolineraId) {
      await prisma.gasolinera.update({
        where: { id: facturaVieja.gasolineraId },
        data: { montoActual: { increment: facturaVieja.precioTotal } }
      });
    }

    let finalGasolineraId = data.gasolineraId;
    let fueraDeConvenio = data.metodoPago === 'NO CONVENIO';

    if (fueraDeConvenio) {
      const nombreEstacion = data.nombreEstacionManual?.trim().toUpperCase() || 'ESTACIÓN EXTERNA';
      let gasolineraExterna = await prisma.gasolinera.findFirst({ where: { nombre: nombreEstacion } });
      if (!gasolineraExterna) {
        gasolineraExterna = await prisma.gasolinera.create({
          data: { nombre: nombreEstacion, tieneConvenio: false }
        });
      }
      finalGasolineraId = gasolineraExterna.id;
    } else {
      const gasolineraReferencia = await prisma.gasolinera.findUnique({ where: { id: data.gasolineraId } });
      if (!gasolineraReferencia) {
        // Revertir reembolso si falla
        if (!facturaVieja.fueraDeConvenio && facturaVieja.gasolineraId) {
          await prisma.gasolinera.update({
            where: { id: facturaVieja.gasolineraId },
            data: { montoActual: { decrement: facturaVieja.precioTotal } }
          });
        }
        return { success: false, error: 'Estación de convenio no encontrada.' };
      }

      // Evaluar el saldo consolidado de la estación
      const todasLasAcreditaciones = await prisma.gasolinera.findMany({
        where: { nombre: gasolineraReferencia.nombre, tieneConvenio: true }
      });

      const saldoConsolidado = todasLasAcreditaciones.reduce((sum, item) => sum + Number(item.montoActual || 0), 0);

      if (saldoConsolidado < data.precioTotal) {
        // Revertir el saldo devuelto originalmente al fallar la validación
        if (!facturaVieja.fueraDeConvenio && facturaVieja.gasolineraId) {
          await prisma.gasolinera.update({ 
            where: { id: facturaVieja.gasolineraId }, 
            data: { montoActual: { decrement: facturaVieja.precioTotal } } 
          });
        }
        return { success: false, error: `Fondos insuficientes. El saldo disponible consolidado ($${saldoConsolidado.toFixed(2)}) no cubre el monto de $${Number(data.precioTotal).toFixed(2)}.` };
      }
    }

    let numeracionFinal = data.numFactura?.trim().toUpperCase();
    if (!numeracionFinal) {
      numeracionFinal = facturaVieja.numFactura;
    }

    if (!fueraDeConvenio) {
      const facturaDuplicada = await prisma.registroCombustible.findFirst({
        where: {
          gasolineraId: finalGasolineraId,
          numFactura: numeracionFinal,
          id: { not: Number(id) }
        },
        include: {
          user: {
            select: {
              id: true,
              nombre: true,
              vendedor: { select: { nombre: true, apellido: true } }
            }
          },
          gasolinera: { select: { nombre: true } }
        }
      })
      if (facturaDuplicada) {
        if (!facturaVieja.fueraDeConvenio && facturaVieja.gasolineraId) {
          await prisma.gasolinera.update({
            where: { id: facturaVieja.gasolineraId },
            data: { montoActual: { decrement: facturaVieja.precioTotal } }
          })
        }
        const responsable = facturaDuplicada.user.vendedor
          ? `${facturaDuplicada.user.vendedor.nombre} ${facturaDuplicada.user.vendedor.apellido || ''}`.trim()
          : facturaDuplicada.user.nombre
        return {
          success: false,
          error: mensajeFacturaRegistrada({
            numero: numeracionFinal,
            responsable: responsable || `usuario #${facturaDuplicada.user.id}`,
            estacion: facturaDuplicada.gasolinera.nombre
          })
        }
      }
    }

    // 3. ACTUALIZAR REGISTRO (INCLUYENDO userId Y EL CHOFER)
    await prisma.registroCombustible.update({
      where: { id: Number(id) },
      data: {
        userId: finalUserId, // 👈 AHORA SÍ SE GUARDA EL NUEVO VENDEDOR
        gasolineraId: finalGasolineraId,
        precioTotal: data.precioTotal,
        numFactura: numeracionFinal,
        claveFacturaConvenio: fueraDeConvenio
          ? null
          : crearClaveFacturaConvenio(finalGasolineraId, numeracionFinal),
        fueraDeConvenio: fueraDeConvenio,
        metodoPago: data.metodoPago,
        fechaFactura: data.fechaFactura
      }
    });

    // 4. Aplicar el descuento del nuevo monto en las bolsas correspondientes
    if (!fueraDeConvenio) {
      const estacionBase = await prisma.gasolinera.findUnique({ where: { id: finalGasolineraId } });
      if (estacionBase) {
        const bolsasConSaldo = await prisma.gasolinera.findMany({
          where: { nombre: estacionBase.nombre, tieneConvenio: true, montoActual: { gt: 0 } },
          orderBy: { createdAt: 'asc' } 
        });

        let saldoADescontar = data.precioTotal;

        for (const bolsa of bolsasConSaldo) {
          if (saldoADescontar <= 0) break;

          if (bolsa.montoActual >= saldoADescontar) {
            await prisma.gasolinera.update({
              where: { id: bolsa.id },
              data: { montoActual: { decrement: saldoADescontar } }
            });
            saldoADescontar = 0;
          } else {
            saldoADescontar -= bolsa.montoActual;
            await prisma.gasolinera.update({
              where: { id: bolsa.id },
              data: { montoActual: 0 }
            });
          }
        }
      }
    }

    revalidatePath('/dashboard/combustible/facturas');
    revalidatePath('/dashboard/combustible/estaciones');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function eliminarFacturaCombustibleAction(id: number) {
  try {
    const autorizado = await validarAccionSesion('facturas_comb', 'eliminar')
    if (!autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para ELIMINAR facturas de combustible.' }
    }

    const facturaAEliminar = await prisma.registroCombustible.findUnique({ where: { id: Number(id) } });
    if (facturaAEliminar && !facturaAEliminar.fueraDeConvenio) {
      await prisma.gasolinera.update({
        where: { id: facturaAEliminar.gasolineraId },
        data: { montoActual: { increment: facturaAEliminar.precioTotal } }
      });
    }

    await prisma.registroCombustible.delete({ where: { id: Number(id) } })
    revalidatePath('/dashboard/combustible/facturas')
    revalidatePath('/dashboard/combustible/estaciones')
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
export async function registrarInicioJornada(data: { userId: number; placaCarro: string; kmInicial: number }) {
  try {
    const usuarioActual = await getCurrentUser()
    const autorizado = await validarAccionSesion('vehiculos', 'crear')
    if (!usuarioActual || !autorizado) {
      return { success: false, error: 'Acceso Denegado: Tu rol no tiene permisos para REGISTRAR inicios de jornada.' }
    }

    const placaNormalizada = data.placaCarro.toUpperCase().trim()
    const asignacionActiva = await prisma.asignacionVehiculo.findFirst({
      where: { userId: usuarioActual.id, fechaFin: null, vehiculo: { placa: placaNormalizada } }
    })
    if (!asignacionActiva) {
      return { success: false, error: 'No tienes asignado ese vehículo para iniciar la jornada.' }
    }

    const rutaAbierta = await prisma.registroRutaDiaria.findFirst({
      where: {
        userId: usuarioActual.id,
        procesado: false,
        kmRecorridos: 0
      }
    })

    if (rutaAbierta) {
      return { success: false, error: 'Ya tienes una jornada activa iniciada. Debes cerrarla antes de abrir una nueva.' }
    }

    await prisma.registroRutaDiaria.create({
      data: { 
        userId: usuarioActual.id,
        placaCarro: placaNormalizada, 
        kmRecorridos: 0, 
        procesado: false 
      }
    })

    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
