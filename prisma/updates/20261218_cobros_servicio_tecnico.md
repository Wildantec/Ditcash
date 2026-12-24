# Cobros y reportes de Servicio Tecnico

## Activacion

Aplicar una sola vez [20261218_cobros_servicio_tecnico.sql](./20261218_cobros_servicio_tecnico.sql) en la misma base MySQL usada por la aplicacion, antes de desplegar el nuevo codigo. Hacer primero un respaldo y revisar el entorno de destino.

Con DATABASE_URL configurada para el entorno correcto:

```sh
npx prisma db execute --file prisma/updates/20261218_cobros_servicio_tecnico.sql --schema prisma/schema.prisma
npx prisma generate
npm run build
```

El script agrega campos y tablas. No borra reparaciones, no cambia presupuestos, no convierte valores recuperados antiguos en cobros fechados y no supone cuanto debe cada cliente. Los pasos DDL de MySQL no son una transaccion; no repetir el script completo si ya se aplico parcialmente.

## Registros existentes

- El valor recuperado anterior se conserva como historico sin fecha confirmada. Cuenta en lo recibido acumulado de la reparacion, pero no se asigna a un mes ni se suma de nuevo al disponible.
- Completar el importe total al cliente desde **Cobros / detalle > Condiciones del cobro**. No usar el boton Registrar cobro para volver a ingresar importes historicos ya incluidos.
- Un total desconocido aparece como **Por definir importe**, no como pagado. Se excluye del total monetario de cartera y se identifica por separado.
- El corte historico no puede conciliar recuperaciones antiguas sin fecha; muestra esos casos sin saldo cuantificado.

## Reglas

- Disponible mensual = presupuesto asignado - gasto del mes + cobros recibidos en ese mes. Sin arrastre entre meses.
- La reparacion conserva su mes de origen. Un cobro posterior se vincula a ella y al mes de recepcion; este ultimo debe estar abierto.
- Las condiciones de cobro pueden completarse aunque el mes de reparacion este cerrado. No cambia su gasto ni los cobros anteriores.
- Las autorizaciones sin cobro requieren motivo. Se conservan abonos y se excluye el saldo autorizado de cartera; no se genera una entrada de dinero.
- Los cobros se registran con clave de idempotencia y transaccion serializable. No pueden superar el total pendiente; para cobrar un importe mayor, actualizar primero el total al cliente.
- La anulacion exige motivo y que el mes del cobro este abierto. No elimina su historial. Las condiciones guardan versiones para consultas al cierre.
- Los gastos de Empresa permanecen separados del fondo operativo. El consolidado los muestra sin descontarlos del disponible de reparaciones.
- Las tarjetas generales no se recalculan como si el presupuesto perteneciera al cliente/producto seleccionado. Los filtros de detalle se aplican a tablas y hojas detalladas del Excel.
- Resultado recuperado = cobros acumulados - costo del taller. Resultado esperado = total al cliente - costo, salvo saldo asumido autorizado, donde no se presume recuperar lo exonerado. No es utilidad neta contable de la empresa.

## Verificacion

```sh
node --import tsx --test tests/servicio-tecnico-finanzas.test.ts
npx tsc --noEmit
npm run build
```

Los cierres historicos de condiciones se reconstruyen desde los cambios registrados por esta version; no se inventa historia anterior. No se incluyen gastos de Empresa en esas condiciones.
