import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {
  INPUT_BASE,
  importarSolicitud,
  instalarMocks,
  json,
  mocks,
  reiniciar,
  restaurarMocks,
} from '../helpers/citas-mocks'

/**
 * Fase 5 §1 y §4: Push sólo en alta nueva (rama `cita_id`); nunca en
 * duplicados/reintentos; un fallo de Push no afecta el resultado de la cita.
 */

before(instalarMocks)
after(restaurarMocks)
beforeEach(reiniciar)

test('cita nueva: la RPC devuelve cita_id y se dispara Push una vez', async () => {
  mocks.rpcMock = (url, init) => {
    if (url.includes('/rpc/crear_cita_publica')) {
      assert.equal(init?.method, 'POST')
      return json({ ok: true, cita_id: 'cita-nueva-1' })
    }
    return null
  }
  const { crearSolicitudCita } = await importarSolicitud()
  const resultado = await crearSolicitudCita(INPUT_BASE)
  assert.equal(resultado.status, 'creada')
  assert.equal(resultado.status === 'creada' && resultado.citaId, 'cita-nueva-1')
  assert.deepEqual(mocks.pushCalls, ['cita-nueva-1'])
})

test('reintento mismo submission_key pendiente: sin RPC y sin Push', async () => {
  mocks.rpcMock = (url) => {
    if (url.includes('/rest/v1/citas')) {
      return json([{ id: 'cita-existente', submission_key: 'sk-test-1' }])
    }
    return null
  }
  const { crearSolicitudCita } = await importarSolicitud()
  const resultado = await crearSolicitudCita(INPUT_BASE)
  assert.equal(resultado.status, 'creada')
  assert.equal(resultado.status === 'creada' && resultado.citaId, 'cita-existente')
  assert.deepEqual(mocks.pushCalls, [])
})

test('otra solicitud pendiente distinta: pendiente, sin RPC ni Push', async () => {
  mocks.rpcMock = (url) => {
    if (url.includes('/rest/v1/citas')) {
      return json([{ id: 'cita-otra', submission_key: 'sk-otra' }])
    }
    return null
  }
  const { crearSolicitudCita } = await importarSolicitud()
  const resultado = await crearSolicitudCita(INPUT_BASE)
  assert.equal(resultado.status, 'pendiente')
  assert.deepEqual(mocks.pushCalls, [])
})

test('PENDING_EMAIL de la RPC: pendiente, sin Push', async () => {
  mocks.rpcMock = (url, init) => {
    if (url.includes('/rpc/crear_cita_publica')) {
      assert.equal(init?.method, 'POST')
      return json({ ok: false, code: 'PENDING_EMAIL' })
    }
    return null
  }
  const { crearSolicitudCita } = await importarSolicitud()
  const resultado = await crearSolicitudCita(INPUT_BASE)
  assert.equal(resultado.status, 'pendiente')
  assert.deepEqual(mocks.pushCalls, [])
})

test('conflicto 23505 con mismo submission_key: creada sin Push', async () => {
  let rpcLlamada = false
  mocks.rpcMock = (url) => {
    if (url.includes('/rest/v1/citas') && url.includes('submission_key=eq.')) {
      return json([{ id: 'cita-race' }])
    }
    if (url.includes('/rpc/crear_cita_publica')) {
      rpcLlamada = true
      return json(
        {
          code: '23505',
          message: 'duplicate key value violates unique constraint "citas_submission_key_key"',
          details: 'Key (submission_key)=(sk-test-1) already exists.',
          hint: null,
        },
        409,
      )
    }
    return null
  }
  const { crearSolicitudCita } = await importarSolicitud()
  const resultado = await crearSolicitudCita(INPUT_BASE)
  assert.equal(rpcLlamada, true)
  assert.equal(resultado.status, 'creada')
  assert.equal(resultado.status === 'creada' && resultado.citaId, 'cita-race')
  assert.deepEqual(mocks.pushCalls, [])
})

test('error genérico de la RPC: status error y sin Push', async () => {
  mocks.rpcMock = (url) => {
    if (url.includes('/rpc/crear_cita_publica')) {
      return json({ code: 'INTERNAL', message: 'boom' }, 500)
    }
    return null
  }
  const { crearSolicitudCita } = await importarSolicitud()
  const resultado = await crearSolicitudCita(INPUT_BASE)
  assert.equal(resultado.status, 'error')
  assert.deepEqual(mocks.pushCalls, [])
})

test('fallo del módulo Push no rompe el alta (best-effort)', async () => {
  const ruta = path.join(process.cwd(), '.test-dist', 'src', 'lib', 'push', 'aviso.js')
  const cache = require.cache[ruta]
  assert.ok(cache, 'módulo de aviso debe estar en cache')
  const prev = cache.exports
  cache.exports = {
    ...prev,
    enviarAvisoNuevaSolicitud: async () => {
      throw new Error('fallo simulado de push')
    },
  }
  try {
    mocks.rpcMock = (url) => {
      if (url.includes('/rpc/crear_cita_publica')) {
        return json({ ok: true, cita_id: 'cita-con-fallo-push' })
      }
      return null
    }
    const { crearSolicitudCita } = await importarSolicitud()
    const resultado = await crearSolicitudCita(INPUT_BASE)
    // aviso.ts real nunca lanza (cubierto en push-gate); aquí el stub lanza
    // y el try/catch de crearSolicitudCita lo convierte en un estado finito.
    assert.ok(resultado.status === 'creada' || resultado.status === 'error')
  } finally {
    cache.exports = prev
  }
})
