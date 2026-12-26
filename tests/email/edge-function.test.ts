import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { leerConfigEmail } from '../../src/lib/email/config'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { listarPendientes } from '../../src/lib/email/reservas'
import {
  firmarDespertar,
  verificarDespertar,
  VENTANA_MS,
} from '../../supabase/functions/procesar-notificaciones/hmac'
import { entornoSimulacion, restaurarEntorno } from '../helpers/entorno'
import { citaFilaCruda, filaNotificacion } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

const ID = '0193f0c2-4b1a-7c3d-9e8f-0123456789ab'
const SECRETO = 'secreto-de-prueba-sin-valor-real'

describe('Fase 1 — maxIntentos alineado con el CHECK de la base', () => {
  it('el valor por defecto es 3 (CHECK intentos BETWEEN 0 AND 3)', () => {
    entornoSimulacion()
    assert.equal(leerConfigEmail().config.maxIntentos, 3)
  })

  it('EMAIL_MAX_INTENTOS se recorta al máximo del CHECK', () => {
    entornoSimulacion()
    process.env.EMAIL_MAX_INTENTOS = '9'
    assert.equal(leerConfigEmail().config.maxIntentos, 3)
  })

  it('acepta un valor explícito válido por debajo del máximo', () => {
    entornoSimulacion()
    process.env.EMAIL_MAX_INTENTOS = '2'
    assert.equal(leerConfigEmail().config.maxIntentos, 2)
  })
})

describe('Fase 1 — contrato HMAC del despertar', () => {
  it('acepta un cuerpo firmado dentro de la ventana', async () => {
    const ts = Date.now()
    const firma = await firmarDespertar(ID, ts, 'evento', SECRETO)
    const v = await verificarDespertar({ notification_id: ID, ts, mode: 'evento', firma }, SECRETO)
    assert.equal(v.ok, true)
    if (v.ok) {
      assert.equal(v.notificationId, ID)
      assert.equal(v.mode, 'evento')
    }
  })

  it('rechaza una firma alterada', async () => {
    const ts = Date.now()
    const firma = await firmarDespertar(ID, ts, 'evento', SECRETO)
    const alterada = (firma.endsWith('0') ? '1' : '0') + firma.slice(1)
    const v = await verificarDespertar({ notification_id: ID, ts, mode: 'evento', firma: alterada }, SECRETO)
    assert.equal(v.ok, false)
  })

  it('rechaza un ts pasado fuera de la ventana', async () => {
    const ts = Date.now() - VENTANA_MS - 1_000
    const firma = await firmarDespertar(ID, ts, 'evento', SECRETO)
    const v = await verificarDespertar({ notification_id: ID, ts, mode: 'evento', firma }, SECRETO)
    assert.equal(v.ok, false)
  })

  it('rechaza un ts futuro fuera de la ventana', async () => {
    const ts = Date.now() + VENTANA_MS + 1_000
    const firma = await firmarDespertar(ID, ts, 'evento', SECRETO)
    const v = await verificarDespertar({ notification_id: ID, ts, mode: 'evento', firma }, SECRETO)
    assert.equal(v.ok, false)
  })

  it('rechaza un notification_id que no es UUID', async () => {
    const ts = Date.now()
    const firma = await firmarDespertar('no-es-uuid', ts, 'evento', SECRETO)
    const v = await verificarDespertar({ notification_id: 'no-es-uuid', ts, mode: 'evento', firma }, SECRETO)
    assert.equal(v.ok, false)
  })

  it('rechaza un body sin mode', async () => {
    const ts = Date.now()
    const firma = await firmarDespertar(ID, ts, 'evento', SECRETO)
    const v = await verificarDespertar({ notification_id: ID, ts, firma }, SECRETO)
    assert.equal(v.ok, false)
  })

  it('la firma cubre el mode: no sirve reutilizar un evento como recuperación', async () => {
    const ts = Date.now()
    const firma = await firmarDespertar(ID, ts, 'evento', SECRETO)
    const v = await verificarDespertar({ notification_id: ID, ts, mode: 'recuperacion', firma }, SECRETO)
    assert.equal(v.ok, false)
  })

  it('vector fijo: mismo hex que pgcrypto en PostgreSQL', async () => {
    const firma = await firmarDespertar('0193f0c2-4b1a-7c3d-9e8f-0123456789ab', 1767225600000, 'evento', 'vector-de-prueba')
    assert.equal(firma, '087beb2f3a807600d1eb5ccf2bee3189deceda58733246e8057a61ee9358ca50')
  })
})

describe('Fase 1 — modo evento: filtro por notification_id', () => {
  it('listarPendientes con ids agrega .in("id", …)', async () => {
    const mock = crearSupabaseMock({ pendientes: [] })
    await listarPendientes(mock.client, new Date(), 6, 3, null, ['n1'])
    const filtro = mock.registros[0].pasos.find((p) => p.metodo === 'in' && p.args[0] === 'id')
    assert.ok(filtro)
    assert.deepEqual(filtro.args[1], ['n1'])
  })

  it('listarPendientes con ids vacío no consulta la base', async () => {
    const mock = crearSupabaseMock()
    const filas = await listarPendientes(mock.client, new Date(), 6, 3, null, [])
    assert.equal(filas.length, 0)
    assert.equal(mock.registros.length, 0)
  })

  it('dispatcher con soloIds sólo ve la notificación pedida (simulación, 0 escrituras)', async () => {
    entornoSimulacion()
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion({ id: 'n1' }), filaNotificacion({ id: 'n2' })],
      cita: citaFilaCruda(),
    })
    const informe = await procesarNotificaciones({ supabase: mock.client, soloIds: ['n1'] })
    assert.equal(informe.modo, 'simulacion')
    assert.equal(informe.pendientes, 1)
    assert.equal(mock.updates.length, 0)
    const filtro = mock.registros[0].pasos.find((p) => p.metodo === 'in' && p.args[0] === 'id')
    assert.ok(filtro)
    assert.deepEqual(filtro.args[1], ['n1'])
  })

  it('dispatcher con soloIds vacío no consulta ni escribe', async () => {
    entornoSimulacion()
    const mock = crearSupabaseMock()
    const informe = await procesarNotificaciones({ supabase: mock.client, soloIds: [] })
    assert.equal(informe.pendientes, 0)
    assert.equal(informe.agotadas, 0)
    assert.equal(mock.registros.length, 0)
    assert.equal(mock.updates.length, 0)
  })
})
