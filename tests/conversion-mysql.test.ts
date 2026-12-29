import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Prisma } from '@prisma/client'
import { convertirValor, normalizar, ordenarModelos, sanitizarMensaje } from '../scripts/lib/conversion'

const campo = (type: string, extra: Partial<Prisma.DMMF.Field> = {}) =>
  ({
    name: 'columna',
    kind: 'scalar',
    isList: false,
    isRequired: false,
    isUnique: false,
    isId: false,
    isReadOnly: false,
    hasDefaultValue: false,
    type,
    ...extra
  }) as unknown as Prisma.DMMF.Field

test('orden de modelos: 27 modelos y cada padre antes que sus hijos', () => {
  const modelos = Prisma.dmmf.datamodel.models
  const ordenados = ordenarModelos(modelos)
  assert.equal(ordenados.length, 27)
  assert.deepEqual(ordenados.map(m => m.name).sort(), modelos.map(m => m.name).sort())

  const posicion = new Map(ordenados.map((m, i) => [m.name, i]))
  for (const modelo of ordenados) {
    for (const campoModelo of modelo.fields) {
      if (campoModelo.kind !== 'object' || (campoModelo.relationFromFields?.length ?? 0) === 0) continue
      if (campoModelo.type === modelo.name) continue
      assert.ok(
        (posicion.get(campoModelo.type) ?? Infinity) < (posicion.get(modelo.name) ?? -1),
        `${campoModelo.type} debe ir antes que ${modelo.name}`
      )
    }
  }
})

test('booleanos: acepta 0 y 1 como false y true, rechaza 2', () => {
  assert.equal(convertirValor(campo('Boolean'), 1), true)
  assert.equal(convertirValor(campo('Boolean'), 0), false)
  assert.throws(() => convertirValor(campo('Boolean'), 2), /booleano/)
})

test('decimal: conserva el valor exacto como texto', () => {
  assert.equal(convertirValor(campo('Decimal'), '1234567890.12'), '1234567890.12')
})

test('fecha: rechaza una fecha inválida', () => {
  assert.throws(() => convertirValor(campo('DateTime'), new Date(Number.NaN)), /fecha inválida/)
})

test('json: un texto JSON se convierte en objeto', () => {
  assert.deepEqual(convertirValor(campo('Json'), '{"a":[1,"x"]}'), { a: [1, 'x'] })
})

test('normalizar: JSON con claves en otro orden resulta igual', () => {
  const izquierda = normalizar(campo('Json'), { b: 1, a: { d: 1, c: 2 } })
  const derecha = normalizar(campo('Json'), { a: { c: 2, d: 1 }, b: 1 })
  assert.equal(izquierda, derecha)
})

test('normalizar: decimal "10.50" resulta igual a "10.5"', () => {
  assert.equal(normalizar(campo('Decimal'), '10.50'), normalizar(campo('Decimal'), '10.5'))
})

test('sanitizarMensaje: oculta usuario y contraseña de una URL ficticia', () => {
  const mensaje = sanitizarMensaje('fallo al conectar mysql://usuario_ficticio:Clave-Falsa-1@db.ejemplo.test:3309/ditcash fin')
  assert.ok(!mensaje.includes('usuario_ficticio'))
  assert.ok(!mensaje.includes('Clave-Falsa-1'))
  assert.ok(mensaje.includes('mysql://[oculto]'))
})
