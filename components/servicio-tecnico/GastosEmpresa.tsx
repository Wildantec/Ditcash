'use client'

import { useState, type ReactNode } from 'react'
import { BarChart3, DollarSign, Edit2, FileSpreadsheet, FileText, Target, Trash2 } from 'lucide-react'
import { categoriasEmpresa } from '@/lib/gastos-empresa'
import Descargas from '@/components/facturacion/Descargas'

export type Gasto = {
  id: number
  fecha: string
  categoria: string
  concepto: string
  valor: string
  descripcion: string | null
  proveedor: string | null
  comprobante: string | null
  observacion: string | null
}
const moneda = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const campo = 'mt-2 block w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-normal normal-case tracking-normal text-[#001F3F] outline-none focus:border-[#FFB800]'
const accion = 'rounded-xl border border-slate-200 bg-white p-2 transition-colors disabled:opacity-50'
const campos = [
  ['concepto', 'Concepto o producto'], ['proveedor', 'Proveedor'], ['comprobante', 'N.º comprobante'],
  ['descripcion', 'Descripción'], ['observacion', 'Observación']
] as const

function formulario(gasto?: Gasto) {
  return {
    fecha: gasto?.fecha.slice(0, 10) ?? new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' }),
    categoria: gasto?.categoria ?? '', concepto: gasto?.concepto ?? '', valor: gasto?.valor ?? '',
    descripcion: gasto?.descripcion ?? '', proveedor: gasto?.proveedor ?? '',
    comprobante: gasto?.comprobante ?? '', observacion: gasto?.observacion ?? ''
  }
}

function TablaEmpresa({ titulo, columnas, children }: {
  titulo: string; columnas: { nombre: string; numerica?: boolean }[]; children: ReactNode
}) {
  return <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
    <h3 className="border-b border-slate-200 bg-slate-50 p-6 text-sm font-black uppercase tracking-widest text-slate-600">{titulo}</h3>
    <div tabIndex={0} role="region" aria-label={titulo} className="custom-scrollbar max-h-[400px] overflow-auto focus-visible:outline focus-visible:-outline-offset-2">
      <table className="w-full whitespace-nowrap text-left text-xs">
        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-600">
          <tr>{columnas.map(c => <th key={c.nombre} scope="col" className={c.numerica ? 'p-4 text-right' : 'p-4'}>{c.nombre}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">{children}</tbody>
      </table>
    </div>
  </section>
}

function DetalleGastos({ gastos, acciones, editando }: {
  gastos: Gasto[]; acciones?: (g: Gasto) => ReactNode; editando?: number | null
}) {
  const columnas = ['Fecha', 'Categoría', 'Concepto', 'Proveedor', 'Comprobante', 'Valor', ...(acciones ? ['Acciones'] : [])]
  return <TablaEmpresa titulo="Detalle de gastos de empresa" columnas={columnas.map(nombre => ({ nombre, numerica: nombre === 'Valor' }))}>
    {gastos.map(g => <tr key={g.id} className={`transition-colors hover:bg-slate-50 ${editando === g.id ? 'bg-blue-50' : ''}`}>
      <td className="p-4 font-mono text-slate-600">{g.fecha.slice(0, 10)}</td>
      <td className="p-4 text-slate-600">{g.categoria}</td>
      <td className="min-w-48 max-w-sm whitespace-normal break-words p-4">
        <strong className="text-[#001F3F]">{g.concepto}</strong>
        {g.descripcion && <p className="mt-1 text-slate-600">{g.descripcion}</p>}
        {g.observacion && <p className="mt-1 text-slate-500">{g.observacion}</p>}
      </td>
      <td className="p-4 text-slate-600">{g.proveedor || '—'}</td>
      <td className="p-4 font-mono">{g.comprobante || '—'}</td>
      <td className="p-4 text-right font-mono font-bold text-red-600">{moneda.format(Number(g.valor))}</td>
      {acciones && <td className="p-4">{acciones(g)}</td>}
    </tr>)}
    {!gastos.length && <tr><td className="p-12 text-center font-bold text-slate-400" colSpan={columnas.length}>Sin gastos en el período.</td></tr>}
  </TablaEmpresa>
}

export function RegistroEmpresa({ gastos, guardar, puedeCrear, puedeEditar, puedeEliminar }: {
  gastos: Gasto[]
  guardar: (metodo: 'POST' | 'PATCH' | 'DELETE', id: number | null, datos?: ReturnType<typeof formulario>) => Promise<boolean>
  puedeCrear: boolean; puedeEditar: boolean; puedeEliminar: boolean
}) {
  const [id, setId] = useState<number | null>(null)
  const [form, setForm] = useState(formulario)
  const [ocupado, setOcupado] = useState(false)
  function limpiar() { setId(null); setForm(formulario()) }
  async function enviar(metodo: 'POST' | 'PATCH' | 'DELETE', registro: number | null) {
    setOcupado(true)
    try {
      if (await guardar(metodo, registro, form) && (metodo !== 'DELETE' || registro === id)) limpiar()
    } finally { setOcupado(false) }
  }
  return <section className="space-y-8">
    {(id ? puedeEditar : puedeCrear) && <form className={`grid items-end gap-5 rounded-3xl border p-6 shadow-sm sm:grid-cols-2 md:p-8 lg:grid-cols-4 ${id ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}
      onSubmit={e => { e.preventDefault(); void enviar(id ? 'PATCH' : 'POST', id) }}>
      <h2 className="flex items-center gap-2 text-xl font-black text-[#001F3F] sm:col-span-2 lg:col-span-4"><FileText className={id ? "text-blue-500" : "text-[#FFB800]"} />{id ? 'Editar gasto' : 'Registrar gasto de empresa'}</h2>
      <label className="text-xs font-black uppercase tracking-widest text-slate-600">Fecha<input className={campo} type="date" required value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} /></label>
      <label className="text-xs font-black uppercase tracking-widest text-slate-600">Categoría<select className={campo} required value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })}>
        <option value="">Selecciona una categoría</option>
        {categoriasEmpresa.map(c => <option key={c}>{c}</option>)}
      </select></label>
      <label className="text-xs font-black uppercase tracking-widest text-slate-600">Valor gastado ($)<input className={campo} type="number" required min="0.01" max="999999999" step="0.01" value={form.valor} onChange={e => setForm({ ...form, valor: e.target.value })} /></label>
      {campos.map(([clave, etiqueta]) => <label className="text-xs font-black uppercase tracking-widest text-slate-600" key={clave}>{etiqueta}
        <input className={campo} required={clave === 'concepto'} maxLength={clave === 'descripcion' || clave === 'observacion' ? 2000 : 191}
          value={form[clave]} onChange={e => setForm({ ...form, [clave]: e.target.value })} />
      </label>)}
      <div className="mt-2 flex gap-4 sm:col-span-2 lg:col-span-4">
        <button className={`flex-1 rounded-xl py-4 text-sm font-black uppercase tracking-widest text-white shadow-sm transition-colors disabled:opacity-50 ${id ? 'bg-blue-600 hover:bg-blue-500' : 'bg-[#001F3F] hover:bg-[#003366]'}`} disabled={ocupado}>{id ? 'Guardar corrección' : 'Registrar gasto'}</button>
        {id && <button type="button" className="rounded-xl bg-slate-100 px-6 text-sm font-black uppercase text-[#001F3F] hover:bg-slate-200" disabled={ocupado} onClick={limpiar}>Cancelar</button>}
      </div>
    </form>}
    <DetalleGastos gastos={gastos} editando={id} acciones={puedeEditar || puedeEliminar ? g => <div className="flex gap-3">
      {puedeEditar && <button disabled={ocupado} aria-label="Editar gasto" title="Editar gasto" className={accion + ' text-blue-600 hover:bg-blue-50'} onClick={() => { setId(g.id); setForm(formulario(g)) }}><Edit2 size={14} /></button>}
      {puedeEliminar && <button disabled={ocupado} aria-label="Eliminar gasto" title="Eliminar gasto" className={accion + ' text-red-600 hover:bg-red-50'} onClick={() => {
        if (window.confirm('¿Eliminar este gasto de empresa?')) void enviar('DELETE', g.id)
      }}><Trash2 size={14} /></button>}
    </div> : undefined} />
  </section>
}

export function ReporteEmpresa({ gastos, operativo }: {
  gastos: Gasto[]
  operativo: { mes: string; valor: number }[]
}) {
  const meses = new Map<string, { operativo: number; empresa: number }>()
  const categorias = new Map<string, number>()
  for (const gasto of operativo) {
    const fila = meses.get(gasto.mes) ?? { operativo: 0, empresa: 0 }
    fila.operativo += Math.round(gasto.valor * 100)
    meses.set(gasto.mes, fila)
  }
  for (const gasto of gastos) {
    const mes = gasto.fecha.slice(0, 7)
    const fila = meses.get(mes) ?? { operativo: 0, empresa: 0 }
    const centavos = Math.round(Number(gasto.valor) * 100)
    fila.empresa += centavos
    meses.set(mes, fila)
    categorias.set(gasto.categoria, (categorias.get(gasto.categoria) ?? 0) + centavos)
  }
  const filas = [...meses].sort(([a], [b]) => b.localeCompare(a))
  const totalOperativo = filas.reduce((s, [, m]) => s + m.operativo, 0)
  const totalEmpresa = filas.reduce((s, [, m]) => s + m.empresa, 0)
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-black uppercase tracking-widest text-[#001F3F]"><BarChart3 size={24} /> Empresa y consolidado</h2>
      <Descargas claseBoton="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black uppercase tracking-widest text-white shadow-sm shadow-emerald-950/20 transition-colors hover:bg-emerald-500 disabled:opacity-50"
        etiquetaExcel={<><FileSpreadsheet size={16} /> Exportar Excel consolidado</>} nombre="Gastos empresa y operativo" datos={() => ({
        columnas: ['Mes', 'Operativo ($)', 'Empresa ($)', 'Total ($)'],
        filas: [...filas.map(([mes, m]) => [mes, m.operativo / 100, m.empresa / 100, (m.operativo + m.empresa) / 100]),
          ['Total', totalOperativo / 100, totalEmpresa / 100, (totalOperativo + totalEmpresa) / 100]],
        hojas: [
          { nombre: 'Detalle empresa', columnas: ['Fecha', 'Categoría', 'Concepto', 'Proveedor', 'Comprobante', 'Descripción', 'Observación', 'Valor ($)'],
            filas: gastos.map(g => [g.fecha.slice(0, 10), g.categoria, g.concepto, g.proveedor ?? '', g.comprobante ?? '', g.descripcion ?? '', g.observacion ?? '', Number(g.valor)]) },
          { nombre: 'Por categoría', columnas: ['Categoría', 'Valor ($)'], filas: [...categorias].map(([c, v]) => [c, v / 100]) }
        ]
      })} />
    </div>
    <div className="grid gap-6 md:grid-cols-3">
      {[
        { nombre: 'Gasto operativo', valor: totalOperativo, Icono: Target, color: 'text-red-600' },
        { nombre: 'Gasto empresa', valor: totalEmpresa, Icono: FileText, color: 'text-red-600' },
        { nombre: 'Gasto total', valor: totalOperativo + totalEmpresa, Icono: DollarSign, color: 'text-[#001F3F]' }
      ].map(({ nombre, valor, Icono, color }) =>
        <article key={nombre} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="mb-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-600"><Icono size={14} />{nombre}</p>
          <strong className={`font-mono text-3xl font-black ${color}`}>{moneda.format(valor / 100)}</strong>
        </article>)}
    </div>
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <TablaEmpresa titulo="Consolidado mensual" columnas={['Mes', 'Operativo', 'Empresa', 'Total'].map(nombre => ({ nombre, numerica: nombre !== 'Mes' }))}>
        {filas.map(([mes, m]) => <tr key={mes} className="transition-colors hover:bg-slate-50">
          <th scope="row" className="p-4 font-black text-[#001F3F]">{mes}</th>
          <td className="p-4 text-right font-mono text-slate-600">{moneda.format(m.operativo / 100)}</td>
          <td className="p-4 text-right font-mono text-slate-600">{moneda.format(m.empresa / 100)}</td>
          <td className="p-4 text-right font-mono font-black">{moneda.format((m.operativo + m.empresa) / 100)}</td>
        </tr>)}
        {!filas.length && <tr><td colSpan={4} className="p-12 text-center font-bold text-slate-400">Sin gastos en el período.</td></tr>}
      </TablaEmpresa>
      <TablaEmpresa titulo="Gastos de empresa por categoría" columnas={[{ nombre: 'Categoría' }, { nombre: 'Gastado', numerica: true }]}>
        {[...categorias].sort((a, b) => b[1] - a[1]).map(([categoria, valor]) =>
          <tr key={categoria} className="transition-colors hover:bg-slate-50">
            <th scope="row" className="p-4 font-black text-[#001F3F]">{categoria}</th>
            <td className="p-4 text-right font-mono font-bold text-red-600">{moneda.format(valor / 100)}</td>
          </tr>)}
        {!categorias.size && <tr><td colSpan={2} className="p-12 text-center font-bold text-slate-400">Sin gastos de empresa en el período.</td></tr>}
      </TablaEmpresa>
    </div>
    <DetalleGastos gastos={gastos} />
  </section>
}
