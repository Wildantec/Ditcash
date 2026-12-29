import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reintentarConflicto } from '../lib/reintentar-conflicto'

const errorConCodigo = (codigo: string) => Object.assign(new Error(`error ${codigo}`), { code: codigo })

test('reintento: éxito a la primera ejecuta una sola vez', async () => {
  let llamadas = 0
  const valor = await reintentarConflicto(async () => {
    llamadas++
    return 'ok'
  })
  assert.equal(valor, 'ok')
  assert.equal(llamadas, 1)
})

test('reintento: P2034 dos veces y luego éxito ejecuta tres veces y devuelve el valor', async () => {
  let llamadas = 0
  const valor = await reintentarConflicto(async () => {
    llamadas++
    if (llamadas < 3) throw errorConCodigo('P2034')
    return 42
  })
  assert.equal(valor, 42)
  assert.equal(llamadas, 3)
})

test('reintento: P2034 siempre agota los intentos y relanza el mismo objeto de error', async () => {
  let llamadas = 0
  const error = errorConCodigo('P2034')
  await assert.rejects(
    reintentarConflicto(async () => {
      llamadas++
      throw error
    }),
    (lanzado: unknown) => lanzado === error
  )
  assert.equal(llamadas, 3)
})

test('reintento: otro código (P2002) no se reintenta', async () => {
  let llamadas = 0
  const error = errorConCodigo('P2002')
  await assert.rejects(
    reintentarConflicto(async () => {
      llamadas++
      throw error
    }),
    (lanzado: unknown) => lanzado === error
  )
  assert.equal(llamadas, 1)
})
