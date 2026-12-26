import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estadoPushDesde } from '../../src/app/admin/(panel)/ajustes/_components/estado-push'

test('sin soporte del navegador → sin-soporte', () => {
  assert.equal(estadoPushDesde(false, 'default', false), 'sin-soporte')
})

test('permiso denegado gana siempre → denegado', () => {
  assert.equal(estadoPushDesde(true, 'denied', false), 'denegado')
  assert.equal(estadoPushDesde(true, 'denied', true), 'denegado')
})

test('permiso sin conceder → inactiva', () => {
  assert.equal(estadoPushDesde(true, 'default', false), 'inactiva')
  assert.equal(estadoPushDesde(true, 'default', true), 'inactiva')
})

test('granted: con suscripción → activa, sin ella → inactiva', () => {
  assert.equal(estadoPushDesde(true, 'granted', true), 'activa')
  assert.equal(estadoPushDesde(true, 'granted', false), 'inactiva')
})
