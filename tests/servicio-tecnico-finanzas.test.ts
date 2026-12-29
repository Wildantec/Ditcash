import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recibido, pendiente, estadoCobro, resumenPeriodo, resultadoDirectoEsperado, costoAsumido, type ReparacionFinanciera } from '../lib/servicio-tecnico-finanzas';
const base: ReparacionFinanciera = { id: 1, fecha: '2026-12-15', valorGastado: 80, valorRecuperado: 0, valorACobrar: 100, motivoSinCobro: null, fechaSinCobro: null, cobros: [] };
test('December cost and January receipt stay in independent monthly funds', () => {
  const r = { ...base, cobros: [{ id: 1, reparacionId: 1, mesId: 2, fecha: '2027-01-10', importe: 100, comprobante: null }] };
  assert.deepEqual(resumenPeriodo([r], 400, '2026-12-01', '2026-12-31'), { gasto: 80, cobrado: 0, disponible: 320, flujo: -80, cantidad: 1 });
  assert.deepEqual(resumenPeriodo([r], 400, '2027-01-01', '2027-01-31'), { gasto: 0, cobrado: 100, disponible: 500, flujo: 100, cantidad: 0 });
  assert.equal(pendiente(r, '2026-12-31'), 100);
  assert.equal(pendiente(r), 0);
  assert.equal(recibido(r) - r.valorGastado, 20);
});
test('same-month recovery restores the original budget', () => {
  const r = { ...base, valorGastado: 350, valorACobrar: 350, cobros: [{ id: 1, reparacionId: 1, mesId: 1, fecha: '2026-12-18', importe: 350, comprobante: null }] };
  assert.equal(resumenPeriodo([r], 400, '2026-12-01', '2026-12-31').disponible, 400);
});
test('partial receipts are counted only in their reception month', () => {
  const r = { ...base, cobros: [{ id: 1, reparacionId: 1, mesId: 2, fecha: '2027-01-10', importe: 40, comprobante: null }, { id: 2, reparacionId: 1, mesId: 3, fecha: '2027-02-10', importe: 60, comprobante: null }] };
  assert.equal(pendiente(r, '2027-01-31'), 60);
  assert.equal(resumenPeriodo([r], 400, '2027-02-01', '2027-02-28').cobrado, 60);
  assert.equal(estadoCobro({ ...r, cobros: r.cobros.slice(0, 1) }), 'Abono parcial');
});
test('legacy receipts remain known without inventing their month or debt', () => {
  const r = { ...base, valorRecuperado: 20, valorACobrar: null };
  assert.equal(recibido(r), 20);
  assert.equal(pendiente(r), null);
  assert.equal(estadoCobro(r), 'Por definir importe');
  assert.equal(resumenPeriodo([r], 400, '2026-12-01', '2026-12-31').cobrado, 0);
});
test('authorized company absorption clears debt without creating cash', () => {
  const r = { ...base, motivoSinCobro: 'Autorizado por gerencia', fechaSinCobro: '2027-01-15' };
  assert.equal(pendiente(r), 0);
  assert.equal(pendiente(r, '2026-12-31'), 100);
  assert.equal(estadoCobro(r), 'Sin cobro autorizado');
  assert.equal(recibido(r), 0);
  assert.equal(resumenPeriodo([r], 400, '2027-01-01', '2027-01-31').disponible, 400);
  assert.equal(pendiente({ ...r, valorACobrar: null }), 0);
});
test('cent precision and unknown totals do not produce false paid states', () => {
  const r = { ...base, valorACobrar: 0.3, cobros: [{ id: 1, reparacionId: 1, mesId: 1, fecha: '2026-12-18', importe: 0.1, comprobante: null }, { id: 2, reparacionId: 1, mesId: 1, fecha: '2026-12-18', importe: 0.2, comprobante: null }] };
  assert.equal(pendiente(r), 0);
  assert.equal(estadoCobro(r), 'Pagado');
  assert.equal(estadoCobro({ ...base, valorACobrar: null }), 'Por definir importe');
});

test('historic portfolio uses conditions known at the selected closing date', () => {
  const r = {    
...base, valorACobrar: 150, ajustes: [
      { creadoEn: '2026-12-15T12:00:00Z', anterior: { valorACobrar: null, motivoSinCobro: null, fechaSinCobro: null }, nuevo: { valorACobrar: 100, motivoSinCobro: null, fechaSinCobro: null } },
      { creadoEn: '2027-01-15T12:00:00Z', anterior: { valorACobrar: 100, motivoSinCobro: null, fechaSinCobro: null }, nuevo: { valorACobrar: 150, motivoSinCobro: null, fechaSinCobro: null } }
    ]  
};
  assert.equal(pendiente(r, '2026-12-31'), 100);
  assert.equal(pendiente(r), 150);
});
test('unconfirmed legacy receipts do not invent a numeric historical balance', () => {
  assert.equal(pendiente({ ...base, valorRecuperado: 20 }, '2026-12-31'), null);
  assert.equal(pendiente({ ...base, valorRecuperado: 20 }), 80);
});

test('annulled receipts preserve audit history and restore the outstanding debt',()=>{
 const r={...base,cobros:[{id:1,reparacionId:1,mesId:1,fecha:'2026-12-15',importe:100,comprobante:null,anuladoEn:'2026-12-18T15:00:00Z',motivoAnulacion:'Registro duplicado'}]};
 assert.equal(recibido(r),0);
 assert.equal(pendiente(r),100);
 assert.equal(pendiente(r,'2026-12-16'),0);
 assert.equal(resumenPeriodo([r],400,'2026-12-01','2026-12-31').cobrado,0);
 assert.equal(resumenPeriodo([r],400,'2026-12-01','2026-12-16').cobrado,100);
});

test('authorized uncollected margin is not reported as expected profit or as company cost',()=>{
 const r={...base,motivoSinCobro:'Autorizado',fechaSinCobro:'2026-12-18',cobros:[{id:1,reparacionId:1,mesId:1,fecha:'2026-12-17',importe:40,comprobante:null}]};
 assert.equal(resultadoDirectoEsperado(r),-40);
 assert.equal(costoAsumido(r),40);
});

test('converting a historic receipt keeps total and status and moves it to the chosen month', () => {
  const historico: ReparacionFinanciera = { ...base, valorGastado: 80, valorRecuperado: 80, valorACobrar: 80, cobros: [] };
  const confirmado: ReparacionFinanciera = { ...base, valorGastado: 80, valorRecuperado: 0, valorACobrar: 80, cobros: [{ id: 1, reparacionId: 1, mesId: 2, fecha: '2027-01-10', importe: 80, comprobante: null }] };
  assert.equal(recibido(historico), 80);
  assert.equal(recibido(confirmado), recibido(historico));
  assert.equal(estadoCobro(confirmado), 'Pagado');
  assert.equal(estadoCobro(historico), estadoCobro(confirmado));
  assert.equal(resumenPeriodo([historico], 400, '2027-01-01', '2027-01-31').disponible, 400);
  assert.equal(resumenPeriodo([confirmado], 400, '2027-01-01', '2027-01-31').disponible, 480);
  assert.equal(resumenPeriodo([historico], 400, '2027-01-01', '2027-01-31').cobrado, 0);
  assert.equal(resumenPeriodo([confirmado], 400, '2027-01-01', '2027-01-31').cobrado, 80);
  assert.deepEqual(resumenPeriodo([confirmado], 400, '2026-12-01', '2026-12-31'), resumenPeriodo([historico], 400, '2026-12-01', '2026-12-31'));
});
