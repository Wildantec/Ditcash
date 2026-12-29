"use client";
import { useState, type ReactNode } from 'react';
import type { Mes, Reparacion } from './ServicioTecnicoClient';
import type { Gasto } from './GastosEmpresa';
import { recibido, pendiente, estadoCobro, resumenPeriodo, centavos, cobroVigente, resultadoDirectoEsperado, costoAsumido } from '@/lib/servicio-tecnico-finanzas';
const moneda = (n: number) => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(n);
const campo = 'w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm outline-none focus:border-[#FFB800]';
const boton = 'px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-black uppercase tracking-wider hover:bg-slate-50 disabled:opacity-40';
export const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
const sumar = <T,>(filas: T[], valor: (r: T) => number) => filas.reduce((a, r) => a + centavos(valor(r)), 0) / 100;

export function Tabla({ titulo, columnas, filas }: { titulo: string; columnas: string[]; filas: ReactNode[][] }) {
  const [pagina, setPagina] = useState(0);
  const ultima = Math.max(0, Math.ceil(filas.length / 15) - 1);
  const actual = Math.min(pagina, ultima);
  return <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
    <h3 className="p-5 bg-slate-50 border-b border-slate-200 text-sm font-black uppercase tracking-widest">{titulo}</h3>
    <div className="overflow-x-auto"><table className="w-full text-left whitespace-nowrap text-xs"><thead className="bg-slate-50 text-slate-600 uppercase text-[11px] tracking-widest"><tr>{columnas.map(c => <th key={c} className="p-4">{c}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filas.slice(actual * 15, actual * 15 + 15).map((fila, i) => <tr key={i} className="hover:bg-slate-50">{fila.map((v, j) => <td key={j} className="p-4">{v}</td>)}</tr>)}{!filas.length && <tr><td colSpan={columnas.length} className="p-10 text-center text-slate-400">Sin registros para esta selección.</td></tr>}</tbody></table></div>
    <div className="flex justify-between items-center p-4 text-xs text-slate-600"><span>{filas.length} registros · Página {actual + 1} de {ultima + 1}</span><div className="flex gap-2"><button className={boton} disabled={!actual} onClick={() => setPagina(actual - 1)}>Anterior</button><button className={boton} disabled={actual === ultima} onClick={() => setPagina(actual + 1)}>Siguiente</button></div></div>
  </section>;
}
const coloresTarjeta: Record<string,string> = {
  'Gasto bruto operativo': 'text-red-600', 'Gastos de Empresa seleccionados': 'text-red-600', 'Sin comprobante': 'text-red-600',
  'Cobros recibidos': 'text-emerald-600', 'Disponible sin arrastre': 'text-emerald-600', 'Cobros seleccionados': 'text-emerald-600', 'De meses anteriores': 'text-emerald-600'
};
function Tarjetas({ datos }: { datos: [string, number, string?][] }) { return <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{datos.map(([nombre, valor, nota]) => <article key={nombre} className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm"><p className="text-[10px] uppercase font-black tracking-widest text-slate-600 mb-2">{nombre}</p><strong className={`font-mono text-3xl font-black ${coloresTarjeta[nombre]||'text-[#001F3F]'}`}>{moneda(valor)}</strong>{nota && <p className="mt-2 text-xs text-slate-500">{nota}</p>}</article>)}</div> }

export function GestionCobro({ reparacion: r, puedeCrear, puedeEditar, cerrar, actualizar }: { reparacion: Reparacion; puedeCrear: boolean; puedeEditar: boolean; cerrar: () => void; actualizar: () => Promise<void> }) {
  const [total, setTotal] = useState(r.valorACobrar === null ? '' : String(r.valorACobrar));
  const [sinCobro, setSinCobro] = useState(!!r.motivoSinCobro);
  const [motivo, setMotivo] = useState(r.motivoSinCobro || '');
  const [fecha, setFecha] = useState(hoy);
  const [importe, setImporte] = useState('');
  const [solicitudId, setSolicitudId] = useState(() => crypto.randomUUID());
  const [comprobante, setComprobante] = useState('');
  const [fechaHistorico, setFechaHistorico] = useState('');
  const [referenciaHistorico, setReferenciaHistorico] = useState('');
  const [solicitudHistorico] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [anularId,setAnularId]=useState<number|null>(null);
  const [motivoAnular,setMotivoAnular]=useState('');
  const bloqueoCobro = sinCobro
    ? 'La empresa asume este saldo: no se registran cobros ni abonos. Desmarca la opción en Condiciones del cobro si el cliente va a pagar.'
    : r.motivoSinCobro ? 'Guarda las condiciones para volver a habilitar los cobros.'
    : r.valorACobrar === null ? 'Define y guarda primero el importe total al cliente.'
    : pendiente(r) === 0 ? 'Esta reparación no tiene saldo pendiente.' : '';
  async function guardar(method: string, body: object) {
    setOcupado(true); setError('');
    try { const res = await fetch('/api/servicio-tecnico/cobros', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reparacionId: r.id, solicitudId, ...body }) }); const data = await res.json(); if (!data.success) { setError(data.error); return; } await actualizar(); if (method === 'POST') setSolicitudId(crypto.randomUUID()); setImporte(''); setComprobante(''); setAnularId(null); setMotivoAnular(''); setError('Guardado correctamente.'); }
    catch { setError('No se pudo guardar. Revisa la conexión e intenta nuevamente.'); } finally { setOcupado(false); }
  }
  return <div className="fixed inset-0 z-50 bg-[#001F3F]/60 flex justify-end" role="dialog" aria-modal="true" aria-label="Detalle y cobros de reparación"><section className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 space-y-6 text-[#001F3F]">
    <div className="flex justify-between gap-3"><h2 className="font-black text-xl">REP-{r.id} · {r.cliente}</h2><button autoFocus className={boton} onClick={cerrar} disabled={ocupado}>Cerrar</button></div>
    <p className="text-sm">{r.equipo.nombre} · Origen {r.mes.mesAnio} · {r.descripcion}</p>
    <p className="text-sm">Costo taller: <b>{moneda(r.valorGastado)}</b> · Recibido acumulado: <b>{moneda(recibido(r))}</b> · {estadoCobro(r)} · Pendiente: <b>{pendiente(r) === null ? 'Por definir' : moneda(pendiente(r)!)}</b></p>
    <p className="text-xs text-slate-500">Resultado directo recuperado: {moneda(recibido(r) - r.valorGastado)}. {resultadoDirectoEsperado(r)!==null && `Resultado esperado: ${moneda(resultadoDirectoEsperado(r)!)}.`}</p>
    {r.valorRecuperado > 0 && <form className="bg-amber-50 border border-amber-200 p-4 rounded-3xl space-y-3 text-sm" onSubmit={e => { e.preventDefault(); void guardar('POST', { solicitudId: solicitudHistorico, confirmarHistorico: true, fecha: fechaHistorico, comprobante: referenciaHistorico }); }}>
      <h3 className="font-black">Confirmar cobro histórico</h3>
      <p>Cobro histórico sin fecha: {moneda(r.valorRecuperado)}. Ya cuenta en el recibido acumulado, pero no en el saldo de ningún mes. Indica qué día se recibió para pasarlo al historial.</p>
      <fieldset disabled={!puedeCrear || ocupado} className="space-y-3 disabled:opacity-50">
      <label className="block text-xs font-bold">Fecha real de recepción<input required className={campo} type="date" max={hoy()} value={fechaHistorico} onChange={e => setFechaHistorico(e.target.value)} /></label>
      <label className="block text-xs font-bold">Comprobante / referencia (opcional)<input className={campo} maxLength={191} value={referenciaHistorico} onChange={e => setReferenciaHistorico(e.target.value)} /></label>
      <p className="text-xs text-slate-500">Sumará {moneda(r.valorRecuperado)} al disponible del mes de esa fecha, que debe estar abierto.</p>
      <button className="bg-[#001F3F] text-white px-4 py-3 rounded-xl text-xs font-black disabled:cursor-not-allowed">Confirmar fecha de cobro</button>
      </fieldset>
    </form>}
    <form className="space-y-3 border rounded-3xl p-4" onSubmit={e => { e.preventDefault(); void guardar('PATCH', { valorACobrar: total, sinCobro, motivo }); }}>
      <h3 className="font-black">Condiciones del cobro</h3><label className="block text-xs font-bold">Importe total al cliente (dejar vacío si aún no se conoce)<input className={campo} type="number" min={recibido(r)} max="999999999" step="0.01" value={total} onChange={e => setTotal(e.target.value)} /></label>
      <p className="text-xs text-slate-500">Es lo que debe pagar el cliente. Guardarlo no registra dinero ni cambia el Saldo Disponible.</p>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={sinCobro} onChange={e => setSinCobro(e.target.checked)} />Saldo asumido por la empresa / sin cobro autorizado</label>
      {sinCobro && <label className="block text-xs font-bold">Motivo y autorización (obligatorio)<textarea required maxLength={2000} className={campo} value={motivo} onChange={e => setMotivo(e.target.value)} /></label>}
      <p className="text-xs text-slate-500">Cambiar las condiciones no modifica el gasto ni los cobros de meses cerrados. Una autorización excluye el saldo de la cartera, pero conserva su historial.</p>
      <button disabled={!puedeEditar || ocupado} className={boton}>Guardar condiciones</button>
    </form>
    <form className={`border rounded-3xl p-4 ${bloqueoCobro ? 'bg-slate-50' : ''}`} onSubmit={e => { e.preventDefault(); if (!bloqueoCobro) void guardar('POST', { fecha, importe, comprobante }); }}>
      <h3 className="font-black mb-3">Registrar cobro / abono</h3>
      {bloqueoCobro && <p role="status" className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-sm mb-3">{bloqueoCobro}</p>}
      <fieldset disabled={!puedeCrear || ocupado || !!bloqueoCobro} className="space-y-3 disabled:opacity-50">
      <label className="block text-xs font-bold">Fecha real de recepción<input required className={campo} type="date" max={hoy()} value={fecha} onChange={e => setFecha(e.target.value)} /></label>
      <label className="block text-xs font-bold">Importe recibido<input required className={campo} type="number" min="0.01" max={pendiente(r) || 0} step="0.01" value={importe} onChange={e => setImporte(e.target.value)} /></label>
      <label className="block text-xs font-bold">Comprobante / referencia<input className={campo} maxLength={191} value={comprobante} onChange={e => setComprobante(e.target.value)} /></label>
      <p className="text-xs text-slate-500">El importe aumenta el disponible del mes de recepción, que debe estar abierto. No es necesario reabrir {r.mes.mesAnio}.</p>
      <button className="bg-[#001F3F] text-white px-4 py-3 rounded-xl text-xs font-black disabled:cursor-not-allowed">Registrar cobro</button>
      </fieldset>
    </form>
    {error && <p role="status" className="sticky bottom-0 z-10 bg-white border border-slate-200 shadow-lg rounded-xl p-3 text-sm font-bold">{error}</p>}
    {anularId!==null&&<form className="border border-red-200 rounded-3xl p-4 space-y-3" onSubmit={e=>{e.preventDefault();void guardar('PATCH',{cobroId:anularId,motivo:motivoAnular});}}><label className="text-xs font-bold">Motivo obligatorio de anulación<textarea className={campo} required maxLength={2000} value={motivoAnular} onChange={e=>setMotivoAnular(e.target.value)}/></label><p className="text-xs">Se conserva el historial. Solo se puede anular si el mes del cobro está abierto.</p><button disabled={ocupado||!puedeEditar} className={boton}>Confirmar anulación</button><button type="button" className={boton} onClick={()=>setAnularId(null)}>Cancelar</button></form>}
    {!!r.ajustes?.length && <details className="border rounded-3xl p-4"><summary className="cursor-pointer font-bold">Historial de condiciones y autorizaciones</summary><ul className="space-y-3 mt-3 text-xs">{r.ajustes.map(a => <li key={a.id}>{a.nuevo.historicoConfirmado ? <><b>{a.creadoEn.slice(0, 10)}</b> / Cobro histórico de {moneda(a.nuevo.historicoConfirmado.importe)} confirmado con fecha {a.nuevo.historicoConfirmado.fecha}</> : <><b>{a.creadoEn.slice(0, 10)}</b> / Total al cliente: {a.nuevo.valorACobrar === null ? 'Por definir' : moneda(a.nuevo.valorACobrar)} / {a.nuevo.motivoSinCobro || 'Cobro al cliente'}</>}</li>)}</ul></details>}
    <Tabla titulo="Historial de cobros" columnas={['Fecha', 'Importe', 'Referencia', 'Estado']} filas={r.cobros.map(c => [c.fecha.slice(0, 10), moneda(Number(c.importe)), c.comprobante || '—',c.anuladoEn?`Anulado: ${c.motivoAnulacion}`:<button disabled={!puedeEditar||ocupado} className={boton} onClick={()=>setAnularId(c.id)}>Anular con motivo</button>])} />
  </section></div>;
}

export function PanelServicioTecnico({ cargandoEmpresa, reparaciones, meses, gastos, desde, hasta, mesFiltro, errorEmpresa, errorOperativo, gestionar }: { cargandoEmpresa: boolean; reparaciones: Reparacion[]; meses: Mes[]; gastos: Gasto[]; desde: string; hasta: string; mesFiltro: string; errorEmpresa: string; errorOperativo: boolean; gestionar: (id: number) => void }) {
  const [vista, setVista] = useState('Operativo');
  const [seccion, setSeccion] = useState('Resumen mensual');
  const [buscar, setBuscar] = useState('');
  const [estado, setEstado] = useState('');
  const [producto, setProducto] = useState('');
  const [origen, setOrigen] = useState('');
  const [edad, setEdad] = useState('');
  const [categoria, setCategoria] = useState('');
  const [sinComprobante, setSinComprobante] = useState(false);
  const [carteraActual, setCarteraActual] = useState(true);
  const [ranking, setRanking] = useState('ingresos');
  const [productoAbierto, setProductoAbierto] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState('');
  const inicio = mesFiltro ? `${mesFiltro}-01` : desde;
  const finMes = mesFiltro ? new Date(Number(mesFiltro.slice(0, 4)), Number(mesFiltro.slice(5, 7)), 0).toLocaleDateString('en-CA') : hasta;
  const fin = mesFiltro === hoy().slice(0, 7) && finMes > hoy() ? hoy() : finMes;
  const valido = !!inicio && !!fin && inicio <= fin;
  const dentro = (f: string) => valido && f.slice(0, 10) >= inicio && f.slice(0, 10) <= fin;
  const coincide = (r: Reparacion) => (!buscar || `${r.id} ${r.cliente} ${r.comprobante || ''} ${r.equipo.nombre}`.toLowerCase().includes(buscar.toLowerCase())) && (!producto || String(r.equipoId) === producto) && (!estado || estadoCobro(r) === estado);
  const periodo = reparaciones.filter(r => dentro(r.fecha));
  const seleccion = periodo.filter(coincide);
  const presupuesto = sumar(meses.filter(m => m.mesAnio >= inicio.slice(0, 7) && m.mesAnio <= fin.slice(0, 7)), m => m.presupuesto);
  const resumen = resumenPeriodo(reparaciones, presupuesto, inicio, fin);
  const cobros = reparaciones.flatMap(r => r.cobros.map(c => ({ ...c, r }))).filter(c => cobroVigente(c, fin) && dentro(c.fecha) && coincide(c.r) && (!origen || (origen === 'anteriores' ? c.r.mes.mesAnio < c.fecha.slice(0, 7) : c.r.mes.mesAnio === c.fecha.slice(0, 7))));
  const corte = carteraActual ? undefined : fin;
  const deudas = reparaciones.filter(r => coincide(r) && (!corte || r.fecha.slice(0, 10) <= corte) && (pendiente(r, corte) === null || (pendiente(r, corte) || 0) > 0)).filter(r => { const dias = Math.floor((Date.parse(corte || hoy()) - Date.parse(r.fecha.slice(0, 10))) / 86400000); return !edad || (edad === '30' ? dias <= 30 : edad === '60' ? dias > 30 && dias <= 60 : dias > 60); });
  const gastosPeriodo = gastos.filter(g => dentro(g.fecha));
  const empresa = gastosPeriodo.filter(g => (!buscar || `${g.concepto} ${g.proveedor || ''} ${g.comprobante || ''}`.toLowerCase().includes(buscar.toLowerCase())) && (!categoria || g.categoria === categoria) && (!sinComprobante || !g.comprobante));
  const rankingProductos = [...new Set(seleccion.map(r => r.equipoId))].map(id => { const filas = seleccion.filter(r => r.equipoId === id); return { id, nombre: filas[0].equipo.nombre, filas, gasto: sumar(filas, r => r.valorGastado), pendiente: sumar(filas, r => pendiente(r) || 0) }; }).sort((a, b) => ranking === 'costo' ? b.gasto - a.gasto : ranking === 'pendiente' ? b.pendiente - a.pendiente : b.filas.length - a.filas.length);
  const detalle = (filas: Reparacion[]) => filas.map(r => [<button key={r.id} className="underline font-bold" onClick={() => gestionar(r.id)}>REP-{r.id}</button>, r.fecha.slice(0, 10), r.cliente, r.equipo.nombre, moneda(r.valorGastado), r.valorACobrar === null ? 'Por definir' : moneda(Number(r.valorACobrar)), moneda(recibido(r)), pendiente(r) === null ? 'Por definir' : moneda(pendiente(r)!), estadoCobro(r), moneda(recibido(r) - r.valorGastado), resultadoDirectoEsperado(r) === null ? 'Por definir' : moneda(resultadoDirectoEsperado(r)!)]);
  const columnasDetalle = ['Reparación', 'Fecha origen', 'Cliente', 'Producto', 'Costo taller', 'Total al cliente', 'Recibido acumulado', 'Pendiente', 'Estado', 'Resultado recuperado', 'Resultado esperado'];
  const mesComparado = inicio.slice(0, 7);
  const previo = new Date(Number(mesComparado.slice(0, 4)), Number(mesComparado.slice(5, 7)) - 2, 1);
  const mesPrevio = `${previo.getFullYear()}-${String(previo.getMonth() + 1).padStart(2, '0')}`;
  const ultimoActual = new Date(Number(mesComparado.slice(0, 4)), Number(mesComparado.slice(5, 7)), 0).getDate();
  const ultimoPrevio = new Date(previo.getFullYear(), previo.getMonth() + 1, 0).getDate();
  const diaFin = Number(fin.slice(8, 10)) === ultimoActual ? ultimoPrevio : Math.min(Number(fin.slice(8, 10)), ultimoPrevio);
  const finPrevio = `${mesPrevio}-${String(diaFin).padStart(2, '0')}`;
  const comparacion = resumenPeriodo(reparaciones, meses.find(m => m.mesAnio === mesPrevio)?.presupuesto || 0, `${mesPrevio}-${String(Math.min(Number(inicio.slice(8, 10)), diaFin)).padStart(2, '0')}`, finPrevio);
  const mesesResumen = meses.filter(m => m.mesAnio >= inicio.slice(0, 7) && m.mesAnio <= fin.slice(0, 7)).map(m => { const d = m.mesAnio + '-01'; const h = new Date(Number(m.mesAnio.slice(0, 4)), Number(m.mesAnio.slice(5, 7)), 0).toLocaleDateString('en-CA'); return { mes: m.mesAnio, presupuesto: m.presupuesto, ...resumenPeriodo(reparaciones, m.presupuesto, d < inicio ? inicio : d, h > fin ? fin : h) }; });
  async function exportar() {
    try {
      const { Workbook } = await import('exceljs'); const libro = new Workbook();
      function hoja(nombre: string, columnas: string[], filas: (string | number | null)[][]) { const h = libro.addWorksheet(nombre); h.addRow([`${vista} · ${seccion}`, inicio, fin]); h.addRow(['Filtros', buscar, estado, producto, origen, edad, categoria, sinComprobante ? 'Sin comprobante' : '', carteraActual ? 'Cartera actual' : 'Cartera al cierre']); h.addRow(columnas); filas.forEach(f => h.addRow(f)); h.getRow(3).font = { bold: true, color: { argb: 'FFFFFFFF' } }; h.getRow(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001F3F' } }; h.columns.forEach(c => c.width = 24); }
      if (vista !== 'Empresa') {
        hoja('Resumen mensual', ['Mes', 'Presupuesto', 'Gasto', 'Cobros recibidos', 'Disponible sin arrastre', 'Balance flujo'], mesesResumen.map(m => [m.mes, m.presupuesto, m.gasto, m.cobrado, m.disponible, m.flujo]));
        hoja('Reparaciones', ['ID', 'Mes origen', 'Fecha', 'Cliente', 'Producto', 'Costo', 'Total al cliente', 'Recibido acumulado', 'Pendiente', 'Estado', 'Motivo autorizado', 'Resultado recuperado', 'Resultado esperado'], seleccion.map(r => [r.id, r.mes.mesAnio, r.fecha.slice(0, 10), r.cliente, r.equipo.nombre, r.valorGastado, r.valorACobrar === null ? null : Number(r.valorACobrar), recibido(r), pendiente(r), estadoCobro(r), r.motivoSinCobro, recibido(r) - r.valorGastado, resultadoDirectoEsperado(r)]));
        hoja('Cobros recibidos', ['Fecha cobro', 'ID reparación', 'Cliente', 'Producto', 'Mes origen', 'Importe', 'Comprobante'], cobros.map(c => [c.fecha.slice(0, 10), c.r.id, c.r.cliente, c.r.equipo.nombre, c.r.mes.mesAnio, Number(c.importe), c.comprobante]));
        hoja('Cartera pendiente', ['ID', 'Cliente', 'Mes origen', 'Pendiente', 'Observación'], deudas.map(r => [r.id, r.cliente, r.mes.mesAnio, pendiente(r, corte), r.valorACobrar === null ? 'Importe por definir' : !carteraActual && r.valorRecuperado ? 'Histórico sin fecha: cierre no conciliado' : '']));
        hoja('Productos', ['Producto', 'Ingresos', 'Clientes distintos', 'Costo', 'Pendiente conocido'], rankingProductos.map(p => [p.nombre, p.filas.length, new Set(p.filas.map(r => r.cliente)).size, p.gasto, p.pendiente]));
      }
      if(vista==='Consolidado') hoja('Gastos consolidados',['Mes','Gasto operativo general','Gasto Empresa filtrado','Gasto bruto conjunto'],[...new Set([...periodo.map(r=>r.fecha.slice(0,7)),...empresa.map(g=>g.fecha.slice(0,7))])].sort().map(m=>{const op=sumar(periodo.filter(r=>r.fecha.slice(0,7)===m),r=>r.valorGastado);const emp=sumar(empresa.filter(g=>g.fecha.slice(0,7)===m),g=>Number(g.valor));return [m,op,emp,op+emp];}));
      if (vista !== 'Operativo') hoja('Empresa', ['Fecha', 'Categoría', 'Concepto', 'Proveedor', 'Comprobante', 'Importe'], empresa.map(g => [g.fecha.slice(0, 10), g.categoria, g.concepto, g.proveedor || '', g.comprobante || '', Number(g.valor)]));
      const buffer = await libro.xlsx.writeBuffer(); const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); const a = document.createElement('a'); a.href = url; a.download = `Servicio_tecnico_${vista}_${inicio}_${fin}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setMensaje('No se pudo exportar el reporte. Intenta nuevamente.'); }
  }
  if (!valido) return <p role="alert">Selecciona un período válido.</p>;
  return <section className="space-y-6">
    <nav className="flex flex-wrap gap-3" aria-label="Tipo de reporte">{['Operativo', 'Empresa', 'Consolidado'].map(v => <button key={v} className={boton + ' aria-pressed:bg-[#001F3F] aria-pressed:text-white'} aria-pressed={vista === v} onClick={() => { setVista(v); setBuscar(''); setEstado(''); setProducto(''); setCategoria(''); }}>{v}</button>)}</nav>
    {vista !== 'Operativo' && cargandoEmpresa ? <p>Cargando datos de Empresa...</p> : ((vista !== 'Empresa' && errorOperativo) || (vista !== 'Operativo' && errorEmpresa)) ? <p role="alert">No se puede generar este reporte porque faltan datos. {errorEmpresa}</p> : <>
      <div className="flex justify-between flex-wrap gap-3"><h2 className="font-black uppercase tracking-widest text-xl">{vista} · {inicio} al {fin}</h2><button className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest px-6 py-3 rounded-xl" onClick={() => void exportar()}>Exportar Excel detallado</button></div>
      {mensaje && <p role="alert">{mensaje}</p>}
      {vista === 'Operativo' && <nav className="flex flex-wrap gap-2" aria-label="Secciones de reporte">{['Resumen mensual', 'Cobros recibidos', 'Cartera pendiente', 'Productos', 'Detalle de reparaciones'].map(s => <button key={s} className={boton + ' aria-pressed:bg-slate-200'} aria-pressed={s === seccion} onClick={() => { setSeccion(s); setEstado(''); }}>{s}</button>)}</nav>}
      <details className="bg-white border border-slate-200 p-4 rounded-3xl"><summary className="cursor-pointer text-xs font-black">Filtros de detalle {buscar || estado || producto || categoria || edad || origen || sinComprobante ? ' / Hay filtros activos' : ''}</summary><div className="grid gap-3 mt-4 sm:grid-cols-3">
        <input className={campo} aria-label="Buscar en reporte" placeholder="Cliente, producto, proveedor, comprobante?" value={buscar} onChange={e => setBuscar(e.target.value)} />
        {vista !== 'Empresa' && <><select aria-label="Estado del cobro" className={campo} value={estado} onChange={e => setEstado(e.target.value)}><option value="">Todos los estados actuales</option>{['Pendiente', 'Abono parcial', 'Pagado', 'Por definir importe', 'Sin cobro autorizado'].map(s => <option key={s}>{s}</option>)}</select><select aria-label="Producto del reporte" className={campo} value={producto} onChange={e => setProducto(e.target.value)}><option value="">Todos los productos</option>{[...new Map(reparaciones.map(r => [r.equipoId, r.equipo])).values()].map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></>}
        {vista !== 'Operativo' && <><select aria-label="Categoría de empresa" className={campo} value={categoria} onChange={e => setCategoria(e.target.value)}><option value="">Todas las categorías</option>{[...new Set(gastos.map(g => g.categoria))].map(c => <option key={c}>{c}</option>)}</select><label className="text-sm"><input type="checkbox" checked={sinComprobante} onChange={e => setSinComprobante(e.target.checked)} /> Solo sin comprobante</label></>}
        <button className={boton} onClick={() => { setBuscar(''); setEstado(''); setProducto(''); setCategoria(''); setEdad(''); setOrigen(''); setSinComprobante(false); }}>Limpiar filtros</button>
      </div><p className="text-xs mt-3 text-slate-500">Las tarjetas y el resumen mensual representan el fondo general del período. Los filtros de detalle no asignan presupuesto a un cliente o producto.</p></details>
      {(vista === 'Consolidado' || (vista === 'Operativo' && seccion === 'Resumen mensual')) && <>
        <Tarjetas datos={[["Presupuesto asignado", presupuesto], ["Gasto bruto operativo", resumen.gasto], ["Cobros recibidos", resumen.cobrado], ["Disponible sin arrastre", resumen.disponible, inicio.slice(0, 7) !== fin.slice(0, 7) ? 'Suma de disponibilidades independientes; no es saldo de caja.' : 'Presupuesto - gasto + cobros del mes.']]} />
        <p className="text-sm">{resumen.cantidad} reparaciones · Balance de flujo: <b>{moneda(resumen.flujo)}</b> · Costo promedio: {moneda(resumen.cantidad ? resumen.gasto / resumen.cantidad : 0)}. Un flujo negativo no equivale necesariamente a pérdida.</p>
        {inicio.slice(0, 7) === fin.slice(0, 7) && <Tabla titulo={`Comparación con ${mesPrevio} · hasta día ${diaFin}`} columnas={['Indicador', 'Selección actual', 'Período anterior', 'Diferencia']} filas={[["Gasto", resumen.gasto, comparacion.gasto], ["Cobros", resumen.cobrado, comparacion.cobrado], ["Balance flujo", resumen.flujo, comparacion.flujo]].map(([n, a, b]) => [String(n), moneda(Number(a)), moneda(Number(b)), moneda(Number(a) - Number(b))])} />}
        <Tabla titulo="Resumen mensual · sin arrastre entre meses" columnas={['Mes', 'Asignado', 'Gasto', 'Cobros', 'Disponible', 'Flujo']} filas={mesesResumen.map(m => [m.mes, moneda(m.presupuesto), moneda(m.gasto), moneda(m.cobrado), moneda(m.disponible), moneda(m.flujo)])} />
        {reparaciones.some(r => r.valorRecuperado > 0) && <p className="bg-amber-50 p-4 rounded-xl text-sm">Hay recuperaciones históricas sin fecha confirmada. Se conservan en cada reparación, pero no se incluyen en cobros ni disponibilidad mensual. Los cierres de cartera que las involucren requieren conciliación.</p>}
        <details className="bg-white p-4 border rounded-3xl"><summary className="font-bold cursor-pointer">Puntos de atención de la cartera actual</summary><p className="mt-3 text-sm">{reparaciones.filter(r => r.valorACobrar === null && !r.motivoSinCobro).length} importes por definir · {reparaciones.filter(r => (pendiente(r) || 0) > 0).length} reparaciones con saldo conocido · {reparaciones.filter(r => r.motivoSinCobro).length} autorizaciones de costo asumido. Pendiente conocido: {moneda(sumar(reparaciones, r => pendiente(r) || 0))}. Costo directo asumido autorizado: {moneda(sumar(reparaciones,costoAsumido))}.</p></details>
      </>}
      {vista === 'Operativo' && seccion === 'Cobros recibidos' && <>
        <select className={campo} aria-label="Origen del cobro" value={origen} onChange={e => setOrigen(e.target.value)}><option value="">Todos los orígenes</option><option value="mismo">Reparaciones del mismo mes del cobro</option><option value="anteriores">Reparaciones de meses anteriores al cobro</option></select>
        <Tarjetas datos={[["Cobros seleccionados", sumar(cobros, c => Number(c.importe))], ["De meses anteriores", sumar(cobros.filter(c => c.r.mes.mesAnio < c.fecha.slice(0, 7)), c => Number(c.importe))]]} />
        <Tabla titulo="Cobros por fecha real de recepción" columnas={['Fecha cobro', 'Reparación', 'Cliente', 'Producto', 'Mes origen', 'Importe', 'Referencia']} filas={cobros.map(c => [c.fecha.slice(0, 10), <button key={c.id} className="underline" onClick={() => gestionar(c.r.id)}>REP-{c.r.id}</button>, c.r.cliente, c.r.equipo.nombre, c.r.mes.mesAnio, moneda(Number(c.importe)), c.comprobante || '—'])} />
      </>}
      {vista === 'Operativo' && seccion === 'Cartera pendiente' && <>
        <div className="flex flex-wrap gap-3"><select className={campo + ' max-w-xs'} aria-label="Fecha de corte de cartera" value={carteraActual ? 'actual' : 'cierre'} onChange={e => setCarteraActual(e.target.value === 'actual')}><option value="actual">Pendiente actual · todos los meses</option><option value="cierre">Pendiente al cierre del período</option></select><select className={campo + ' max-w-xs'} aria-label="Antigüedad del pendiente" value={edad} onChange={e => setEdad(e.target.value)}><option value="">Todas las antigüedades</option><option value="30">Hasta 30 días</option><option value="60">31 a 60 días</option><option value="mas">Más de 60 días</option></select></div>
        <p className="text-xs text-slate-500">La cartera incluye reparaciones de todos los meses. Los estados del filtro son actuales. El corte usa movimientos y condiciones registrados hasta esa fecha. Las recuperaciones antiguas sin fecha requieren conciliación y se excluyen del pendiente conocido.</p>
        <Tarjetas datos={[["Pendiente conocido", sumar(deudas, r => pendiente(r, corte) || 0)], ["Recibido acumulado de esta cartera", sumar(deudas, r => recibido(r)), `${deudas.filter(r => pendiente(r, corte) === null).length} saldos no cuantificables excluidos del pendiente conocido`]]} />
        {[...new Set(deudas.map(r => r.cliente))].map(cliente => <details key={cliente} className="border border-slate-200 bg-white rounded-3xl p-4"><summary className="cursor-pointer font-bold">{cliente} · {moneda(sumar(deudas.filter(r => r.cliente === cliente), r => pendiente(r, corte) || 0))}</summary><div className="mt-4"><Tabla titulo="Reparaciones pendientes" columnas={['Reparación', 'Origen', 'Producto', 'Pendiente al corte', 'Observación']} filas={deudas.filter(r => r.cliente === cliente).map(r => [<button key={r.id} className="underline" onClick={() => gestionar(r.id)}>REP-{r.id}</button>, r.mes.mesAnio, r.equipo.nombre, pendiente(r, corte) === null ? (!carteraActual && r.valorRecuperado ? 'Sin conciliar' : 'Por definir') : moneda(pendiente(r, corte)!), !carteraActual && r.valorRecuperado ? 'Histórico sin fecha: no conciliado' : ''])} /></div></details>)}
        {!deudas.length && <p>Sin pendientes en esta selección.</p>}
      </>}
      {vista === 'Operativo' && seccion === 'Productos' && <>
        <select className={campo} aria-label="Ordenar ranking" value={ranking} onChange={e => setRanking(e.target.value)}><option value="ingresos">Más ingresos por reparación</option><option value="costo">Mayor costo del taller</option><option value="pendiente">Mayor pendiente conocido</option></select>
        <Tabla titulo="Ranking de productos · clic para ver clientes" columnas={['Producto', 'Ingresos', 'Clientes distintos', 'Costo taller', 'Recibido acumulado', 'Pendiente conocido']} filas={rankingProductos.map(p => [<button key={p.id} className="underline font-bold" onClick={() => setProductoAbierto(p.id)}>{p.nombre}</button>, p.filas.length, new Set(p.filas.map(r => r.cliente)).size, moneda(p.gasto), moneda(sumar(p.filas, recibido)), moneda(p.pendiente)])} />
        <p className="text-xs text-slate-500">Se cuentan registros de reparación por tipo de producto, no equipos físicos únicos.</p>
      </>}
      {vista === 'Operativo' && seccion === 'Detalle de reparaciones' && <Tabla titulo="Reparaciones por fecha de origen" columnas={columnasDetalle} filas={detalle(seleccion)} />}
      {vista !== 'Operativo' && <>
        <Tarjetas datos={[["Gastos de Empresa seleccionados", sumar(empresa, g => Number(g.valor))], ["Sin comprobante", sumar(empresa.filter(g => !g.comprobante), g => Number(g.valor))]]} />
        <p className="text-xs text-slate-500">Los gastos de Empresa no afectan el fondo de reparaciones ni su saldo disponible.</p>
        <details className="bg-white rounded-3xl border p-4"><summary className="font-bold cursor-pointer">Ver gastos mensuales</summary>
        {vista==='Consolidado'?<>
        <Tabla titulo="Gastos mensuales / fondos separados" columnas={['Mes','Gasto operativo','Gasto Empresa','Gasto bruto conjunto']} filas={[...new Set([...periodo.map(r=>r.fecha.slice(0,7)),...empresa.map(g=>g.fecha.slice(0,7))])].sort().map(m=>{const op=sumar(periodo.filter(r=>r.fecha.slice(0,7)===m),r=>r.valorGastado);const emp=sumar(empresa.filter(g=>g.fecha.slice(0,7)===m),g=>Number(g.valor));return [m,moneda(op),moneda(emp),moneda(op+emp)];})}/>
        <p className="text-xs p-3">El gasto bruto conjunto es informativo; no se descuenta del fondo operativo. Operativo muestra el gasto general y Empresa respeta sus filtros de detalle.</p>
        </>:<Tabla titulo="Gastos mensuales de Empresa" columnas={['Mes','Registros','Gasto Empresa']} filas={[...new Set(empresa.map(g=>g.fecha.slice(0,7)))].sort().map(m=>[m,empresa.filter(g=>g.fecha.slice(0,7)===m).length,moneda(sumar(empresa.filter(g=>g.fecha.slice(0,7)===m),g=>Number(g.valor)))])}/>}
      </details>
      <Tabla titulo="Empresa por categoría" columnas={['Categoría', 'Registros', 'Gasto']} filas={[...new Set(empresa.map(g => g.categoria))].map(c => [c, empresa.filter(g => g.categoria === c).length, moneda(sumar(empresa.filter(g => g.categoria === c), g => Number(g.valor)))])} />
        <details className="bg-white rounded-3xl border p-4"><summary className="font-bold cursor-pointer">Proveedores y comparación mensual de Empresa</summary>
          <Tabla titulo="Gasto por proveedor" columnas={['Proveedor', 'Registros', 'Gasto']} filas={[...new Set(empresa.map(g => g.proveedor || 'Sin proveedor'))].map(p => [p, empresa.filter(g => (g.proveedor || 'Sin proveedor') === p).length, moneda(sumar(empresa.filter(g => (g.proveedor || 'Sin proveedor') === p), g => Number(g.valor)))])} />
          {inicio.slice(0, 7) === fin.slice(0, 7) && <p className="text-sm p-4">Gasto general de Empresa: {moneda(sumar(gastosPeriodo, g => Number(g.valor)))} / Período anterior comparable: {moneda(sumar(gastos.filter(g => g.fecha.slice(0, 10) >= `${mesPrevio}-${String(Math.min(Number(inicio.slice(8, 10)), diaFin)).padStart(2, '0')}` && g.fecha.slice(0, 10) <= finPrevio), g => Number(g.valor)))}. Comparación general sin filtros de detalle.</p>}
        </details>
        <details className="bg-white rounded-3xl border p-4"><summary className="font-bold cursor-pointer">Ver detalle de gastos de Empresa</summary><Tabla titulo="Gastos de Empresa" columnas={['Fecha', 'Categoría', 'Concepto', 'Proveedor', 'Comprobante', 'Valor']} filas={empresa.map(g => [g.fecha.slice(0, 10), g.categoria, g.concepto, g.proveedor || '—', g.comprobante || '—', moneda(Number(g.valor))])} /></details>
      </>}
    </>}
    {productoAbierto !== null && <div className="fixed inset-0 bg-[#001F3F]/60 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Clientes del producto"><section className="bg-white w-full max-w-4xl p-6 overflow-y-auto space-y-5"><button autoFocus className={boton} onClick={() => setProductoAbierto(null)}>Cerrar detalle de producto</button><Tabla titulo={seleccion.find(r => r.equipoId === productoAbierto)?.equipo.nombre || 'Producto'} columnas={columnasDetalle} filas={detalle(seleccion.filter(r => r.equipoId === productoAbierto))} /></section></div>}
  </section>;
}
