import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { leerConfigEmail } from '../../src/lib/email/config'
import { enviarLote } from '../../src/lib/email/envio'
import { entornoEnvio, restaurarEntorno } from '../helpers/entorno'
import { citaFilaCruda, filaNotificacion, informeVacio, proveedorFijo } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

function configValido() {
  entornoEnvio()
  const resultado = leerConfigEmail()
  if (!resultado.ok) throw new Error('se esperaba una config válida para la prueba')
  return resultado.config
}

describe('C5 — envío y cierre en bloques separados', () => {
  it('envío aceptado con cierre fallido: no se cuenta como fallo ni se reescribe', async () => {
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda(),
      fallarUpdate: (payload) => payload.estado === 'enviada',
    })
    const { proveedor } = proveedorFijo({ ok: true, providerMessageId: 'm1' })
    const informe = informeVacio()

    await enviarLote(
      mock.client,
      configValido(),
      [filaNotificacion()],
      new Date(),
      informe,
      Date.now() + 5_000,
      proveedor,
    )

    assert.equal(informe.enviadas, 1)
    assert.equal(informe.fallos, 0)
    assert.equal(informe.reintentos, 0)
    // claim + intento de cierre; SIN cierre de emergencia (3.º update).
    assert.equal(mock.updates.length, 2)
    assert.ok(informe.motivos.some((m) => m.includes('ENVIO_ACEPTADO_CIERRE_FALLIDO')))
  })

  it('cierre fallido tras envío rechazado: cierre de emergencia reintentable', async () => {
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda(),
      fallarUpdate: (payload) => payload.estado === 'error',
    })
    const { proveedor } = proveedorFijo({
      ok: false,
      reintentable: false,
      motivo: 'RESEND_400 invalid',
      statusCode: 400,
    })
    const informe = informeVacio()

    await enviarLote(
      mock.client,
      configValido(),
      [filaNotificacion()],
      new Date(),
      informe,
      Date.now() + 5_000,
      proveedor,
    )

    assert.equal(informe.fallos, 1)
    // claim + cierre permanente (falló) + cierre de emergencia.
    assert.equal(mock.updates.length, 3)
    const emergencia = mock.updates[2]
    assert.equal(emergencia.error, 'WORKER_EXCEPCION')
    assert.notEqual(emergencia.claim_until, null)
    assert.equal(emergencia.estado, undefined)
  })

  it('excepción del proveedor: reintentable, no excepción del worker', async () => {
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda(),
    })
    const { proveedor } = proveedorFijo(new Error('boom de red'))
    const informe = informeVacio()

    await enviarLote(
      mock.client,
      configValido(),
      [filaNotificacion()],
      new Date(),
      informe,
      Date.now() + 5_000,
      proveedor,
    )

    assert.equal(informe.reintentos, 1)
    assert.equal(informe.fallos, 0)
    assert.equal(mock.updates.length, 2)
    const cierre = mock.updates[1]
    assert.equal(cierre.error, 'WORKER_EXCEPCION')
    assert.notEqual(cierre.claim_until, null)
    assert.ok(informe.motivos.some((m) => m.includes('boom de red')))
  })

  it('fallo al leer la cita: reintentable y sin llamar al proveedor', async () => {
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      fallarLecturaCita: true,
    })
    const { proveedor, estado } = proveedorFijo({ ok: true, providerMessageId: 'm1' })
    const informe = informeVacio()

    await enviarLote(
      mock.client,
      configValido(),
      [filaNotificacion()],
      new Date(),
      informe,
      Date.now() + 5_000,
      proveedor,
    )

    assert.equal(estado.llamadas, 0)
    assert.equal(informe.reintentos, 1)
    assert.equal(mock.updates.length, 2)
  })

  it('cita inexistente: fallo permanente con CITA_NO_ENCONTRADA', async () => {
    const mock = crearSupabaseMock({ pendientes: [filaNotificacion()], cita: null })
    const { proveedor, estado } = proveedorFijo({ ok: true, providerMessageId: 'm1' })
    const informe = informeVacio()

    await enviarLote(
      mock.client,
      configValido(),
      [filaNotificacion()],
      new Date(),
      informe,
      Date.now() + 5_000,
      proveedor,
    )

    assert.equal(estado.llamadas, 0)
    assert.equal(informe.fallos, 1)
    assert.equal(mock.updates.length, 2)
    assert.equal(mock.updates[1].estado, 'error')
    assert.equal(mock.updates[1].error, 'CITA_NO_ENCONTRADA')
  })
})
