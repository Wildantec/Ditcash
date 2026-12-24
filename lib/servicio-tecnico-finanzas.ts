export type Cobro = { id: number; reparacionId: number; mesId: number; fecha: string; importe: number | string; comprobante: string | null; anuladoEn?: string | null; motivoAnulacion?: string | null };
export type ReparacionFinanciera = { id: number; fecha: string; valorGastado: number; valorRecuperado: number; valorACobrar: number | string | null; motivoSinCobro: string | null; fechaSinCobro: string | null; cobros: Cobro[]; ajustes?: { creadoEn: string; anterior: CondicionesCobro; nuevo: CondicionesCobro }[] };
export type CondicionesCobro = { valorACobrar: number | string | null; motivoSinCobro: string | null; fechaSinCobro: string | null };
export function condicionesAlCorte(r: ReparacionFinanciera, hasta?: string): CondicionesCobro {
  if (!hasta || !r.ajustes?.length) return r;
  const limite = Date.parse(hasta + 'T23:59:59.999-05:00');
  const ordenados = [...r.ajustes].sort((a, b) => Date.parse(a.creadoEn) - Date.parse(b.creadoEn));
  const vigentes = ordenados.filter(a => Date.parse(a.creadoEn) <= limite);
  return vigentes.length ? vigentes[vigentes.length - 1].nuevo : ordenados[0].anterior;
}
export function cobroVigente(c: Cobro, hasta?: string) {
  return !c.anuladoEn || (!!hasta && Date.parse(c.anuladoEn) > Date.parse(hasta + 'T23:59:59.999-05:00'));
}
export const centavos = (n: number | string) => Math.round(Number(n) * 100);
export function recibido(r: ReparacionFinanciera, hasta?: string) {
  // El histórico sin fecha solo se incluye en la situación actual, nunca en un cierre fechado.
  return ((hasta ? 0 : centavos(r.valorRecuperado)) + r.cobros.filter(c => cobroVigente(c,hasta) && (!hasta || c.fecha.slice(0, 10) <= hasta)).reduce((a, c) => a + centavos(c.importe), 0)) / 100;
}
export function pendiente(r: ReparacionFinanciera, hasta?: string): number | null {
  if (hasta && r.fecha.slice(0, 10) > hasta) return 0;
  const condiciones = condicionesAlCorte(r, hasta);
  if (condiciones.motivoSinCobro && (!hasta || (condiciones.fechaSinCobro && condiciones.fechaSinCobro.slice(0, 10) <= hasta))) return 0;
  if (condiciones.valorACobrar === null || (hasta && r.valorRecuperado > 0)) return null;
  return Math.max(0, centavos(condiciones.valorACobrar) - centavos(recibido(r, hasta))) / 100;
}
export function estadoCobro(r: ReparacionFinanciera) {
  if (r.motivoSinCobro) return 'Sin cobro autorizado';
  if (r.valorACobrar === null) return 'Por definir importe';
  if (pendiente(r) === 0) return 'Pagado';
  return recibido(r) > 0 ? 'Abono parcial' : 'Pendiente';
}
export function resumenPeriodo(reparaciones: ReparacionFinanciera[], presupuesto: number, desde: string, hasta: string) {
  const delPeriodo = reparaciones.filter(r => r.fecha.slice(0, 10) >= desde && r.fecha.slice(0, 10) <= hasta);
  const gasto = delPeriodo.reduce((a, r) => a + centavos(r.valorGastado), 0) / 100;
  const cobrado = reparaciones.flatMap(r => r.cobros).filter(c => cobroVigente(c,hasta) && c.fecha.slice(0, 10) >= desde && c.fecha.slice(0, 10) <= hasta).reduce((a, c) => a + centavos(c.importe), 0) / 100;
  return { gasto, cobrado, disponible: (centavos(presupuesto) - centavos(gasto) + centavos(cobrado)) / 100, flujo: (centavos(cobrado) - centavos(gasto)) / 100, cantidad: delPeriodo.length };
}

export function resultadoDirectoEsperado(r: ReparacionFinanciera): number | null {
  if (r.motivoSinCobro) return (centavos(recibido(r))-centavos(r.valorGastado))/100;
  return r.valorACobrar === null ? null : (centavos(r.valorACobrar)-centavos(r.valorGastado))/100;
}
export function costoAsumido(r: ReparacionFinanciera): number {
  return r.motivoSinCobro ? Math.max(0,centavos(r.valorGastado)-centavos(recibido(r)))/100 : 0;
}
