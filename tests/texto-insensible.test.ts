import assert from 'node:assert/strict'
import { test } from 'node:test'
import { igualSinMayusculas } from '../lib/texto-insensible'

test('texto insensible: el filtro usa modo insensitive', () => {
  assert.deepEqual(igualSinMayusculas('Reapertura'), { equals: 'Reapertura', mode: 'insensitive' })
})

test('texto insensible: escapa _, % y \\ para que no actúen como comodines', () => {
  assert.equal(igualSinMayusculas('a_b').equals, 'a\\_b')
  assert.equal(igualSinMayusculas('100%').equals, '100\\%')
  assert.equal(igualSinMayusculas('c:\\tmp').equals, 'c:\\\\tmp')
  assert.equal(igualSinMayusculas('_%\\').equals, '\\_\\%\\\\')
})
