const CODIGO_CONFLICTO_TRANSACCION = 'P2034'

function esConflictoTransaccion(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === CODIGO_CONFLICTO_TRANSACCION
}

function esperar(milisegundos: number): Promise<void> {
  return new Promise(resolver => setTimeout(resolver, milisegundos))
}

export async function reintentarConflicto<T>(operacion: () => Promise<T>, intentos = 3): Promise<T> {
  for (let intento = 1; ; intento++) {
    try {
      return await operacion()
    } catch (error) {
      if (intento >= intentos || !esConflictoTransaccion(error)) throw error
      await esperar(50 * intento + Math.random() * 50)
    }
  }
}
