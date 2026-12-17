import { redirect } from 'next/navigation'
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/authorization'
import { esVendedor, evaluacionesPropias, guardarEvaluacionVista, ultimaEvaluacionVista } from '@/lib/facturacion-acceso'
import { calificacionFacturacion, semanaCerrada } from '@/lib/facturacion-pendientes'

const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const fecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' })
const modos = [
  ['actual', 'Semana en curso'],
  ['mes', 'Por mes'],
  ['anio', 'Por año'],
  ['rango', 'Desde / hasta'],
  ['historial', 'Todo el historial']
] as const
const criterios = [
  ['contratosFisicos', 'Contratos físicos'],
  ['infoCompleta', 'Información completa'],
  ['requisitos', 'Requisitos'],
  ['entregaMercaderia', 'Mercadería entregada']
] as const
const calificaciones = {
  ESTRELLA: 'Estrella',
  SUPER: 'Súper estrella',
  TRISTE: 'No cumplió',
  SIN_VENTAS: 'Sin ventas'
}
const inputClass = 'block rounded-lg border border-slate-300 bg-white px-3 py-2'

function inicioDia(valor: string | undefined) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined
  const dia = new Date(`${valor}T00:00:00.000Z`)
  return !Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === valor ? dia : undefined
}

function diaSiguiente(dia: Date) {
  const siguiente = new Date(dia)
  siguiente.setUTCDate(siguiente.getUTCDate() + 1)
  return siguiente
}

export default async function MisVentasPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const usuario = await getCurrentUser()
  if (!usuario) redirect('/login')
  if (!esVendedor(usuario)) redirect('/dashboard')

  const params = await searchParams
  const modo = modos.find(([id]) => id === params.periodo)?.[0] ?? 'actual'
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const mes = typeof params.mes === 'string' && inicioDia(`${params.mes}-01`) ? params.mes : hoy.slice(0, 7)
  const anio = typeof params.anio === 'string' && /^\d{4}$/.test(params.anio) && Number(params.anio) >= 1000 && Number(params.anio) <= 9999
    ? params.anio : hoy.slice(0, 4)
  const desde = inicioDia(typeof params.desde === 'string' ? params.desde : hoy.slice(0, 7) + '-01')
  const hasta = inicioDia(typeof params.hasta === 'string' ? params.hasta : hoy)
  const rangoInvalido = modo === 'rango' && (!desde || !hasta || desde > hasta)
  const dia = inicioDia(hoy)!
  const inicioMes = inicioDia(`${mes}-01`)!
  const siguienteMes = new Date(inicioMes)
  siguienteMes.setUTCMonth(siguienteMes.getUTCMonth() + 1)
  const periodos = {
    actual: { fechaInicio: { lt: diaSiguiente(dia) }, fechaFin: { gte: dia } },
    mes: { fechaInicio: { gte: inicioMes, lt: siguienteMes } },
    anio: { fechaInicio: { gte: new Date(Date.UTC(Number(anio), 0, 1)), lt: new Date(Date.UTC(Number(anio) + 1, 0, 1)) } },
    rango: { fechaInicio: { gte: desde, lt: hasta && diaSiguiente(hasta) } },
    historial: undefined
  }
  const propias = evaluacionesPropias(usuario.id)
  const [evaluaciones, ultimaVista, ultima] = await Promise.all([
    rangoInvalido ? [] : prisma.evaluacionVendedor.findMany({
      where: { ...propias, semana: periodos[modo] },
      select: {
        id: true,
        numContratos: true,
        totalVentas: true,
        observacion: true,
        contratosFisicos: true,
        infoCompleta: true,
        requisitos: true,
        entregaMercaderia: true,
        superEstrella: true,
        calificacionCierre: true,
        semana: { select: { nombre: true, fechaInicio: true, fechaFin: true, cierreManual: true, reaperturaId: true } },
        pendientes: {
          select: {
            id: true, motivo: true, referencia: true, cantidad: true, valor: true, regularizadoEn: true,
            destino: { select: { semana: { select: { nombre: true } } } }
          },
          orderBy: { creadoEn: 'desc' }
        }
      },
      orderBy: { semana: { fechaInicio: 'desc' } }
    }),
    ultimaEvaluacionVista(usuario.id),
    prisma.evaluacionVendedor.findFirst({ where: propias, orderBy: { id: 'desc' }, select: { id: true } })
  ])
  const ultimaRegistrada = ultima?.id ?? 0
  const semanas = evaluaciones.map(evaluacion => {
    const pendientes = evaluacion.pendientes.filter(pendiente => !pendiente.regularizadoEn)
    return {
      ...evaluacion,
      pendientes,
      regularizados: evaluacion.pendientes.filter(pendiente => pendiente.regularizadoEn),
      cantidadPendiente: pendientes.reduce((total, pendiente) => total + pendiente.cantidad, 0),
      valorPendiente: pendientes.reduce((total, pendiente) => total + Number(pendiente.valor), 0),
      calificacion: calificacionFacturacion(evaluacion) as keyof typeof calificaciones,
      enCurso: !semanaCerrada(evaluacion.semana)
    }
  })
  const resumen = semanas.reduce((total, semana) => {
    total.ventas += semana.totalVentas
    total.aprobados += semana.numContratos
    total.pendientes += semana.cantidadPendiente
    total.valorPendiente += semana.valorPendiente
    total.calificaciones[semana.calificacion] += 1
    if (semana.enCurso) total.provisionales += 1
    return total
  }, {
    ventas: 0, aprobados: 0, pendientes: 0, valorPendiente: 0, provisionales: 0,
    calificaciones: { ESTRELLA: 0, SUPER: 0, TRISTE: 0, SIN_VENTAS: 0 }
  })

  async function marcarSemanasVistas() {
    'use server'
    const sesion = await getCurrentUser()
    if (!sesion || !esVendedor(sesion)) redirect('/dashboard')
    const propia = await prisma.evaluacionVendedor.findFirst({
      where: { ...evaluacionesPropias(sesion.id), id: ultimaRegistrada },
      select: { id: true }
    })
    if (propia) await guardarEvaluacionVista(sesion.id, propia.id)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 text-[#001F3F] md:p-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-sm font-bold text-slate-600 hover:underline">← Volver a mi panel</Link>
          <h1 className="mt-2 text-3xl font-black">Mis ventas y evaluaciones</h1>
          <p className="mt-1 text-sm text-slate-600">Consulta tus resultados semanales. Solo Facturación puede editarlos.</p>
        </div>
        {ultimaRegistrada > ultimaVista && (
          <form action={marcarSemanasVistas}>
            <button className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold">
              Marcar todas las semanas como vistas
            </button>
          </form>
        )}
      </header>
      <section aria-label="Período de consulta" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <nav aria-label="Filtros de ventas" className="flex flex-wrap gap-2">
          {modos.map(([id, etiqueta]) => (
            <Link key={id} href={`/dashboard/mis-ventas?periodo=${id}`} aria-current={modo === id ? 'page' : undefined}
              className={`rounded-lg border px-3 py-2 text-sm font-bold ${modo === id ? 'border-[#001F3F] bg-[#001F3F] text-white' : 'border-slate-200 hover:bg-slate-50'}`}>
              {etiqueta}
            </Link>
          ))}
        </nav>
        {(modo === 'mes' || modo === 'anio' || modo === 'rango') && (
          <form method="get" action="/dashboard/mis-ventas" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="periodo" value={modo} />
            {modo === 'mes' && <label className="text-sm font-bold">Mes del reporte<input className={inputClass} type="month" name="mes" defaultValue={mes} required /></label>}
            {modo === 'anio' && <label className="text-sm font-bold">Año del reporte<input className={inputClass} type="number" name="anio" min="1000" max="9999" defaultValue={anio} required /></label>}
            {modo === 'rango' && (
              <>
                <label className="text-sm font-bold">Desde<input className={inputClass} type="date" name="desde" defaultValue={desde?.toISOString().slice(0, 10)} required /></label>
                <label className="text-sm font-bold">Hasta<input className={inputClass} type="date" name="hasta" defaultValue={hasta?.toISOString().slice(0, 10)} required /></label>
              </>
            )}
            <button className="rounded-lg bg-[#001F3F] px-4 py-2 text-sm font-bold text-white">Consultar</button>
          </form>
        )}
        <p className="text-sm text-slate-600">Los filtros por fecha incluyen las semanas que comienzan en el período, con sus valores completos.</p>
      </section>
      {rangoInvalido ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Selecciona fechas válidas. La fecha inicial no puede ser posterior a la final.</p>
      ) : (
        <section aria-labelledby="resumen-ventas" className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="resumen-ventas" className="text-lg font-black">Resumen del período</h2>
            <span className="text-sm text-slate-600">{semanas.length} {semanas.length === 1 ? 'semana registrada' : 'semanas registradas'}</span>
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><dt>Ventas aprobadas</dt><dd className="text-xl font-black">{moneda.format(resumen.ventas)}</dd></div>
            <div className="rounded-xl border border-slate-200 bg-white p-4"><dt>Contratos aprobados</dt><dd className="text-xl font-black">{resumen.aprobados}</dd></div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><dt>Por sumar</dt><dd className="text-xl font-black">{moneda.format(resumen.valorPendiente)}</dd><dd className="text-sm">{resumen.pendientes} contratos pendientes</dd></div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <dt className="font-bold">Evaluaciones</dt>
              <dd className="text-sm">{resumen.calificaciones.ESTRELLA} estrella · {resumen.calificaciones.SUPER} súper estrella</dd>
              <dd className="text-sm">{resumen.calificaciones.TRISTE} no cumplió · {resumen.calificaciones.SIN_VENTAS} sin ventas</dd>
              <dd className="text-xs text-slate-600">{resumen.provisionales} provisionales</dd>
            </div>
          </dl>
          <p className="text-sm text-slate-600">Los contratos y valores pendientes todavía no se incluyen en los totales aprobados.</p>
        </section>
      )}
      {!rangoInvalido && !semanas.length && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p>No tienes evaluaciones registradas en este período.</p>
          {modo !== 'historial' && <Link href="/dashboard/mis-ventas?periodo=historial" className="mt-2 inline-block text-sm font-bold underline">Ver todo mi historial</Link>}
        </div>
      )}
      {semanas.length > 0 && <h2 className="text-lg font-black">Mis semanas</h2>}
      {semanas.map(evaluacion => (
        <article key={evaluacion.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-black">{evaluacion.semana.nombre}</h2>
              <p className="text-sm text-slate-600">{fecha.format(evaluacion.semana.fechaInicio)} – {fecha.format(evaluacion.semana.fechaFin)}</p>
            </div>
            <div className="text-sm">
              <strong>{calificaciones[evaluacion.calificacion]}</strong>
              <span className="block text-xs text-slate-600">{evaluacion.enCurso ? 'Provisional' : evaluacion.calificacionCierre ? 'Calificación al cierre' : 'Semana finalizada'}</span>
              {evaluacion.id > ultimaVista && <span className="font-bold text-amber-800">Sin revisar</span>}
            </div>
          </header>
          <dl className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4">
            <div><dt className="text-sm text-slate-600">Contratos aprobados</dt><dd className="text-lg font-black">{evaluacion.numContratos}</dd></div>
            <div><dt className="text-sm text-slate-600">Ventas aprobadas</dt><dd className="text-lg font-black">{moneda.format(evaluacion.totalVentas)}</dd></div>
            <div><dt className="text-sm text-slate-600">Contratos pendientes</dt><dd className="text-lg font-black">{evaluacion.cantidadPendiente}</dd></div>
            <div><dt className="text-sm text-slate-600">Valor por sumar</dt><dd className="text-lg font-black">{moneda.format(evaluacion.valorPendiente)}</dd></div>
          </dl>
          <details open={modo === 'actual'} className="space-y-3">
            <summary className="cursor-pointer text-sm font-bold">Ver requisitos, pendientes y observaciones</summary>
            <dl className="grid gap-2 sm:grid-cols-2">
              {criterios.map(([clave, etiqueta]) => (
                <div key={clave} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <dt>{etiqueta}</dt>
                  <dd className={evaluacion[clave] ? 'font-bold text-emerald-700' : 'font-bold text-amber-800'}>
                    {evaluacion[clave] ? 'Completo' : evaluacion.numContratos || evaluacion.cantidadPendiente ? 'Pendiente' : 'Sin evaluar'}
                  </dd>
                </div>
              ))}
            </dl>
            {evaluacion.observacion && <p className="whitespace-pre-wrap text-sm"><strong>Observación:</strong> {evaluacion.observacion}</p>}
            <section className="space-y-2" aria-label="Contratos pendientes">
              <h3 className="text-sm font-bold">Contratos pendientes de sumar</h3>
              {evaluacion.pendientes.length === 0 ? <p className="text-sm text-slate-600">Sin contratos pendientes.</p> : (
                <ul className="divide-y divide-amber-200 rounded-xl bg-amber-50 px-4">
                  {evaluacion.pendientes.map(pendiente => (
                    <li key={pendiente.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                      <div><strong>{pendiente.motivo}</strong>{pendiente.referencia && <p className="text-slate-600">{pendiente.referencia}</p>}</div>
                      <span>{pendiente.cantidad} {pendiente.cantidad === 1 ? 'contrato' : 'contratos'} · {moneda.format(Number(pendiente.valor))} por sumar</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {evaluacion.regularizados.length > 0 && (
              <details className="rounded-lg border border-slate-200 p-3 text-sm">
                <summary className="cursor-pointer font-bold">Ver lo que ya se regularizó ({evaluacion.regularizados.length})</summary>
                <ul className="mt-2 space-y-2">
                  {evaluacion.regularizados.map(regularizado => (
                    <li key={regularizado.id}>
                      {regularizado.destino && <strong>Sumado en {regularizado.destino.semana.nombre} · </strong>}
                      {regularizado.motivo}{regularizado.referencia && ` · ${regularizado.referencia}`} · {regularizado.cantidad} contratos · {moneda.format(Number(regularizado.valor))}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </details>
        </article>
      ))}
    </div>
  )
}
