import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { firmarAceptacion } from '../../src/lib/auth/aceptacion-token'
import { prepararCorreo } from '../../src/lib/email/preparar'
import { aceptarReprogramacion } from '../../src/lib/services/citas-aceptacion-confirmar'
import { formatCitaDate, formatCitaTime } from '../../src/lib/types'
import { citaMapeada, filaNotificacion } from '../helpers/fixtures'
import { instalarMocks, json, mocks, restaurarMocks } from '../helpers/citas-mocks'

/**
 * 6C T2 — Recorrido simulado: aceptación de la reprogramación →
 * preparación del correo de confirmación para Resend.
 *
 * Sólo fetch simulado y mocks en memoria: sin escrituras ni envíos reales.
 * Cubre el hueco de la matriz 6A S12/S16/S17 (aceptación nunca probada).
 */

const ID = '11111111-2222-4333-8444-555555555555'
const SECRET = 's'.repeat(40)

let originalSecret: string | undefined
let llamadas: { url: string; metodo: string }[] = []
let cuerpoRpc: Record<string, unknown> | null = null

const CITA_ROW = {
  id: ID,
  estado: 'reprogramada',
  fecha: '2026-12-10',
  hora: '10:00',
  fecha_propuesta: '2026-12-15',
  hora_propuesta: '15:30',
  duracion_minutos_snapshot: 30,
  mascota_nombre: 'Firulais',
  propietario_nombre: 'Ana Pérez',
  propietario_telefono: '1144445555',
  servicios: { nombre: 'Vacunación antirrábica' },
}

let TOKEN_OK = ''

function stub(respuestaRpc: unknown, status = 200): void {
  llamadas = []
  cuerpoRpc = null
  mocks.rpcMock = (url, init) => {
    llamadas.push({ url, metodo: init?.method ?? 'GET' })
    if (url.includes('/rpc/aceptar_reprogramacion')) {
      cuerpoRpc = typeof init?.body === 'string' ? JSON.parse(init.body) : null
      return json(respuestaRpc, status)
    }
    if (url.includes('/rest/v1/citas')) return json([CITA_ROW])
    return null
  }
}

function llamadasRpc(): typeof llamadas {
  return llamadas.filter((l) => l.url.includes('/rpc/aceptar_reprogramacion'))
}

before(() => {
  originalSecret = process.env.CITA_ACEPTACION_SECRET
  process.env.CITA_ACEPTACION_SECRET = SECRET
  TOKEN_OK = firmarAceptacion(ID, '2026-12-15', '15:30')
  instalarMocks()
})

after(() => {
  restaurarMocks()
  if (originalSecret === undefined) delete process.env.CITA_ACEPTACION_SECRET
  else process.env.CITA_ACEPTACION_SECRET = originalSecret
})

describe('6C T2 — aceptación de reprogramación → preparación Resend', () => {
  it('token inválido: código inválido y la RPC NUNCA se invoca', async () => {
    stub({ ok: true, code: 'ACCEPTED' })
    const r = await aceptarReprogramacion(ID, 'a'.repeat(64))
    assert.equal(r.codigo, 'invalido')
    assert.equal(llamadasRpc().length, 0, 'sin validación HMAC no hay RPC')
  })

  it('ACCEPTED: devuelve la propuesta firmada y llama a la RPC tras la lectura', async () => {
    stub({ ok: true, code: 'ACCEPTED' })
    const r = await aceptarReprogramacion(ID, TOKEN_OK)
    assert.equal(r.codigo, 'ok')
    assert.equal(r.fecha, '2026-12-15')
    assert.equal(r.hora, '15:30')
    assert.equal(llamadas[0]?.metodo, 'GET', 'primero se lee y valida la cita')
    assert.equal(llamadasRpc()[0]?.metodo, 'POST')
    assert.deepEqual(cuerpoRpc, { p_cita_id: ID, p_fecha: '2026-12-15', p_hora: '15:30' })
  })

  it('SLOT_TAKEN se traduce a ocupado con el mensaje de hueco', async () => {
    stub({ ok: false, code: 'SLOT_TAKEN' })
    const r = await aceptarReprogramacion(ID, TOKEN_OK)
    assert.equal(r.codigo, 'ocupado')
    assert.ok(r.error?.includes('acaba de ocuparse'))
  })

  it('STALE_PROPOSAL, INVALID_STATE y NOT_FOUND se traducen a inválido', async () => {
    for (const code of ['STALE_PROPOSAL', 'INVALID_STATE', 'NOT_FOUND']) {
      stub({ ok: false, code })
      const r = await aceptarReprogramacion(ID, TOKEN_OK)
      assert.equal(r.codigo, 'invalido', code)
    }
  })

  it('fallo HTTP de la RPC: error controlado, sin éxito ni excepción', async () => {
    stub({ message: 'boom' }, 500)
    const r = await aceptarReprogramacion(ID, TOKEN_OK)
    assert.equal(r.codigo, 'error')
  })

  it('post-aceptación: la fila confirmacion se prepara con la hora aceptada', () => {
    const cita = citaMapeada({
      fecha: '2026-12-15',
      hora: '15:30',
      estado: 'confirmada',
      fecha_propuesta: null,
      hora_propuesta: null,
    })
    const fila = filaNotificacion({ cita_id: ID, event_key: `cita:${ID}:confirmacion` })

    const r = prepararCorreo(fila, cita)

    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.valor.idempotencia, `cita:${ID}:confirmacion`)
    assert.ok(r.valor.texto.includes(formatCitaDate('2026-12-15')))
    assert.ok(r.valor.texto.includes(formatCitaTime('15:30')))
  })
})
