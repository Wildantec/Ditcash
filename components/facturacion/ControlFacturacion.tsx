'use client'

import { useEffect, useState } from 'react'
import type { Semana } from './FacturacionClient'
import { semanaCerrada } from '@/lib/facturacion-pendientes'

type Acceso = { id: number; nombre: string; reabrir: boolean; auditoria: boolean }
type Registro = {
  id: number; fecha: string; accion: string; usuario: string; vendedor: string | null
  semana: string; semanaId: number; reaperturaId: number | null
  detalle: Record<string, string | number | null | { antes: unknown; despues: unknown }>
}
const boton = 'rounded-lg bg-[#001F3F] px-4 py-2 text-xs font-bold text-white disabled:opacity-50'
const campo = 'rounded-lg border border-slate-300 bg-white p-2 text-sm'

async function guardar(datos: object) {
  const response = await fetch('/api/facturacion/control', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos)
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'No se pudo guardar.')
  return result
}

export function EstadoSemana({ semana, permitido, actualizar }: {
  semana: Semana; permitido: boolean; actualizar: (s: Semana) => void
}) {
  const [confirmar, setConfirmar] = useState(false)
  const [novedad, setNovedad] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const cerrada = semanaCerrada(semana)
  async function cambiar() {
    setOcupado(true)
    try {
      actualizar(await guardar({ id: semana.id, accion: cerrada ? 'reabrir' : 'cerrar', novedad, reaperturaId: semana.reaperturaId }))
      setConfirmar(false)
      setError('')
      setNovedad('')
    } catch (e) { setError((e as Error).message) }
    finally { setOcupado(false) }
  }
  return <div className="flex flex-wrap items-center gap-3 text-sm">
    <strong>{cerrada ? 'Cerrada · Solo lectura' : semana.reaperturaId ? 'Reabierta' : 'Abierta'}</strong>
    {permitido && (cerrada || semana.reaperturaId !== null) && (!confirmar ?
      <button className={boton} onClick={() => setConfirmar(true)}>{cerrada ? 'Reabrir semana' : 'Cerrar semana'}</button> :
      <>
        {cerrada && <textarea aria-label="Novedad de reapertura" className={campo} maxLength={1000} placeholder="Novedad obligatoria" value={novedad} onChange={e => setNovedad(e.target.value)} />}
        <button className={boton} disabled={ocupado || (cerrada && !novedad.trim())} onClick={cambiar}>Confirmar {cerrada ? 'reapertura' : 'cierre'}</button>
        <button disabled={ocupado} onClick={() => setConfirmar(false)}>Cancelar</button>
      </>)}
    {error && <p role="alert">{error}</p>}
  </div>
}

const etiquetas: Record<string, string> = {
  numContratos: 'N.º contratos', totalVentas: 'Ventas ($)', contratosFisicos: 'Contratos físicos',
  infoCompleta: 'Información completa', entregaMercaderia: 'Entrega de mercadería',
  superEstrella: 'Superestrella', observacion: 'Observación', reaperturaDestino: 'Reapertura destino',
  semanaDestinoId: 'ID semana destino', evaluacionId: 'ID evaluación'
}

function mostrar(valor: unknown) {
  if (valor === true) return 'Sí'
  if (valor === false) return 'No'
  return String(valor ?? '—')
}

export default function ControlFacturacion({ usuarios }: { usuarios: boolean }) {
  const [accesos, setAccesos] = useState<Acceso[]>([])
  const [registros, setRegistros] = useState<Registro[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(true)
  const [reapertura, setReapertura] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [paginas, setPaginas] = useState(1)
  const [total, setTotal] = useState(0)
  const [reaperturas, setReaperturas] = useState<Pick<Registro, 'id' | 'semana' | 'usuario'>[]>([])
  useEffect(() => {
    const abort = new AbortController()
    const filtros = usuarios ? 'usuarios=1' : new URLSearchParams({
      pagina: String(pagina), q: busqueda, reapertura: String(reapertura)
    }).toString()
    const consultar = async () => {
      setOcupado(true)
      setError('')
      try {
        const r = await fetch('/api/facturacion/control?' + filtros, { cache: 'no-store', signal: abort.signal })
        if (!r.ok) throw new Error('No se pudo consultar la información.')
        const datos = await r.json()
        if (abort.signal.aborted) return
        if (usuarios) setAccesos(datos)
        else {
          setRegistros(datos.registros)
          setReaperturas(datos.reaperturas)
          setPaginas(datos.paginas)
          setTotal(datos.total)
        }
      } catch (e) {
        if (!abort.signal.aborted) setError((e as Error).message)
      } finally {
        if (!abort.signal.aborted) setOcupado(false)
      }
    }
    const timer = setTimeout(consultar, usuarios ? 0 : 180)
    return () => { clearTimeout(timer); abort.abort() }
  }, [usuarios, pagina, busqueda, reapertura])

  async function cambiar(acceso: Acceso, key: 'reabrir' | 'auditoria') {
    setOcupado(true)
    setError('')
    const nuevo = { ...acceso, reabrir: !!acceso.reabrir, auditoria: !!acceso.auditoria, [key]: !acceso[key] }
    try {
      await guardar({ ...nuevo, accion: 'permisos' })
      setAccesos(lista => lista.map(a => a.id === nuevo.id ? nuevo : a))
    } catch (e) { setError((e as Error).message) }
    finally { setOcupado(false) }
  }

  return <section className="space-y-4 rounded-2xl bg-white p-5 text-sm shadow-sm">
    <h2 className="font-black">{usuarios ? 'Permisos por usuario con acceso a Facturación' : 'Auditoría de Facturación'}</h2>
    {error && <p role="alert">{error}</p>}
    {ocupado && <p>Procesando…</p>}
    {usuarios ? accesos.map(a => <div key={a.id} className="flex flex-wrap gap-5 border-t py-3">
      <strong className="min-w-48">{a.nombre}</strong>
      {(['reabrir', 'auditoria'] as const).map(key => <label key={key}>
        <input type="checkbox" disabled={ocupado} checked={!!a[key]} onChange={() => cambiar(a, key)} /> {key === 'reabrir' ? 'Cerrar y reabrir semanas' : 'Ver auditoría'}
      </label>)}
    </div>) : <>
      <input className={campo + ' w-full'} placeholder="Buscar por semana, vendedor, usuario, referencia o novedad" value={busqueda} onChange={e => { setPagina(1); setBusqueda(e.target.value) }} />
      <select aria-label="Filtrar por reapertura" className={campo} value={reapertura} onChange={e => { setPagina(1); setReapertura(Number(e.target.value)) }}>
        <option value={0}>Todos los movimientos</option>
        {reaperturas.map(r =>
          <option key={r.id} value={r.id}>Reapertura #{r.id} · {r.semana} · {r.usuario}</option>)}
      </select>
      {!ocupado && !registros.length && <p>Sin movimientos.</p>}
      {registros.map(r => <article key={r.id} className="border-t py-3">
        <strong>#{r.id} · {r.accion} · {r.semana} {r.vendedor && ' · ' + r.vendedor}</strong>
        <p className="text-xs text-slate-600">{new Date(r.fecha).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })} · {r.usuario} {r.reaperturaId && ' · Reapertura #' + r.reaperturaId}</p>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
          {Object.entries(r.detalle).map(([k, v]) => v != null && <span key={k} className="break-all">
            <b className="capitalize">{etiquetas[k] || k}: </b>{typeof v === 'object' ? mostrar(v.antes) + ' → ' + mostrar(v.despues) : mostrar(v)}
          </span>)}
        </div>
      </article>)}
      {!ocupado && total > 0 && <nav aria-label="Páginas de auditoría" className="flex flex-wrap items-center gap-3 border-t pt-4">
        <button className={boton} disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anterior</button>
        <span>Página {Math.min(pagina, paginas)} de {paginas} · {total} movimientos</span>
        <button className={boton} disabled={pagina >= paginas} onClick={() => setPagina(p => p + 1)}>Siguiente</button>
      </nav>}
    </>}
  </section>
}
