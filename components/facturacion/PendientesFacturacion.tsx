'use client'

import { useEffect, useRef, useState } from 'react'
import Descargas from './Descargas'
import type { Evaluacion, Semana } from './FacturacionClient'
import { nombreVendedor } from '@/lib/nombre-vendedor'
import { semanaCerrada } from '@/lib/facturacion-pendientes'
import { CopyPlus, Edit2, Trash } from 'lucide-react'

export type Pendiente = {
  destino?: { semana: { nombre: string } } | null
  evaluacion?: { semana: { nombre: string } }
  novedad?: string | null
  id: number
  cantidad: number
  valor: string | number
  motivo: string
  referencia: string | null
  creadoEn: string
  creadoPor: string
  regularizadoEn: string | null
  regularizadoPor: string | null
}

type DatosPendiente = { cantidad: string; valor: string; motivo: string; referencia: string }

export function ListadoPendientesFacturacion({ semanas, puedeEditar, puedeEliminar, vendedoresActivos, actualizar }: {
  semanas: Semana[]
  puedeEditar: boolean
  puedeEliminar: boolean
  vendedoresActivos: readonly { id: number }[]
  actualizar: (evaluacion: Evaluacion) => void
}) {
  const [filas, setFilas] = useState<Evaluacion[]>([])
  const [seleccionada, setSeleccionada] = useState<Evaluacion | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const abort = new AbortController()
    async function cargar() {
      try {
        const response = await fetch('/api/facturacion/evaluaciones?historial=1', { cache: 'no-store', signal: abort.signal })
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(result.error || 'No se pudieron cargar los pendientes.')
        setFilas(result.data)
      } catch (caught) { if (!abort.signal.aborted) setError(caught instanceof Error ? caught.message : 'No se pudieron cargar los pendientes.') }
      finally { if (!abort.signal.aborted) setLoading(false) }
    }
    void cargar()
    return () => abort.abort()
  }, [])
  const pendientes = filas.flatMap(evaluacion => (evaluacion.pendientes || []).filter(p => !p.regularizadoEn).map(pendiente => ({ evaluacion, pendiente })))
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
    {!!pendientes.length && <Descargas pendientes datos={() => ({
      columnas: ['ID', 'Vendedor', 'Semana', 'Referencia', 'Motivo', 'Cantidad', 'Valor ($)'],
      filas: pendientes.map(({ evaluacion, pendiente: p }) => [
        p.id, nombreVendedor(evaluacion.vendedor), evaluacion.semana.nombre, p.referencia || '', p.motivo, p.cantidad, Number(p.valor)
      ])
    })} />}
    <h2 className="text-sm font-black uppercase">Contratos pendientes de sumar · Todas las semanas</h2>
    <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">{pendientes.reduce((s, p) => s + p.pendiente.cantidad, 0)} contratos · ${pendientes.reduce((s, p) => s + Number(p.pendiente.valor), 0).toFixed(2)} por sumar</p>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {loading ? <p className="text-sm text-slate-500">Cargando pendientes...</p> : <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{['Vendedor', 'Semana', 'Motivo / referencia', 'Cantidad', 'Valor', 'Gestión'].map(t => <th key={t} className="p-3">{t}</th>)}</tr></thead><tbody>{pendientes.map(({ evaluacion, pendiente: p }) => <tr key={p.id} className="border-t border-slate-100"><td className="p-3 font-bold">{nombreVendedor(evaluacion.vendedor)}</td><td className="p-3">{evaluacion.semana.nombre}</td><td className="p-3">{p.motivo}<span className="block text-slate-500">{p.referencia}</span></td><td className="p-3">{p.cantidad}</td><td className="p-3">${Number(p.valor).toFixed(2)}</td><td className="p-3"><button type="button" onClick={() => setSeleccionada(evaluacion)} className="rounded-lg bg-[#001F3F] px-3 py-2 font-bold text-white">Ver pendientes</button></td></tr>)}{pendientes.length === 0 && <tr><td colSpan={6} className="p-5 text-center text-slate-500">No hay contratos pendientes de sumar.</td></tr>}</tbody></table></div>}
    {seleccionada && <PendientesFacturacion semanas={semanas} key={seleccionada.id} evaluacion={seleccionada} puedeEditar={puedeEditar} puedeEliminar={puedeEliminar} vendedorActivo={vendedoresActivos.some(v => v.id === seleccionada.vendedorId)} cerrar={() => setSeleccionada(null)} actualizar={evaluacion => { if (evaluacion.id === seleccionada.id) setSeleccionada(evaluacion); setFilas(actuales => actuales.map(e => e.id === evaluacion.id ? evaluacion : e)); actualizar(evaluacion) }} />}
  </section>
}

export default function PendientesFacturacion({ semanas, evaluacion, puedeCrear = false, puedeEditar, puedeEliminar, vendedorActivo = true, cerrar, actualizar }: {
  evaluacion: Pick<Evaluacion, 'semana' | 'semanaId' | 'vendedor' | 'vendedorId' | 'pendientes'> & { id?: number }
  puedeCrear?: boolean
  semanas: Semana[]
  puedeEditar: boolean
  puedeEliminar: boolean
  vendedorActivo?: boolean
  cerrar: () => void
  actualizar: (evaluacion: Evaluacion) => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [fila, setFila] = useState(evaluacion)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [confirmarId, setConfirmarId] = useState<number | null>(null)
  const [eliminarId, setEliminarId] = useState<number | null>(null)
  const [edicion, setEdicion] = useState<({ id: number } & DatosPendiente) | null>(null)
  const [traslado, setTraslado] = useState<{ id: number; semanaDestinoId: number; novedad: string } | null>(null)
  const cerrada = semanaCerrada(semanas.find(s => s.id === fila.semanaId) ?? fila.semana)
  const destinos = semanas.filter(s => s.id !== fila.semanaId && !semanaCerrada(s))
  const [form, setForm] = useState({ cantidad: '', valor: '', motivo: '', referencia: '' })
  useEffect(() => { dialogo.current?.showModal() }, [])

  async function ejecutar(method: 'POST' | 'PATCH' | 'DELETE', body: object) {
    if (ocupado) return
    setOcupado(true); setError('')
    try {
      const response = await fetch('/api/facturacion/pendientes', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error || 'No se pudo guardar.')
      if (result.destino) actualizar(result.destino)
      setTraslado(null)
      const nueva: Evaluacion = result.data
      setFila(nueva); actualizar(nueva); setConfirmarId(null)
      setEdicion(null)
      setEliminarId(null)
      if (method === 'POST') setForm({ cantidad: '', valor: '', motivo: '', referencia: '' })
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'No se pudo guardar.') }
    finally { setOcupado(false) }
  }
  const abiertos = (fila.pendientes || []).filter(p => !p.regularizadoEn)
  const historial = (fila.pendientes || []).filter(p => p.regularizadoEn)
  return <dialog ref={dialogo} aria-labelledby="titulo-pendientes" onCancel={event => { event.preventDefault(); if (!ocupado) cerrar() }} className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-auto rounded-2xl bg-white p-6 text-[#001F3F] shadow-2xl backdrop:bg-black/60">
    <div className="flex items-start justify-between gap-4"><div><h2 className="text-lg font-black" id="titulo-pendientes">Contratos pendientes de sumar</h2><p className="text-sm text-slate-500">{nombreVendedor(fila.vendedor)} · {fila.semana.nombre}</p></div><button type="button" autoFocus disabled={ocupado} onClick={cerrar} aria-label="Cerrar pendientes" className="rounded-lg border p-2 text-xs">Cerrar</button></div>
    <p className="my-4 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">Por sumar: {abiertos.reduce((s, p) => s + p.cantidad, 0)} contratos · ${abiertos.reduce((s, p) => s + Number(p.valor), 0).toFixed(2)}</p>
    <p className="mb-4 text-xs text-slate-500">Registra únicamente contratos y valores que todavía no están incluidos en los totales. Usa Nueva semana para confirmarlos en otra semana abierta.</p>
    {cerrada && <p className="mb-4 text-xs text-slate-600">Semana finalizada: la regularización actualiza contratos y ventas y conserva la calificación de cierre.</p>}
    {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
    {!vendedorActivo && <p className="mb-4 text-sm text-slate-600">Vendedor inactivo. Puedes gestionar lo ya registrado, pero no agregar pendientes.</p>}
    {(fila.id ? puedeEditar : puedeCrear) && !cerrada && vendedorActivo && <form onSubmit={event => { event.preventDefault(); void ejecutar('POST', { ...form, evaluacionId: fila.id, semanaId: fila.semanaId, vendedorId: fila.vendedorId }) }} className="mb-4 grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
      <label className="text-xs font-bold">Cantidad<input required disabled={ocupado} type="number" min="1" max="2147483647" step="1" value={form.cantidad} onChange={e => setForm({ ...form, cantidad: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
      <label className="text-xs font-bold">Valor por sumar ($)<input required disabled={ocupado} type="number" min="0.01" step="0.01" value={form.valor} onChange={e => setForm({ ...form, valor: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
      <label className="text-xs font-bold">Motivo<input required disabled={ocupado} maxLength={200} list="motivos-pendiente" value={form.motivo} onChange={e => setForm({ ...form, motivo: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /><datalist id="motivos-pendiente"><option>Falta cédula</option><option>Mediación</option><option>Mercadería por entregar</option><option>Documentación incompleta</option></datalist></label>
      <label className="text-xs font-bold">Referencia (opcional)<input disabled={ocupado} maxLength={500} value={form.referencia} onChange={e => setForm({ ...form, referencia: e.target.value })} placeholder="Cliente o número de contrato" className="mt-1 block w-full rounded-lg border p-2" /></label>
      <button disabled={ocupado} className="rounded-lg bg-[#001F3F] p-2 text-xs font-bold text-white disabled:opacity-50 sm:col-span-2">Agregar pendiente</button>
    </form>}
    <div className="space-y-3">{abiertos.length === 0 && <p className="text-sm text-slate-500">Sin pendientes por sumar.</p>}{abiertos.map(p => <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 p-3 text-sm">
      <div><strong>#{p.id} · {p.motivo}</strong><p>{p.cantidad} contratos · ${Number(p.valor).toFixed(2)}</p>{p.referencia && <p className="text-xs text-slate-500">{p.referencia}</p>}</div>
      {puedeEditar && confirmarId === p.id ? <div className="space-y-2"><p className="text-xs font-bold">¿Sumar estos valores a {fila.semana.nombre}?</p><div className="flex gap-2"><button disabled={ocupado} type="button" onClick={() => void ejecutar('PATCH', { id: p.id })} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirmar y sumar</button><button disabled={ocupado} type="button" onClick={() => setConfirmarId(null)} className="rounded-lg border px-3 py-2 text-xs">Cancelar</button></div></div> : (puedeEditar || (puedeEliminar && !cerrada)) && <div className="flex flex-wrap gap-2">
        {puedeEditar && <>
        <button disabled={ocupado} type="button" className="rounded-lg border px-3 py-2 text-xs font-bold"
          onClick={() => {
            setEdicion(null)
            setConfirmarId(null)
            setEliminarId(null)
            const actual = destinos.find(s => new Date(s.fechaInicio.slice(0, 10) + 'T00:00:00-05:00').getTime() <= Date.now())
            setTraslado({ id: p.id, semanaDestinoId: actual?.id ?? 0, novedad: '' })
          }}>Nueva semana</button>
        <button disabled={ocupado || cerrada} type="button" onClick={() => {
          setTraslado(null); setConfirmarId(null); setEliminarId(null)
          setEdicion({ id: p.id, cantidad: String(p.cantidad), valor: String(p.valor), motivo: p.motivo, referencia: p.referencia ?? '' })
        }} className="rounded-lg border px-3 py-2 text-xs font-bold hover:text-[#0d11ec] disabled:opacity-50" aria-label="Editar pendiente" title="Editar pendiente"><Edit2 size={12} strokeWidth={2.5} /></button>
        <button disabled={ocupado || edicion?.id === p.id} type="button" onClick={() => { setTraslado(null); setEdicion(null); setEliminarId(null); setConfirmarId(p.id) }} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:text-[#99f81d] disabled:opacity-50" aria-label="Regularizar y sumar" title="Regularizar y sumar"><CopyPlus size={12} strokeWidth={2.5} /></button>
        </>}
        {puedeEliminar && !cerrada && eliminarId !== p.id && <button disabled={ocupado} type="button" onClick={() => {
          setTraslado(null); setEdicion(null); setConfirmarId(null); setEliminarId(p.id)
        }} className="rounded-lg border px-3 py-2 hover:text-[#f83a34] disabled:opacity-50" aria-label="Eliminar pendiente" title="Eliminar pendiente"><Trash size={12} strokeWidth={2.5} /></button>}
      </div>}
      {puedeEliminar && !cerrada && eliminarId === p.id && <div className="w-full space-y-2 rounded-lg bg-red-50 p-3">
        <p className="text-xs font-bold text-red-800">¿Eliminar este pendiente definitivamente sin sumarlo? Solo quedará el registro en auditoría.</p>
        <div className="flex gap-2">
          <button disabled={ocupado} type="button" onClick={() => void ejecutar('DELETE', { id: p.id })} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirmar eliminación</button>
          <button disabled={ocupado} type="button" onClick={() => setEliminarId(null)} className="rounded-lg border px-3 py-2 text-xs">Cancelar</button>
        </div>
      </div>}
      {puedeEditar && traslado?.id === p.id && <form className="grid w-full gap-3" onSubmit={e => {
        e.preventDefault()
        void ejecutar('PATCH', traslado)
      }}>
        <label>Semana de destino
          <select className="block w-full rounded-lg border p-2" required value={traslado.semanaDestinoId || ''}
            onChange={e => setTraslado({ ...traslado, semanaDestinoId: Number(e.target.value) })}>
            <option value="">{destinos.length ? 'Selecciona una semana abierta' : 'No hay otra semana abierta'}</option>
            {destinos.map(s => <option key={s.id} value={s.id}>{s.nombre} · {s.fechaInicio.slice(0, 10)} – {s.fechaFin.slice(0, 10)}</option>)}
          </select>
        </label>
        <label>Novedad obligatoria
          <textarea required maxLength={1000} className="block w-full rounded-lg border p-2" value={traslado.novedad}
            onChange={e => setTraslado({ ...traslado, novedad: e.target.value })} />
        </label>
        <div className="flex gap-3">
          <button disabled={ocupado || !traslado.semanaDestinoId || !traslado.novedad.trim()} className="rounded-lg bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">Confirmar y sumar en destino</button>
          <button disabled={ocupado} type="button" onClick={() => setTraslado(null)}>Cancelar</button>
        </div>
      </form>}
      {puedeEditar && edicion?.id === p.id && (
        <form className="grid w-full gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void ejecutar('PATCH', edicion) }}>
          <label className="text-xs font-bold">Cantidad<input required disabled={ocupado} type="number" min="1" max="2147483647" step="1" value={edicion.cantidad} onChange={e => setEdicion({ ...edicion, cantidad: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
          <label className="text-xs font-bold">Valor por sumar ($)<input required disabled={ocupado} type="number" min="0.01" step="0.01" value={edicion.valor} onChange={e => setEdicion({ ...edicion, valor: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
          <label className="text-xs font-bold">Motivo<input required disabled={ocupado} maxLength={200} value={edicion.motivo} onChange={e => setEdicion({ ...edicion, motivo: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
          <label className="text-xs font-bold">Referencia (opcional)<input disabled={ocupado} maxLength={500} value={edicion.referencia} onChange={e => setEdicion({ ...edicion, referencia: e.target.value })} className="mt-1 block w-full rounded-lg border p-2" /></label>
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={ocupado || !edicion.motivo.trim()} className="rounded-lg bg-[#001F3F] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Guardar cambios</button>
            <button disabled={ocupado} type="button" onClick={() => setEdicion(null)} className="rounded-lg border px-3 py-2 text-xs">Cancelar</button>
          </div>
        </form>
      )}
    </div>)}</div>
    <details className="mt-5"><summary className="cursor-pointer text-sm font-bold">Historial de regularizados ({historial.length})</summary>{historial.map(p => <div key={p.id} className="border-b border-slate-100 py-3 text-sm"><strong>{p.motivo}</strong> · {p.cantidad} contratos · ${Number(p.valor).toFixed(2)}{p.referencia && <p className="text-xs text-slate-500">{p.referencia}</p>}<p className="text-xs text-slate-500">#{p.id} · {fila.semana.nombre} → {p.destino?.semana.nombre || fila.semana.nombre} · {p.novedad} · Sumado el {new Date(p.regularizadoEn!).toLocaleString('es-EC')} por {p.regularizadoPor}</p></div>)}</details>
  </dialog>
}
