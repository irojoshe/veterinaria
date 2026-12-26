import assert from 'node:assert/strict'
import { describe, it, before, after } from 'node:test'
import { GET } from '../../src/app/api/cron/notificaciones/route'

/**
 * Autenticación del endpoint de Vercel Schedules (path target + CRON_SECRET).
 * Sólo se ejercitan los caminos de rechazo: el happy path con ejecución
 * real queda cubierto por la corrida de simulación (read-only) fuera de suite.
 */
describe('Route cron — protección con CRON_SECRET', () => {
  const original = process.env.CRON_SECRET
  const SECRETO = 'secreto-de-prueba-0123456789abcdef'

  before(() => {
    process.env.CRON_SECRET = SECRETO
  })

  after(() => {
    if (original === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = original
  })

  it('rechaza la petición sin cabecera de autorización', async () => {
    const res = await GET(new Request('http://localhost/api/cron/notificaciones'))
    assert.equal(res.status, 401)
  })

  it('rechaza un secret incorrecto', async () => {
    const res = await GET(
      new Request('http://localhost/api/cron/notificaciones', {
        headers: { authorization: 'Bearer otro-secret' },
      }),
    )
    assert.equal(res.status, 401)
  })

  it('rechaza cuando CRON_SECRET no está configurada (aunque envíen el valor esperado)', async () => {
    delete process.env.CRON_SECRET
    try {
      const res = await GET(
        new Request('http://localhost/api/cron/notificaciones', {
          headers: { authorization: `Bearer ${SECRETO}` },
        }),
      )
      assert.equal(res.status, 401)
    } finally {
      process.env.CRON_SECRET = SECRETO
    }
  })
})
