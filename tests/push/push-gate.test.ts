import assert from 'node:assert/strict'
import { describe, it, before, after } from 'node:test'

/**
 * Gate de envío Push: con PUSH_SEND_ENABLED=false nada debe tocar
 * Cloudflare KV. El stub de fetch lanza si se llega a la red; y si el gate
 * fallara, el informe no sería `simulado` (caería en el catch → `error`),
 * así que la aserción de modo también protege a web-push por el camino.
 */
describe('Push — gate PUSH_SEND_ENABLED y aviso de nueva cita', () => {
  const originalFetch = globalThis.fetch
  const originalFlag = process.env.PUSH_SEND_ENABLED

  before(() => {
    process.env.PUSH_SEND_ENABLED = 'false'
    globalThis.fetch = (async () => {
      throw new Error('fetch no debe llamarse con el gate en false')
    }) as typeof fetch
  })

  after(() => {
    globalThis.fetch = originalFetch
    if (originalFlag === undefined) delete process.env.PUSH_SEND_ENABLED
    else process.env.PUSH_SEND_ENABLED = originalFlag
  })

  it('enviarAvisoNuevaSolicitud devuelve simulado sin tocar KV ni web-push', async () => {
    const { enviarAvisoNuevaSolicitud } = await import('../../src/lib/push/aviso')
    const informe = await enviarAvisoNuevaSolicitud('cita-de-prueba')
    assert.equal(informe.modo, 'simulado')
    assert.equal(informe.enviados, 0)
    assert.equal(informe.borrados, 0)
    assert.equal(informe.fallos, 0)
  })

  it('el informe sólo expone contadores (nunca endpoints ni claves)', async () => {
    const { enviarAvisoNuevaSolicitud } = await import('../../src/lib/push/aviso')
    const informe = await enviarAvisoNuevaSolicitud('cita-de-prueba')
    assert.deepEqual(Object.keys(informe).sort(), [
      'borrados',
      'enviados',
      'fallos',
      'modo',
    ])
  })

  it('un fallo inesperado nunca se propaga al llamador (la cita no depende del Push)', async () => {
    process.env.PUSH_SEND_ENABLED = 'true'
    try {
      const { enviarAvisoNuevaSolicitud } = await import('../../src/lib/push/aviso')
      // fetch y sendNotification siguen stubbeados: deben caer dentro del
      // catch interno y volver un informe de error, no lanzar.
      const informe = await enviarAvisoNuevaSolicitud('cita-de-prueba')
      assert.equal(informe.modo, 'error')
      assert.equal(informe.enviados, 0)
    } finally {
      process.env.PUSH_SEND_ENABLED = 'false'
    }
  })
})
