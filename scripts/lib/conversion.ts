import type { Prisma } from '@prisma/client';

// Funciones puras: sin conexiones, sin variables de entorno, sin E/S.

export type Modelo = Prisma.DMMF.Model;
export type Campo = Prisma.DMMF.Field;

function nombreColumna(campo: Campo): string {
  return campo.dbName ?? campo.name;
}

function esJson(campo: Campo): boolean {
  return campo.type === 'Json' || campo.type === 'JSON';
}

/**
 * Ordena los modelos para insertarlos: cada padre (modelo referenciado por un
 * campo con relationFromFields) va antes que sus hijos. Las autorrelaciones se ignoran.
 */
export function ordenarModelos(modelos: readonly Modelo[]): Modelo[] {
  const nombres = new Set(modelos.map((m) => m.name));
  const pendientes = new Map<string, Set<string>>();

  for (const modelo of modelos) {
    const padres = new Set<string>();
    for (const campo of modelo.fields) {
      const esRelacionConFk = campo.kind === 'object' && (campo.relationFromFields?.length ?? 0) > 0;
      if (!esRelacionConFk) continue;
      if (!nombres.has(campo.type)) {
        throw new Error(`Modelo ${modelo.name}: relación con un modelo que no existe en el esquema`);
      }
      if (campo.type !== modelo.name) padres.add(campo.type);
    }
    pendientes.set(modelo.name, padres);
  }

  const resultado: Modelo[] = [];
  const colocados = new Set<string>();

  while (resultado.length < modelos.length) {
    const siguiente = modelos.find(
      (m) => !colocados.has(m.name) && (pendientes.get(m.name)?.size ?? 0) === 0
    );
    if (!siguiente) {
      const restantes = modelos.filter((m) => !colocados.has(m.name)).map((m) => m.name);
      throw new Error(`Ciclo de relaciones entre modelos: ${restantes.join(', ')}`);
    }
    resultado.push(siguiente);
    colocados.add(siguiente.name);
    for (const padres of pendientes.values()) padres.delete(siguiente.name);
  }

  return resultado;
}

function convertirBooleano(campo: Campo, valor: unknown): boolean {
  if (valor === true || valor === 1) return true;
  if (valor === false || valor === 0) return false;
  throw new Error(`${nombreColumna(campo)}: valor booleano no reconocido`);
}

function convertirNumero(campo: Campo, valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`${nombreColumna(campo)}: valor numérico no válido`);
  }
  if (campo.type === 'Int' && !Number.isInteger(valor)) {
    throw new Error(`${nombreColumna(campo)}: se esperaba un entero`);
  }
  return valor;
}

const PATRON_DECIMAL = /^-?\d+(\.\d+)?$/;

function convertirDecimal(campo: Campo, valor: unknown): string {
  // mysql2 con decimalNumbers: false entrega DECIMAL como texto. No pasa por number.
  if (typeof valor !== 'string' || !PATRON_DECIMAL.test(valor)) {
    throw new Error(`${nombreColumna(campo)}: valor decimal no válido`);
  }
  return valor;
}

const PATRON_FECHA_TEXTO = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?)?$/;

function convertirFecha(campo: Campo, valor: unknown): Date {
  let fecha: Date;
  if (valor instanceof Date) {
    fecha = new Date(valor.getTime());
  } else if (typeof valor === 'string' && PATRON_FECHA_TEXTO.test(valor)) {
    // Sin zona explícita se interpreta como UTC, igual que la sesión del origen.
    const iso = valor.length === 10 ? `${valor}T00:00:00Z` : `${valor.replace(' ', 'T')}Z`;
    fecha = new Date(iso);
  } else {
    throw new Error(`${nombreColumna(campo)}: fecha no reconocida`);
  }
  if (Number.isNaN(fecha.getTime())) {
    throw new Error(`${nombreColumna(campo)}: fecha inválida (incluye fechas cero)`);
  }
  return fecha;
}

function convertirJson(campo: Campo, valor: unknown): unknown {
  // Con jsonStrings: true mysql2 entrega el JSON como texto crudo: siempre se parsea.
  if (typeof valor === 'string') {
    try {
      return JSON.parse(valor) as unknown;
    } catch {
      throw new Error(`${nombreColumna(campo)}: JSON no válido`);
    }
  }
  if (typeof valor === 'object') return valor;
  throw new Error(`${nombreColumna(campo)}: JSON no reconocido`);
}

function convertirTexto(campo: Campo, valor: unknown): string {
  if (typeof valor !== 'string') {
    throw new Error(`${nombreColumna(campo)}: se esperaba texto`);
  }
  return valor;
}

/**
 * Convierte un valor crudo de mysql2 al tipo que Prisma espera en PostgreSQL.
 * Un null de origen se devuelve como null; el script decide si es DbNull.
 */
export function convertirValor(campo: Campo, valor: unknown): unknown {
  if (valor === null || valor === undefined) return null;
  if (campo.kind === 'enum') return convertirTexto(campo, valor);
  switch (campo.type) {
    case 'Boolean':
      return convertirBooleano(campo, valor);
    case 'Int':
    case 'Float':
      return convertirNumero(campo, valor);
    case 'Decimal':
      return convertirDecimal(campo, valor);
    case 'DateTime':
      return convertirFecha(campo, valor);
    case 'Json':
    case 'JSON':
      return convertirJson(campo, valor);
    case 'String':
      return convertirTexto(campo, valor);
    default:
      throw new Error(`${nombreColumna(campo)}: tipo no soportado (${campo.type})`);
  }
}

const PATRON_DECIMAL_NORMAL = /^(-?)(\d+)(?:\.(\d*))?$/;

function normalizarDecimal(valor: string): string {
  const coincidencia = PATRON_DECIMAL_NORMAL.exec(valor.trim());
  if (!coincidencia) throw new Error('valor decimal no válido al normalizar');
  const signo = coincidencia[1] ?? '';
  const entero = (coincidencia[2] ?? '0').replace(/^0+(?=\d)/, '');
  const fraccion = (coincidencia[3] ?? '').replace(/0+$/, '');
  const sinSigno = fraccion.length > 0 ? `${entero}.${fraccion}` : entero;
  return sinSigno === '0' ? '0' : `${signo}${sinSigno}`;
}

function normalizarFecha(valor: unknown): string {
  const fecha = valor instanceof Date ? valor : new Date(String(valor));
  if (Number.isNaN(fecha.getTime())) throw new Error('fecha inválida al normalizar');
  return fecha.toISOString();
}

function ordenarClaves(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenarClaves);
  if (valor !== null && typeof valor === 'object') {
    const ordenado: Record<string, unknown> = {};
    for (const clave of Object.keys(valor).sort()) {
      ordenado[clave] = ordenarClaves((valor as Record<string, unknown>)[clave]);
    }
    return ordenado;
  }
  return valor;
}

/**
 * Forma comparable de un valor ya convertido (origen) o leído de Prisma (destino).
 * Decimal: sin ceros finales. Fecha: ISO. JSON: texto con claves ordenadas. Resto: igual.
 */
export function normalizar(campo: Campo, valor: unknown): unknown {
  if (valor === null || valor === undefined) return null;
  if (campo.type === 'Decimal') return normalizarDecimal(String(valor));
  if (campo.type === 'DateTime') return normalizarFecha(valor);
  if (esJson(campo)) return JSON.stringify(ordenarClaves(valor));
  return valor;
}

const PATRON_URL_CON_CREDENCIALES = /\b(mysql2?|postgres(?:ql)?):\/\/[^\s'"]+/gi;

/** Quita cualquier URL de conexión de un mensaje de error antes de mostrarlo. */
export function sanitizarMensaje(mensaje: string): string {
  return mensaje.replace(PATRON_URL_CON_CREDENCIALES, (_coincidencia, protocolo: string) => `${protocolo}://[oculto]`);
}
