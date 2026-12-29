import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { createConnection, type Connection } from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';
import {
  convertirValor,
  normalizar,
  ordenarModelos,
  sanitizarMensaje,
  type Campo,
  type Modelo,
} from './lib/conversion';

const TABLAS_IGNORADAS = new Set(['_prisma_migrations']);
const TAMANO_LOTE = 500;
const TIMEOUT_TRANSACCION_MS = 600_000;
const ESPERA_MAXIMA_MS = 10_000;

const AVISOS_TEXTO: ReadonlyArray<{ modelo: string; campo: string }> = [
  { modelo: 'Role', campo: 'nombre' },
  { modelo: 'User', campo: 'rol' },
  { modelo: 'Vehiculo', campo: 'placa' },
  { modelo: 'Gasolinera', campo: 'nombre' },
];

type Fila = Record<string, unknown>;

interface FilaConvertida {
  id: number;
  valores: Fila; // valores convertidos (null donde el origen tiene NULL)
  datos: Fila; // datos para createMany (Json nulos como Prisma.DbNull)
}

interface ColumnaPlan {
  campo: Campo;
  columnaOrigen: string;
}

interface TablaPlan {
  modelo: Modelo;
  tabla: string;
  tablaOrigen: string;
  columnas: ColumnaPlan[];
  pk: Campo;
  pkOrigen: string;
  filas: FilaConvertida[];
}

interface DelegadoPrisma {
  count(): Promise<number>;
  createMany(args: { data: Fila[] }): Promise<unknown>;
  findMany(args: { orderBy: Record<string, 'asc'> }): Promise<Fila[]>;
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : 'error desconocido';
}

function identificador(nombre: string): string {
  return `\`${nombre.replace(/`/g, '``')}\``;
}

function textoDe(fila: Fila, clave: string): string {
  const valor = fila[clave];
  if (typeof valor !== 'string') throw new Error(`respuesta inesperada del origen (${clave})`);
  return valor;
}

function nombreColumna(campo: Campo): string {
  return campo.dbName ?? campo.name;
}

function nombreTabla(modelo: Modelo): string {
  return modelo.dbName ?? modelo.name;
}

function delegado(tx: Prisma.TransactionClient, modelo: Modelo): DelegadoPrisma {
  const nombre = modelo.name.charAt(0).toLowerCase() + modelo.name.slice(1);
  const registro = tx as unknown as Record<string, DelegadoPrisma | undefined>;
  const d = registro[nombre];
  if (!d) throw new Error(`el cliente de Prisma no tiene el modelo ${modelo.name}`);
  return d;
}

function tieneAutoincrement(campo: Campo): boolean {
  const def = campo.default;
  return typeof def === 'object' && def !== null && 'name' in def && def.name === 'autoincrement';
}

function esJson(campo: Campo): boolean {
  return campo.type === 'Json' || campo.type === 'JSON';
}

function leerUrl(nombre: string, protocolos: readonly string[]): string | null {
  const valor = process.env[nombre] ?? '';
  if (!protocolos.some((p) => valor.startsWith(p))) {
    console.error(`${nombre} no está definida o no empieza por ${protocolos.join(' ni ')}`);
    return null;
  }
  return valor;
}

interface ColumnasOrigen {
  nombre: string;
  columnas: Map<string, string>; // minúsculas -> nombre real
}

async function leerEsquemaOrigen(origen: Connection): Promise<Map<string, ColumnasOrigen>> {
  const [filas] = await origen.query<RowDataPacket[]>(
    'SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna FROM information_schema.columns ' +
      'WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION'
  );
  const porTabla = new Map<string, ColumnasOrigen>();
  for (const fila of filas) {
    const tabla = textoDe(fila, 'tabla');
    const columna = textoDe(fila, 'columna');
    const clave = tabla.toLowerCase();
    if (TABLAS_IGNORADAS.has(clave)) continue;
    let entrada = porTabla.get(clave);
    if (!entrada) {
      entrada = { nombre: tabla, columnas: new Map() };
      porTabla.set(clave, entrada);
    }
    entrada.columnas.set(columna.toLowerCase(), columna);
  }
  return porTabla;
}

function compararEsquemas(modelos: readonly Modelo[], origenPorTabla: Map<string, ColumnasOrigen>): string[] {
  const diferencias: string[] = [];
  const tablasModelo = new Set<string>();

  for (const modelo of modelos) {
    const tabla = nombreTabla(modelo);
    const clave = tabla.toLowerCase();
    tablasModelo.add(clave);
    const origenTabla = origenPorTabla.get(clave);
    if (!origenTabla) {
      diferencias.push(`tabla ${tabla}: no existe en el origen`);
      continue;
    }
    const campos = modelo.fields.filter((c) => c.kind !== 'object');
    const esperadas = new Set(campos.map((c) => nombreColumna(c).toLowerCase()));
    for (const campo of campos) {
      if (!origenTabla.columnas.has(nombreColumna(campo).toLowerCase())) {
        diferencias.push(`${tabla}.${nombreColumna(campo)}: falta en el origen`);
      }
    }
    for (const [minuscula, real] of origenTabla.columnas) {
      if (!esperadas.has(minuscula)) diferencias.push(`${origenTabla.nombre}.${real}: no existe en el modelo`);
    }
  }

  for (const [clave, origenTabla] of origenPorTabla) {
    if (!tablasModelo.has(clave)) diferencias.push(`tabla ${origenTabla.nombre}: no existe en el modelo`);
  }
  return diferencias;
}

function convertirFila(plan: TablaPlan, fila: Fila): FilaConvertida {
  const id = fila[plan.pk.name];
  if (typeof id !== 'number') throw new Error(`${plan.tabla}: id no numérico`);
  const valores: Fila = {};
  const datos: Fila = {};
  try {
    for (const { campo } of plan.columnas) {
      const crudo = fila[campo.name];
      const convertido = convertirValor(campo, crudo);
      valores[campo.name] = convertido;
      if (esJson(campo) && (crudo === null || crudo === undefined)) {
        datos[campo.name] = Prisma.DbNull;
      } else if (esJson(campo) && convertido === null) {
        datos[campo.name] = Prisma.JsonNull;
      } else {
        datos[campo.name] = convertido;
      }
    }
  } catch (error) {
    throw new Error(`${plan.tabla} id=${id}: ${mensajeDe(error)}`);
  }
  return { id, valores, datos };
}

async function leerTabla(origen: Connection, plan: TablaPlan): Promise<void> {
  const seleccion = plan.columnas
    .map(({ campo, columnaOrigen }) => `${identificador(columnaOrigen)} AS ${identificador(campo.name)}`)
    .join(', ');
  const sql = `SELECT ${seleccion} FROM ${identificador(plan.tablaOrigen)} ORDER BY ${identificador(plan.pkOrigen)}`;
  const [filas] = await origen.query<RowDataPacket[]>(sql);
  plan.filas = filas.map((fila) => convertirFila(plan, fila));
}

function avisosDeTabla(plan: TablaPlan): string[] {
  const avisos: string[] = [];
  const vigilados = AVISOS_TEXTO.filter((a) => a.modelo === plan.modelo.name);
  for (const { campo } of vigilados) {
    for (const fila of plan.filas) {
      const valor = fila.valores[campo];
      if (typeof valor !== 'string') continue;
      if (valor !== valor.toUpperCase()) avisos.push(`${plan.tabla} id=${fila.id} (${campo}): no está en mayúsculas`);
      if (valor !== valor.trim()) avisos.push(`${plan.tabla} id=${fila.id} (${campo}): tiene espacios sobrantes`);
    }
  }
  return avisos;
}

async function verificarTabla(tx: Prisma.TransactionClient, plan: TablaPlan): Promise<void> {
  const destino = delegado(tx, plan.modelo);
  const cantidad = await destino.count();
  if (cantidad !== plan.filas.length) {
    throw new Error(`${plan.tabla}: ${cantidad} filas en destino y ${plan.filas.length} en origen`);
  }
  const leidas = await destino.findMany({ orderBy: { [plan.pk.name]: 'asc' } });
  const porId = new Map<string, Fila>();
  for (const fila of leidas) porId.set(String(fila[plan.pk.name]), fila);

  for (const fila of plan.filas) {
    const id = String(fila.id);
    const leida = porId.get(id);
    if (!leida) throw new Error(`${plan.tabla} id=${id}: falta en destino`);
    for (const { campo } of plan.columnas) {
      const esperado = normalizar(campo, fila.valores[campo.name]);
      const obtenido = normalizar(campo, leida[campo.name]);
      if (esperado !== obtenido) {
        throw new Error(`${plan.tabla} id=${id}, columna ${nombreColumna(campo)}: no coincide con el origen`);
      }
    }
  }
}

async function ajustarSecuencia(tx: Prisma.TransactionClient, plan: TablaPlan): Promise<void> {
  if (!tieneAutoincrement(plan.pk)) return;
  const hayFilas = plan.filas.length > 0;
  const maximo = plan.filas.reduce((max, fila) => Math.max(max, fila.id), 0);
  await tx.$queryRawUnsafe(
    'SELECT setval(pg_get_serial_sequence($1::text, $2::text)::regclass, $3::bigint, $4::boolean)',
    `"${plan.tabla}"`,
    nombreColumna(plan.pk),
    String(hayFilas ? maximo : 1),
    hayFilas
  );
}

async function escribirEnDestino(prisma: PrismaClient, planes: readonly TablaPlan[]): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      for (const plan of planes) {
        const cantidad = await delegado(tx, plan.modelo).count();
        if (cantidad > 0) {
          throw new Error(`la tabla ${plan.tabla} del destino no está vacía; no se sobrescriben datos`);
        }
      }

      for (const plan of planes) {
        const destino = delegado(tx, plan.modelo);
        const datos = plan.filas.map((fila) => fila.datos);
        for (let inicio = 0; inicio < datos.length; inicio += TAMANO_LOTE) {
          await destino.createMany({ data: datos.slice(inicio, inicio + TAMANO_LOTE) });
        }
      }

      for (const plan of planes) {
        await ajustarSecuencia(tx, plan);
      }

      for (const plan of planes) {
        await verificarTabla(tx, plan);
      }
    },
    { timeout: TIMEOUT_TRANSACCION_MS, maxWait: ESPERA_MAXIMA_MS }
  );
}

async function main(): Promise<void> {
  const mysqlUrl = leerUrl('MYSQL_URL', ['mysql:']);
  const pgUrl = leerUrl('DATABASE_URL', ['postgres:', 'postgresql:']);
  if (!mysqlUrl || !pgUrl) {
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();
  let origen: Connection | undefined;

  try {
    origen = await createConnection({
      uri: mysqlUrl,
      timezone: 'Z',
      decimalNumbers: false,
      supportBigNumbers: true,
      dateStrings: false,
      charset: 'utf8mb4',
      jsonStrings: true,
    });
    await origen.query("SET time_zone = '+00:00'");
    await origen.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await origen.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');

    const modelos = ordenarModelos(Prisma.dmmf.datamodel.models);
    const origenPorTabla = await leerEsquemaOrigen(origen);
    const diferencias = compararEsquemas(modelos, origenPorTabla);
    if (diferencias.length > 0) {
      throw new Error(`esquemas distintos, no se escribió nada:\n- ${diferencias.join('\n- ')}`);
    }

    const planes: TablaPlan[] = modelos.map((modelo) => {
      const tabla = nombreTabla(modelo);
      const origenTabla = origenPorTabla.get(tabla.toLowerCase());
      const pk = modelo.fields.find((c) => c.isId);
      if (!origenTabla || !pk) throw new Error(`${tabla}: sin tabla de origen o sin clave primaria`);
      const columnas: ColumnaPlan[] = modelo.fields
        .filter((c) => c.kind !== 'object')
        .map((campo) => ({
          campo,
          columnaOrigen: origenTabla.columnas.get(nombreColumna(campo).toLowerCase()) ?? nombreColumna(campo),
        }));
      const pkOrigen = origenTabla.columnas.get(nombreColumna(pk).toLowerCase()) ?? nombreColumna(pk);
      return { modelo, tabla, tablaOrigen: origenTabla.nombre, columnas, pk, pkOrigen, filas: [] };
    });

    for (const plan of planes) await leerTabla(origen, plan);

    for (const plan of planes) {
      for (const aviso of avisosDeTabla(plan)) console.warn(`Aviso: ${aviso}`);
    }

    await escribirEnDestino(prisma, planes);

    console.table(planes.map((plan) => ({ tabla: plan.tabla, filas: plan.filas.length })));
    console.log('Migración verificada');
  } catch (error) {
    console.error(`Migración cancelada, no quedó ningún dato escrito: ${sanitizarMensaje(mensajeDe(error))}`);
    process.exitCode = 1;
  } finally {
    try {
      await origen?.end();
    } catch {
      // La conexión de origen ya no existe; nada más que cerrar.
    }
    await prisma.$disconnect();
  }
}

main();
