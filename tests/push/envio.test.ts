import assert from 'node:assert/strict'
import { describe, it, before, after } from 'node:test'

/**
 * `enviarPush`: gate en false (cero red) y fallo controlado sin VAPID
 * cuando el flag está en true — la validación de claves ocurre antes de
 * cualquier llamada a la red.
 */

const originalFetch = globalThis.fetch
const FLAGS = [
  'PUSH_SEND_ENABLED',
  'NEXT_PUBLIC_VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
] as const

describe('Push — gate y validación VAPID de enviarPush', () => {
  const originales: Record<string, string | undefined> = {}

  before(() => {
    for (const clave of FLAGS) originales[clave] = process.env[clave]
    delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    delete process.env.VAPID_PRIVATE_KEY
    delete process.env.VAPID_SUBJECT
    process.env.PUSH_SEND_ENABLED = 'false'
    globalThis.fetch = (async () => {
      throw new Error('fetch no debe llamarse en estas pruebas')
    }) as typeof fetch
  })

  after(() => {
    globalThis.fetch = originalFetch
    for (const clave of FLAGS) {
      if (originales[clave] === undefined) delete process.env[clave]
      else process.env[clave] = originales[clave]
    }
  })

  const suscripcion = {
    endpoint: 'https://push.example/e',
    keys: { p256dh: 'p', auth: 'a' },
  }

  it('con gate en false devuelve simulado sin tocar red', async () => {
    const { enviarPush } = await import('../../src/lib/push/envio')
    const resultado = await enviarPush(suscripcion, { titulo: 't' })
    assert.equal(resultado, 'simulado')
  })

  it('con flag true pero sin VAPID falla con error controlado y sin red', async () => {
    process.env.PUSH_SEND_ENABLED = 'true'
    try {
      const { enviarPush } = await import('../../src/lib/push/envio')
      const resultado = await enviarPush(suscripcion, { titulo: 't' })
      assert.equal(resultado, 'error')
    } finally {
      process.env.PUSH_SEND_ENABLED = 'false'
    }
  })
})
