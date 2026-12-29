"use client";

import { PanelServicioTecnico, GestionCobro, hoy } from "./PanelServicioTecnico";
import { recibido, pendiente, estadoCobro, cobroVigente } from "@/lib/servicio-tecnico-finanzas";
import type { Cobro } from "@/lib/servicio-tecnico-finanzas";
import { RegistroEmpresa, type Gasto } from "./GastosEmpresa";
import { useState, useEffect, useCallback, useRef } from "react";
import { FileText, CheckCircle, Trash2, Edit2, DollarSign, Target, Activity, BarChart3, CalendarDays, Lock, Plus, LayoutDashboard, Settings, Building2 } from "lucide-react";

export type Mes = { id: number; mesAnio: string; presupuesto: number; estado: string };
type Equipo = { id: number; nombre: string; habilitado: boolean };
export type Reparacion = { id: number; mesId: number; equipoId: number; fecha: string; cliente: string; descripcion: string | null; comprobante: string | null; valorGastado: number; valorRecuperado: number; resultadoNeto: number; estadoRentabilidad: string; valorACobrar: number | string | null; motivoSinCobro: string | null; fechaSinCobro: string | null; cobros: Cobro[]; ajustes: { id: number; creadoEn: string; anterior: {valorACobrar: number | null; motivoSinCobro: string | null; fechaSinCobro: string | null}; nuevo: {valorACobrar: number | null; motivoSinCobro: string | null; fechaSinCobro: string | null; historicoConfirmado?: {importe: number; fecha: string}} }[]; mes: Mes; equipo: Equipo };

async function solicitarServicioTecnico(url: string, opciones?: RequestInit) {
  try {
    const respuesta = await fetch(url, opciones);
    const data = await respuesta.json();
    return data;
  } catch {
    return { success: false, error: "No se pudo conectar con Servicio Técnico. Intenta nuevamente." };
  }
}

const nombreMes = (mesAnio: string) => {
  const nombre = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(mesAnio + '-01T00:00:00Z'));
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
};
const fechaEnMes = (mesAnio: string) => !mesAnio || hoy().startsWith(mesAnio) ? hoy() : mesAnio + "-01";
const formVacio = (fecha: string) => ({ fecha, cliente: "", equipoId: "", descripcion: "", comprobante: "", valorGastado: "", valorACobrar: "", pagado: false, fechaCobro: fecha, comprobanteCobro: "" });

export default function ServicioTecnicoClient({ puedeCrear, puedeEditar, puedeEliminar }: { puedeCrear: boolean; puedeEditar: boolean; puedeEliminar: boolean }) {
  // --- ESTADOS DE DATOS ---
  const [meses, setMeses] = useState<Mes[]>([]);
  const [reparaciones, setReparaciones] = useState<Reparacion[]>([]);
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [mensaje, setMensaje] = useState({ texto: "", tipo: "" });

  // --- CONTROL DE PESTAÑAS Y FILTROS ---
  const [tabActiva, setTabActiva] = useState<"REGISTRO" | "EMPRESA" | "REPORTES">("REGISTRO");
  // Mes que se está viendo en todo el módulo; vacío = rango de fechas personalizado.
  const [mesFiltro, setMesFiltro] = useState(() => hoy().slice(0, 7));
  const [fechaDesde, setFechaDesde] = useState(() => hoy().slice(0, 7) + "-01");
  const [fechaHasta, setFechaHasta] = useState(hoy);
  const mesInicialElegido = useRef(false);

  // --- FORMULARIOS ---
  const [editandoId, setEditandoId] = useState<number | null>(null);

  const [formReparacion, setFormReparacion] = useState(() => formVacio(hoy()));
  const [guardando, setGuardando] = useState(false);
  const solicitudCobro = useRef<string | null>(null);

  // Modales
  const [mostrarModalMes, setMostrarModalMes] = useState(false);
  const [formMes, setFormMes] = useState(() => ({ mesAnio: hoy().slice(0, 7), presupuesto: "" }));

  const [mostrarModalEquipo, setMostrarModalEquipo] = useState(false);
  const [nuevoEquipo, setNuevoEquipo] = useState("");
  const [equipoEditando, setEquipoEditando] = useState<number | null>(null);
  const [gastosEmpresa, setGastosEmpresa] = useState<Gasto[]>([]);
  const [gestionId, setGestionId] = useState<number | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("");
  const [productoFiltro, setProductoFiltro] = useState("");
  const [todosPendientes, setTodosPendientes] = useState(false);
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  const [comprobanteFiltro, setComprobanteFiltro] = useState("");
  const [proveedorFiltro, setProveedorFiltro] = useState("");
  const [importeMinimo, setImporteMinimo] = useState("");
  const [importeMaximo, setImporteMaximo] = useState("");
  const [cargandoEmpresa, setCargandoEmpresa] = useState(true);
  const [errorEmpresa, setErrorEmpresa] = useState("");
  const [errorOperativo, setErrorOperativo] = useState(false);

  // --- HELPERS ---
  const mostrarMensaje = useCallback((texto: string, tipo: string) => {
    setMensaje({ texto, tipo });
    setTimeout(() => setMensaje({ texto: "", tipo: "" }), 5000);
  }, []);

  const formatearMoneda = (valor: number) => {
    return "$ " + Number(valor).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const cargarDatos = useCallback(async () => {
    try {
      const dataM = await solicitarServicioTecnico("/api/servicio-tecnico/meses");
      if (dataM.success) {
        setMeses(dataM.data);
        if (!mesInicialElegido.current) {
          mesInicialElegido.current = true;
          const actual = hoy().slice(0, 7);
          const abierto = dataM.data.find((m: Mes) => m.estado === "ABIERTO")?.mesAnio;
          const inicial = dataM.data.some((m: Mes) => m.mesAnio === actual) ? actual : abierto || actual;
          setMesFiltro(inicial);
          setFormReparacion(form => ({ ...form, fecha: fechaEnMes(inicial), fechaCobro: fechaEnMes(inicial) }));
        }
      } else mostrarMensaje(dataM.error, "error");

      const dataE = await solicitarServicioTecnico("/api/servicio-tecnico/equipos");
      if (dataE.success) setEquipos(dataE.data); else mostrarMensaje(dataE.error, "error");

      const dataR = await solicitarServicioTecnico("/api/servicio-tecnico/reparaciones");
      setErrorOperativo(!dataR.success);
      if (dataR.success) setReparaciones(dataR.data); else mostrarMensaje(dataR.error, "error");
    } catch (error) {
      console.error("Error cargando datos:", error); mostrarMensaje("No se pudieron cargar los datos de servicio técnico", "error");
    }
  }, [mostrarMensaje]);

  useEffect(() => { void Promise.resolve().then(cargarDatos); }, [cargarDatos]);

  const cargarEmpresa = useCallback(async () => {
    const resultado = await solicitarServicioTecnico("/api/servicio-tecnico/gastos-empresa", { cache: "no-store" });
    if (resultado.success) setGastosEmpresa(resultado.data);
    setErrorEmpresa(resultado.success ? "" : (resultado.error || "No se pudieron cargar los gastos."));
    setCargandoEmpresa(false);
  }, []);
  useEffect(() => { void Promise.resolve().then(cargarEmpresa); }, [cargarEmpresa]);

  async function guardarGasto(metodo: 'POST' | 'PATCH' | 'DELETE', id: number | null, datos?: object) {
    const url = "/api/servicio-tecnico/gastos-empresa";
    const resultado = await solicitarServicioTecnico(metodo === 'DELETE' ? url + '?id=' + id : url, {
      method: metodo, headers: { "Content-Type": "application/json" },
      body: metodo === 'DELETE' ? undefined : JSON.stringify({ ...datos, id })
    });
    if (!resultado.success) { mostrarMensaje(resultado.error, "error"); return false; }
    mostrarMensaje(metodo === 'DELETE' ? "Gasto eliminado" : "Gasto guardado", "success");
    await cargarEmpresa();
    return true;
  }

  // --- MATEMÁTICA DEL MES ACTIVO (Pestaña Registro) ---
  const rangoValido = !!fechaDesde && !!fechaHasta && fechaDesde <= fechaHasta;
  const enPeriodo = (fecha: string) => mesFiltro ? fecha.slice(0,7) === mesFiltro : rangoValido && fecha.slice(0,10) >= fechaDesde && fecha.slice(0,10) <= fechaHasta;
  const reparacionesPeriodo = reparaciones.filter(r => mesFiltro ? r.mes.mesAnio === mesFiltro : enPeriodo(r.fecha));
  const coincide = (r: Reparacion) => (!busqueda || `${r.id} ${r.cliente} ${r.comprobante || ''} ${r.equipo.nombre}`.toLowerCase().includes(busqueda.toLowerCase())) && (!estadoFiltro || estadoCobro(r) === estadoFiltro) && (!productoFiltro || String(r.equipoId) === productoFiltro);
  const filtradas = (todosPendientes ? reparaciones.filter(r => pendiente(r) === null || (pendiente(r) || 0) > 0) : reparacionesPeriodo).filter(coincide);
  const gastosFiltrados = gastosEmpresa.filter(g => enPeriodo(g.fecha) && (!busqueda || `${g.concepto} ${g.proveedor || ''} ${g.comprobante || ''}`.toLowerCase().includes(busqueda.toLowerCase())) && (!categoriaFiltro || g.categoria === categoriaFiltro) && (!comprobanteFiltro || (comprobanteFiltro === 'sin' ? !g.comprobante : !!g.comprobante)) && (!proveedorFiltro || g.proveedor === proveedorFiltro) && (!importeMinimo || Number(g.valor) >= Number(importeMinimo)) && (!importeMaximo || Number(g.valor) <= Number(importeMaximo)));
  const opcionesMes = [...new Set([hoy().slice(0, 7), ...(mesFiltro ? [mesFiltro] : []), ...meses.map(m => m.mesAnio), ...gastosEmpresa.map(g => g.fecha.slice(0, 7))])].sort().reverse();
  const estadoMes = (mesAnio: string) => {
    const estado = meses.find(m => m.mesAnio === mesAnio)?.estado;
    return estado === "ABIERTO" ? "Abierto" : estado === "CERRADO" ? "Cerrado" : "Sin presupuesto";
  };
  const mesVisto = meses.find(m => m.mesAnio === mesFiltro) || null;
  const mesActivo = mesVisto?.estado === "ABIERTO" ? mesVisto : null;
  const mesesPeriodo = meses.filter(m => mesFiltro ? m.mesAnio === mesFiltro
    : rangoValido && m.mesAnio >= fechaDesde.slice(0, 7) && m.mesAnio <= fechaHasta.slice(0, 7));
  const presupuestoPeriodo = mesesPeriodo.reduce((acc, m) => acc + m.presupuesto, 0);
  const gastoBrutoMes = reparacionesPeriodo.reduce((acc, r) => acc + r.valorGastado, 0);
  const recuperadoMes = reparaciones.flatMap(r => r.cobros).filter(c => cobroVigente(c) && enPeriodo(c.fecha)).reduce((acc, c) => acc + Number(c.importe), 0);
  const saldoDisponible = presupuestoPeriodo - gastoBrutoMes + recuperadoMes;
  const rendimientoNeto = recuperadoMes - gastoBrutoMes;

  // --- OPERACIONES: CATÁLOGO DE EQUIPOS ---
  const crearEquipo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoEquipo.trim() || !(equipoEditando ? puedeEditar : puedeCrear)) return;
    const data = await solicitarServicioTecnico("/api/servicio-tecnico/equipos", {
      method: equipoEditando ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: equipoEditando, nombre: nuevoEquipo })
    });

    if (data.success) {
      mostrarMensaje(equipoEditando ? "Producto actualizado" : "Equipo agregado al catálogo", "success");
      setNuevoEquipo("");
      setEquipoEditando(null);
      setMostrarModalEquipo(false);
      cargarDatos();
      // Autoseleccionar el nuevo equipo creado
      setFormReparacion({ ...formReparacion, equipoId: data.data.id.toString() });
    } else {
      mostrarMensaje(data.error, "error");
    }
  };

  const eliminarEquipo = async (id: number) => {
    if (!puedeEliminar) return;
    if (!confirm("¿Eliminar este producto del catálogo? Sus registros históricos se conservarán.")) return;
    try {
      const data = await solicitarServicioTecnico(`/api/servicio-tecnico/equipos?id=${id}`, { method: "DELETE" });

      if (!data.success) return mostrarMensaje(data.error, "error");
      setFormReparacion(actual => actual.equipoId === String(id) ? { ...actual, equipoId: "" } : actual);
      mostrarMensaje("Producto eliminado del catálogo", "success");
      await cargarDatos();
    } catch { mostrarMensaje("No se pudo eliminar el producto", "error"); }
  };

  // --- OPERACIONES: MESES ---
  const cambiarMes = (mesAnio: string) => {
    const fecha = fechaEnMes(mesAnio);
    setMesFiltro(mesAnio);
    setTodosPendientes(false);
    setFormReparacion(actual => editandoId ? formVacio(fecha) : { ...actual, fecha, fechaCobro: fecha });
    setEditandoId(null);
  };

  const abrirModalMes = () => {
    if (mesFiltro && !mesVisto) setFormMes(actual => ({ ...actual, mesAnio: mesFiltro }));
    setMostrarModalMes(true);
  };

  const abrirMes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!puedeCrear) return;

    const data = await solicitarServicioTecnico("/api/servicio-tecnico/meses", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(formMes)
    });

    if (data.success) {
      mostrarMensaje("Presupuesto mensual asignado.", "success");
      setMostrarModalMes(false);
      cambiarMes(data.data.mesAnio);
      cargarDatos();
    } else mostrarMensaje(data.error, "error");
  };

  const cambiarEstadoMes = async (estado: "ABIERTO" | "CERRADO") => {
    if (!puedeEditar || !mesVisto) return;
    if (estado === "CERRADO" && !confirm(`¿Seguro que deseas cerrar ${nombreMes(mesVisto.mesAnio)}?`)) return;
    const data = await solicitarServicioTecnico("/api/servicio-tecnico/meses", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: mesVisto.id, estado })
    });
    if (!data.success) return mostrarMensaje(data.error, "error");
    mostrarMensaje(estado === "CERRADO" ? "Mes cerrado." : "Mes reabierto. Ya puedes completar sus registros.", "success");
    cambiarMes(mesVisto.mesAnio);
    await cargarDatos();
  };

  // --- OPERACIONES: REPARACIONES ---
  const guardarReparacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando || !(editandoId ? puedeEditar : puedeCrear)) return;
    if (!mesActivo) return mostrarMensaje("⚠️ ALERTA: Debes abrir un mes primero.", "error");

    if (formReparacion.pagado) solicitudCobro.current ??= crypto.randomUUID();
    const payload = { ...formReparacion, mesId: mesActivo.id, id: editandoId, solicitudId: solicitudCobro.current };
    setGuardando(true);
    const data = await solicitarServicioTecnico("/api/servicio-tecnico/reparaciones", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
    });
    setGuardando(false);

    if (data.success) {
      mostrarMensaje(editandoId ? "Corrección guardada" : formReparacion.pagado ? "Reparación registrada y cobrada" : "Reparación registrada", "success");
      solicitudCobro.current = null;
      setFormReparacion(formVacio(fechaEnMes(mesActivo.mesAnio)));
      setEditandoId(null);
      cargarDatos();
    } else mostrarMensaje(data.error, "error");
  };

  const cargarParaEditar = (rep: Reparacion) => {
    if (!puedeEditar) return;
    if (rep.mes.estado !== "ABIERTO") return mostrarMensaje("Reabre el mes de este registro antes de editarlo.", "error");
    setMesFiltro(rep.mes.mesAnio);
    setTabActiva("REGISTRO");
    setEditandoId(rep.id);
    setFormReparacion({
      ...formVacio(rep.fecha.split("T")[0]),
      cliente: rep.cliente,
      equipoId: rep.equipoId.toString(),
      descripcion: rep.descripcion || "",
      comprobante: rep.comprobante || "",
      valorGastado: rep.valorGastado.toString(),
      valorACobrar: rep.valorACobrar === null ? "" : String(rep.valorACobrar)
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const eliminarReparacion = async (id: number) => {
    if (!puedeEliminar) return;
    if (!confirm("¿Seguro que deseas eliminar este registro?")) return;
    const data = await solicitarServicioTecnico(`/api/servicio-tecnico/reparaciones?id=${id}`, { method: "DELETE" });

    if (!data.success) return mostrarMensaje(data.error, "error");
    mostrarMensaje("Registro eliminado", "success");
    cargarDatos();
  };

  return (
    <div className="p-4 md:p-8 space-y-8 bg-slate-50 min-h-screen text-[#001F3F] relative">
      {mensaje.texto && (
        <div className={`fixed top-4 right-4 z-50 p-4 rounded-xl shadow-sm text-sm font-bold border-l-4 whitespace-pre-line min-w-[320px] ${
          mensaje.tipo === 'success' ? 'bg-green-600 text-white border-green-800' : 'bg-red-800 text-white border-red-950'
        }`}>
          <div className="flex items-start gap-3"><span className="text-xl">{mensaje.tipo === 'success' ? "✅" : "⚠️"}</span><span>{mensaje.texto}</span></div>
        </div>
      )}
      {mostrarModalEquipo && (
        <div className="fixed inset-0 bg-[#001F3F]/60 z-50 flex items-center justify-center p-4">
          <form onSubmit={crearEquipo} className="bg-white border border-slate-200 p-6 rounded-3xl w-full max-w-sm shadow-sm">
            <h3 className="text-lg font-black uppercase tracking-widest mb-4 text-[#001F3F]">{equipoEditando ? "Editar producto" : "Nuevo producto"}</h3>
            <label className="text-xs font-bold text-slate-600 block mb-2">Nombre del Producto/Equipo</label>
            <input required type="text" maxLength={191} placeholder="Ej: Refrigerador Mabe..." value={nuevoEquipo} onChange={e => setNuevoEquipo(e.target.value)} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] font-bold mb-6"/>
            <div className="flex gap-3">
              <button type="submit" className="flex-1 py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-colors bg-[#001F3F] text-white hover:bg-[#003366]">Guardar</button>
              <button type="button" onClick={() => setMostrarModalEquipo(false)} className="flex-1 py-3  border bg-white hover:bg-slate-200 rounded-xl font-black text-xs uppercase tracking-widest text-[#001F3F] transition-colors">Cancelar</button>
            </div>
          </form>
        </div>
      )}
      {mostrarModalMes && (
        <div className="fixed inset-0 bg-[#001F3F]/60 z-50 flex items-center justify-center p-4">
          <form onSubmit={abrirMes} className="bg-white border border-slate-200 p-6 rounded-3xl w-full max-w-sm shadow-sm">
            <h3 className="text-lg font-black uppercase tracking-widest mb-4 text-[#001F3F]">Asignar Presupuesto Mensual</h3>
            <label className="text-xs font-bold text-slate-600 block mb-2">Mes y Año</label>
            <input required type="month" value={formMes.mesAnio} onChange={e => setFormMes({...formMes, mesAnio: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] font-mono text-sm "/>
            <label className="text-xs font-bold text-slate-600 block mb-2">Presupuesto ($) Máximo a gastar</label>
            <input required type="number" min="0" max="999999999" step="0.01" value={formMes.presupuesto} onChange={e => setFormMes({...formMes, presupuesto: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-emerald-600 font-mono text-xl font-black outline-none focus:border-[#FFB800] mb-6"/>
            <div className="flex gap-3">
              <button type="submit" className="flex-1 py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-colors bg-[#001F3F] text-white hover:bg-[#003366]">Confirmar</button>
              <button type="button" onClick={() => setMostrarModalMes(false)} className="flex-1 py-3 border bg-white hover:bg-slate-200 rounded-xl font-black text-xs uppercase tracking-widest text-[#001F3F] transition-colors">Cancelar</button>
            </div>
          </form>
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-2"><Settings className="text-[#FFB800]" size={32}/> Servicio Técnico</h1>
          <p className="text-slate-600 text-sm mt-2">Control de costos y analítica de reparaciones.</p>

          <div className="flex bg-slate-50 p-1 rounded-xl border border-slate-200 w-fit mt-6">
            <button onClick={() => setTabActiva("REGISTRO")} className={`px-5 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${tabActiva === "REGISTRO" ? "bg-[#001F3F] text-white shadow-md" : "text-slate-500 hover:text-[#001F3F]"}`}><LayoutDashboard size={16}/> Operativo</button>
            <button onClick={() => setTabActiva("EMPRESA")} aria-pressed={tabActiva === "EMPRESA"} className={`px-5 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${tabActiva === "EMPRESA" ? "bg-[#001F3F] text-white shadow-md" : "text-slate-500 hover:text-[#001F3F]"}`}><Building2 size={16}/> Empresa</button>
            <button onClick={() => setTabActiva("REPORTES")} className={`px-5 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${tabActiva === "REPORTES" ? "bg-[#001F3F] text-white shadow-md" : "text-slate-500 hover:text-[#001F3F]"}`}><BarChart3 size={16}/> Reportes</button>
          </div>
        </div>
      </div>
      <section aria-label="Mes en consulta" className="bg-white border border-slate-200 p-4 rounded-3xl flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-600"><CalendarDays size={18} className="text-[#FFB800]"/> Mes
          <select value={mesFiltro} onChange={e => cambiarMes(e.target.value)} className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold normal-case tracking-normal text-[#001F3F] outline-none focus:border-[#FFB800]">
            {opcionesMes.map(m => <option key={m} value={m}>{nombreMes(m)} · {estadoMes(m)}</option>)}
            <option value="">Rango de fechas personalizado</option>
          </select>
        </label>
        {!mesFiltro && <>
          <label className="text-xs font-bold text-slate-600">Desde <input type="date" value={fechaDesde} onChange={e => { setFechaDesde(e.target.value); setTodosPendientes(false); }} className="ml-1 bg-slate-50 border border-slate-200 p-3 rounded-xl text-xs font-mono text-[#001F3F] outline-none focus:border-[#FFB800]"/></label>
          <label className="text-xs font-bold text-slate-600">Hasta <input type="date" value={fechaHasta} onChange={e => { setFechaHasta(e.target.value); setTodosPendientes(false); }} className="ml-1 bg-slate-50 border border-slate-200 p-3 rounded-xl text-xs font-mono text-[#001F3F] outline-none focus:border-[#FFB800]"/></label>
        </>}
        {tabActiva === "REGISTRO" && <>
          {mesVisto && <span className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider ${mesActivo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{mesActivo ? "Abierto" : "Cerrado · solo consulta"}</span>}
          <div className="flex flex-wrap gap-3 md:ml-auto">
            {mesActivo && <button disabled={!puedeEditar} onClick={() => cambiarEstadoMes("CERRADO")} className="px-4 py-3 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white disabled:opacity-40">Cerrar este mes</button>}
            {mesVisto && !mesActivo && <button disabled={!puedeEditar} onClick={() => cambiarEstadoMes("ABIERTO")} className="px-4 py-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40">Reabrir este mes</button>}
            <button disabled={!puedeCrear} onClick={abrirModalMes} className="px-4 py-3 rounded-xl text-xs font-bold border border-slate-200 hover:bg-slate-50 disabled:opacity-40">{mesFiltro && !mesVisto ? "Asignar presupuesto a este mes" : "Asignar nuevo mes"}</button>
          </div>
        </>}
      </section>
      {tabActiva !== "REPORTES" && <section className="bg-white border border-slate-200 p-4 rounded-3xl space-y-3">
        <div className="flex flex-wrap gap-3">
          <input aria-label="Buscar registros" placeholder={tabActiva === "EMPRESA" ? "Concepto, proveedor o comprobante..." : "Cliente, reparación, producto o comprobante..."} value={busqueda} onChange={e => setBusqueda(e.target.value)} className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm flex-1" />
          {tabActiva === "REGISTRO" && <><select aria-label="Estado de cobro" value={estadoFiltro} onChange={e => setEstadoFiltro(e.target.value)} className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm"><option value="">Todos los estados</option>{['Pendiente','Abono parcial','Pagado','Por definir importe','Sin cobro autorizado'].map(x => <option key={x}>{x}</option>)}</select><select aria-label="Producto" value={productoFiltro} onChange={e => setProductoFiltro(e.target.value)} className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm"><option value="">Todos los productos</option>{equipos.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></>}
          <button onClick={() => { setBusqueda(""); setEstadoFiltro(""); setProductoFiltro(""); setCategoriaFiltro(""); setComprobanteFiltro(""); setProveedorFiltro(""); setImporteMinimo(""); setImporteMaximo(""); setTodosPendientes(false); }} className="px-4 py-2 rounded-xl border text-xs font-bold">Limpiar filtros</button>
        </div>
        {tabActiva === "REGISTRO" ? <><button aria-pressed={todosPendientes} onClick={() => { setTodosPendientes(!todosPendientes); setEstadoFiltro(""); }} className="px-4 py-2 border rounded-xl text-xs font-bold aria-pressed:bg-[#001F3F] aria-pressed:text-white">Pendientes de todos los meses</button><p className="text-xs text-slate-500">{filtradas.length} reparaciones. Las tarjetas muestran el fondo general del período, sin filtros de cliente o producto. Cobros recibidos: {formatearMoneda(recuperadoMes)}. Sin arrastre de saldos.</p></> : <details><summary className="cursor-pointer text-xs font-bold">Más filtros de Empresa</summary><div className="flex flex-wrap gap-3 mt-3"><select aria-label="Categoría" value={categoriaFiltro} onChange={e => setCategoriaFiltro(e.target.value)} className="border rounded-xl p-3"><option value="">Todas las categorías</option>{[...new Set(gastosEmpresa.map(g => g.categoria))].map(c => <option key={c}>{c}</option>)}</select><select aria-label="Comprobante" value={comprobanteFiltro} onChange={e => setComprobanteFiltro(e.target.value)} className="border rounded-xl p-3"><option value="">Todos los comprobantes</option><option value="sin">Sin comprobante</option><option value="con">Con comprobante</option></select><select aria-label="Proveedor" value={proveedorFiltro} onChange={e=>setProveedorFiltro(e.target.value)} className="border rounded-xl p-3"><option value="">Todos los proveedores</option>{[...new Set(gastosEmpresa.map(g=>g.proveedor).filter((p):p is string=>!!p))].map(p=><option key={p}>{p}</option>)}</select><input aria-label="Importe mínimo" placeholder="Importe mínimo" type="number" min="0" step="0.01" value={importeMinimo} onChange={e=>setImporteMinimo(e.target.value)} className="border rounded-xl p-3"/><input aria-label="Importe máximo" placeholder="Importe máximo" type="number" min="0" step="0.01" value={importeMaximo} onChange={e=>setImporteMaximo(e.target.value)} className="border rounded-xl p-3"/></div></details>}
      </section>}
      {!mesFiltro && !rangoValido && <p className="text-red-600">Selecciona un rango de fechas válido.</p>}
      {tabActiva === "REGISTRO" && errorOperativo && <p role="alert">No se pudieron cargar las reparaciones. <button onClick={cargarDatos} className="underline">Reintentar</button></p>}
      {tabActiva === "REGISTRO" && (
        <div className="space-y-8 animate-in fade-in duration-300">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm">
              <p className="text-[10px] uppercase font-black text-slate-600 tracking-widest flex items-center gap-2 mb-2"><Target size={14}/> Presupuesto de los meses del período</p>
              <p className="text-3xl font-mono font-black text-[#001F3F]">{formatearMoneda(presupuestoPeriodo)}</p>
            </div>
            <div className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm">
              <p className="text-[10px] uppercase font-black text-slate-600 tracking-widest flex items-center gap-2 mb-2"><DollarSign size={14}/> Gasto Bruto</p>
              <p className="text-3xl font-mono font-black text-red-600">{formatearMoneda(gastoBrutoMes)}</p>
            </div>
            <div className={`border p-6 rounded-3xl shadow-sm transition-colors ${saldoDisponible <= 0 ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
              <p className="text-[10px] uppercase font-black text-slate-600 tracking-widest flex items-center gap-2 mb-2"><CheckCircle size={14}/> Saldo Disponible</p>
              <p className={`text-3xl font-mono font-black ${saldoDisponible <= 0 ? 'text-red-500 animate-pulse' : 'text-emerald-600'}`}>{formatearMoneda(saldoDisponible)}</p>
            </div>
            <div className={`border p-6 rounded-3xl shadow-sm ${rendimientoNeto > 0 ? 'bg-emerald-50 border-emerald-200' : rendimientoNeto < 0 ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
              <p className="text-[10px] uppercase font-black text-slate-600 tracking-widest flex items-center gap-2 mb-2"><Activity size={14}/> Balance de flujo</p>
              <p className={`text-3xl font-mono font-black ${rendimientoNeto > 0 ? 'text-emerald-600' : rendimientoNeto < 0 ? 'text-red-600' : 'text-[#001F3F]'}`}>
                 {rendimientoNeto > 0 ? '+' : ''}{formatearMoneda(rendimientoNeto)}
              </p>
            </div>
          </div>
          {!mesActivo ? (
            <p className="bg-white border border-slate-200 rounded-3xl p-6 text-sm text-slate-600 flex items-center gap-3"><Lock size={18} className="shrink-0 text-slate-400"/> {
              !mesFiltro ? "Estás viendo un rango de fechas. Selecciona un mes abierto para registrar reparaciones."
              : mesVisto ? `${nombreMes(mesFiltro)} está cerrado: puedes consultar su información. Para registrar o corregir reparaciones, usa «Reabrir este mes».`
              : `${nombreMes(mesFiltro)} no tiene presupuesto asignado. Asígnalo para empezar a registrar reparaciones.`
            }</p>
          ) : <div className={`border rounded-3xl p-6 md:p-8 shadow-sm relative transition-all ${editandoId ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200'}`}>
            <h2 className="text-xl font-black text-[#001F3F] flex items-center gap-2 mb-6"><FileText className={editandoId ? "text-blue-500" : "text-[#FFB800]"}/> {editandoId ? "Modo Edición" : "Nueva Reparación"}</h2>
            <form onSubmit={guardarReparacion} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-end">
              <div>
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest block mb-2">Fecha</label>
                <input required type="date" value={formReparacion.fecha} onChange={e => setFormReparacion({...formReparacion, fecha: e.target.value, fechaCobro: formReparacion.fechaCobro === formReparacion.fecha ? e.target.value : formReparacion.fechaCobro})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] font-mono text-sm "/>
              </div>
              <div>
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest block mb-2">Cliente / Sucursal</label>
                <input required type="text" value={formReparacion.cliente} onChange={e => setFormReparacion({...formReparacion, cliente: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] font-bold text-sm"/>
              </div>
              <div>
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest flex justify-between items-center mb-2">
                  <span>Equipo / Producto</span>
                  <button type="button" disabled={!puedeCrear} onClick={() => { setEquipoEditando(null); setNuevoEquipo(""); setMostrarModalEquipo(true); }} className="text-slate-600 flex items-center gap-1 bg-[#FFB800] text-[#001F3F] px-2 py-0.5 rounded"><Plus size={12}/> Nuevo</button>
                </label>
                <select required value={formReparacion.equipoId} onChange={e => setFormReparacion({...formReparacion, equipoId: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] font-bold text-sm">
                  <option value="">Selecciona del catálogo...</option>
                  {equipos.filter(eq => eq.habilitado || String(eq.id) === formReparacion.equipoId).map(eq => <option key={eq.id} value={eq.id}>{eq.nombre}{!eq.habilitado ? " (eliminado)" : ""}</option>)}
                </select>
                <div className="flex gap-3 mt-2">
                  <button type="button" disabled={!formReparacion.equipoId || !puedeEditar} onClick={() => { const eq = equipos.find(e => String(e.id) === formReparacion.equipoId); if (eq) { setEquipoEditando(eq.id); setNuevoEquipo(eq.nombre); setMostrarModalEquipo(true); } }} className="text-xs text-blue-600 disabled:opacity-40">Editar producto</button>
                  <button type="button" disabled={!formReparacion.equipoId || !puedeEliminar} onClick={() => eliminarEquipo(Number(formReparacion.equipoId))} className="text-xs text-red-600 disabled:opacity-40">Eliminar producto</button>
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest block mb-2">N° Comprobante (Opcional)</label>
                <input type="text" value={formReparacion.comprobante} onChange={e => setFormReparacion({...formReparacion, comprobante: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] font-mono text-sm"/>
              </div>
              <div className="lg:col-span-2">
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest block mb-2">Descripción del Daño</label>
                <input type="text" value={formReparacion.descripcion} onChange={e => setFormReparacion({...formReparacion, descripcion: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-[#001F3F] outline-none focus:border-[#FFB800] text-sm"/>
              </div>
              <div>
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest block mb-2">Valor Gastado ($)</label>
                <input required type="number" min="0" max="999999999" step="0.01" value={formReparacion.valorGastado} onChange={e => setFormReparacion({...formReparacion, valorGastado: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-red-600 font-mono text-lg font-black text-right outline-none focus:border-red-500"/>
              </div>
              <div>
                <label className="text-xs font-black text-slate-600 uppercase tracking-widest block mb-2">{formReparacion.pagado ? "Total cobrado ($)" : "Total a cobrar ($) / opcional"}</label>
                <input required={formReparacion.pagado} type="number" min={formReparacion.pagado ? "0.01" : "0"} max="999999999" step="0.01" value={formReparacion.valorACobrar} onChange={e => setFormReparacion({...formReparacion, valorACobrar: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-emerald-600 font-mono text-lg font-black text-right outline-none focus:border-emerald-500"/>
              </div>

              {!editandoId && <div className={`md:col-span-2 lg:col-span-4 border rounded-2xl p-4 grid gap-4 md:grid-cols-3 md:items-end ${formReparacion.pagado ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                <label className="flex items-start gap-3 cursor-pointer md:self-center">
                  <input type="checkbox" checked={formReparacion.pagado} onChange={e => setFormReparacion({...formReparacion, pagado: e.target.checked})} className="mt-0.5 h-5 w-5 accent-emerald-600"/>
                  <span><span className="block text-sm font-black">Ya está pagado / cobrado</span><span className="block text-xs text-slate-600">{formReparacion.pagado ? "El cobro total se registrará junto con la reparación." : "Si no lo marcas, registra el cobro después en «Cobros / detalle»."}</span></span>
                </label>
                {formReparacion.pagado && <>
                  <label className="text-xs font-bold text-slate-600">Fecha en que se cobró<input required type="date" max={hoy()} value={formReparacion.fechaCobro} onChange={e => setFormReparacion({...formReparacion, fechaCobro: e.target.value})} className="mt-2 w-full bg-white border border-slate-200 p-3 rounded-xl text-sm font-mono text-[#001F3F] outline-none focus:border-emerald-500"/></label>
                  <label className="text-xs font-bold text-slate-600">Referencia del cobro (opcional)<input type="text" maxLength={191} value={formReparacion.comprobanteCobro} onChange={e => setFormReparacion({...formReparacion, comprobanteCobro: e.target.value})} className="mt-2 w-full bg-white border border-slate-200 p-3 rounded-xl text-sm font-mono text-[#001F3F] outline-none focus:border-emerald-500"/></label>
                </>}
              </div>}
              <div className="md:col-span-2 lg:col-span-4 flex gap-4 mt-2">
                <button type="submit" disabled={guardando || !(editandoId ? puedeEditar : puedeCrear)} className={`flex-1 py-4 text-white rounded-xl font-black text-sm uppercase tracking-widest transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed ${editandoId ? 'bg-blue-600 hover:bg-blue-500' : 'bg-[#001F3F] hover:bg-[#003366]'}`}>
                  {guardando ? "Guardando..." : editandoId ? "Guardar Corrección" : formReparacion.pagado ? "Registrar Reparación y Cobro" : "Registrar Reparación"}
                </button>
                {editandoId && <button type="button" onClick={() => { setEditandoId(null); setFormReparacion(formVacio(fechaEnMes(mesFiltro))); }} className="px-8 py-4 bg-slate-100 hover:bg-slate-200 text-[#001F3F] rounded-xl font-black text-sm uppercase tracking-widest">Cancelar</button>}
              </div>
            </form>
          </div>}

        </div>
      )}

      {tabActiva === "EMPRESA" && errorEmpresa && <p role="alert">{errorEmpresa} <button className="underline" onClick={cargarEmpresa}>Reintentar</button></p>}
      {tabActiva === "EMPRESA" && cargandoEmpresa && <p>Cargando gastos...</p>}
      {tabActiva === "EMPRESA" && !cargandoEmpresa && !errorEmpresa &&
        <RegistroEmpresa gastos={gastosFiltrados} guardar={guardarGasto} {...{ puedeCrear, puedeEditar, puedeEliminar }} />}
      {tabActiva === "REPORTES" && <PanelServicioTecnico cargandoEmpresa={cargandoEmpresa} reparaciones={reparaciones} meses={meses} gastos={gastosEmpresa} desde={fechaDesde} hasta={fechaHasta} mesFiltro={mesFiltro} errorEmpresa={errorEmpresa} errorOperativo={errorOperativo} gestionar={setGestionId} />}
      {gestionId !== null && reparaciones.find(r => r.id === gestionId) && <GestionCobro reparacion={reparaciones.find(r => r.id === gestionId)!} puedeCrear={puedeCrear} puedeEditar={puedeEditar} cerrar={() => setGestionId(null)} actualizar={cargarDatos} />}
      {tabActiva === "REGISTRO" && (
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm flex flex-col">
            <div className="p-4 bg-slate-50 border-b border-slate-200"><h3 className="text-sm font-black uppercase tracking-widest text-slate-600">{todosPendientes ? "Pendientes de todos los meses" : mesFiltro ? `Registros de ${nombreMes(mesFiltro)}` : "Registros del rango de fechas"}</h3></div>
            <div className="overflow-x-auto overflow-y-auto max-h-[400px] custom-scrollbar">
              <table className="w-full text-left whitespace-nowrap text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[11px] sticky top-0 border-b border-slate-200 z-10 tracking-widest">
                  <tr><th className="p-4">Fecha</th><th className="p-4">Cliente / Producto</th><th className="p-4">Detalle / Fac</th><th className="p-4 text-right text-red-600">Gastado</th><th className="p-4 text-right text-emerald-600">Cobrado</th><th className="p-4 text-right">Estado / Pendiente</th><th className="p-4 text-center">Acciones</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {(() => {

                    if (filtradas.length === 0) return <tr><td colSpan={7} className="p-12 text-center text-slate-400 font-bold">No hay registros para esta selección.</td></tr>;
                    return filtradas.map((r: Reparacion) => {

                      return (
                        <tr key={r.id} className={`transition-colors hover:bg-slate-50 ${editandoId === r.id ? 'bg-blue-50' : ''}`}>
                          <td className="p-4 font-mono text-slate-600">{r.fecha.split("T")[0]}</td>
                          <td className="p-4"><p className="font-bold text-[#001F3F]">{r.cliente}</p><p className="text-[11px] uppercase text-slate-600 mt-0.5">{r.equipo?.nombre}</p></td>
                          <td className="p-4 max-w-[200px] truncate text-slate-600"><p className="truncate" title={r.descripcion || undefined}>{r.descripcion || "—"}</p>{r.comprobante && <p className="text-[10px] font-mono text-[#001F3F] mt-0.5">FAC: {r.comprobante}</p>}</td>
                          <td className="p-4 text-right font-mono font-bold text-red-600">{formatearMoneda(r.valorGastado)}</td>
                          <td className="p-4 text-right font-mono font-bold text-emerald-600">{formatearMoneda(recibido(r))}</td>
                          <td className="p-4 text-right"><span className={`px-3 py-1 rounded-lg font-mono font-black tracking-wider ${estadoCobro(r) === 'Pagado' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-100 text-slate-600'}`}>{estadoCobro(r)} / {pendiente(r) === null ? 'Por definir' : formatearMoneda(pendiente(r)!)}</span></td>
                          <td className="p-4 text-center flex justify-center gap-2"><button onClick={() => setGestionId(r.id)} className="p-2 bg-white border border-slate-200 hover:bg-emerald-50 rounded-xl text-emerald-700">Cobros / detalle</button>
                            <button aria-label="Editar reparación" disabled={!puedeEditar} onClick={() => cargarParaEditar(r)} className="p-2 bg-white border border-slate-200 hover:bg-blue-50 rounded-xl text-blue-600 transition-colors"><Edit2 size={14}/></button>
                            <button aria-label="Eliminar reparación" disabled={!puedeEliminar} onClick={() => eliminarReparacion(r.id)} className="p-2 bg-white border border-slate-200 hover:bg-red-50 rounded-xl text-red-600 transition-colors"><Trash2 size={14}/></button>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
      )}
    </div>
  );
}
