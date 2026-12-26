import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { claveSuscripcion, prefijoAdmin } from '../../src/lib/push/claves'

describe('Push — claves de suscripción en Cloudflare KV', () => {
  it('produce una clave estable para el mismo admin y endpoint', () => {
    const a = claveSuscripcion('admin-1', 'https://push.example/abc')
    const b = claveSuscripcion('admin-1', 'https://push.example/abc')
    assert.equal(a, b)
    assert.match(a, /^sub:admin-1:[0-9a-f]{32}$/)
  })

  it('endpoints distintos generan claves distintas (multi-dispositivo sin colisión)', () => {
    const a = claveSuscripcion('admin-1', 'https://push.example/abc')
    const b = claveSuscripcion('admin-1', 'https://push.example/xyz')
    assert.notEqual(a, b)
  })

  it('el mismo endpoint de otro administrador no comparte clave', () => {
    const a = claveSuscripcion('admin-1', 'https://push.example/abc')
    const b = claveSuscripcion('admin-2', 'https://push.example/abc')
    assert.notEqual(a, b)
  })

  it('prefijoAdmin permite listar sólo las suscripciones de un administrador', () => {
    assert.equal(prefijoAdmin('admin-1'), 'sub:admin-1:')
  })
})
