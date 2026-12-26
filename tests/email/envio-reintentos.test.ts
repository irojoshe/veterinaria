import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { leerConfigEmail } from '../../src/lib/email/config'
import { enviarLote } from '../../src/lib/email/envio'
import type { CorreoPreparado, ProveedorCorreo, ResultadoEnvio } from '../../src/lib/email/contract'
import { entornoEnvio, restaurarEntorno } from '../helpers/entorno'
import { citaFilaCruda, filaNotificacion, informeVacio } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

/**
 * 6C T2 — Reintentos e idempotencia del camino de envío, con proveedor y
 * base simulados: sin escrituras ni envíos reales. C5 cubre cierres y
 * excepciones; aquí faltaban el éxito, el reintento con backoff y el
 * claim perdido.
 */

afterEach(restaurarEntorno)

function configValido() {
  entornoEnvio()
  const resultado = leerConfigEmail()
  if (!resultado.ok) throw new Error('se esperaba una config válida para la prueba')
  return resultado.config
}

function proveedorGrabador(
  resultado: ResultadoEnvio | Error,
): { proveedor: ProveedorCorreo; correos: CorreoPreparado[] } {
  const correos: CorreoPreparado[] = []
  const proveedor: ProveedorCorreo = {
    async enviar(correo) {
      correos.push(correo)
      if (resultado instanceof Error) throw resultado
      return resultado
    },
  }
  return { proveedor, correos }
}

describe('6C T2 — reintentos e idempotencia en el envío', () => {
  it('éxito: fila a enviada con sent_at y el proveedor recibe event_key', async () => {
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda(),
    })
    const { proveedor, correos } = proveedorGrabador({ ok: true, providerMessageId: 'm1' })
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
    assert.equal(correos.length, 1)
    assert.equal(correos[0].idempotencia, 'cita:c1:confirmacion')
    assert.equal(mock.updates[1].estado, 'enviada')
    assert.ok(mock.updates[1].sent_at, 'sent_at queda registrado')
  })

  it('fallo reintentable: sigue pendiente con claim_until (backoff)', async () => {
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda(),
    })
    const { proveedor } = proveedorGrabador({
      ok: false,
      reintentable: true,
      motivo: 'RATE_LIMIT',
      statusCode: 429,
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

    assert.equal(informe.reintentos, 1)
    assert.equal(informe.fallos, 0)
    const cierre = mock.updates[1]
    assert.equal(cierre.estado, undefined, 'no se cierra a error ni a enviada')
    assert.equal(cierre.error, 'RATE_LIMIT')
    assert.notEqual(cierre.claim_until, null, 'backoff futuro en claim_until')
  })

  it('claim perdido: otro worker ganó; ni proveedor ni cierre', async () => {
    // pendientes vacío => el reclamo devuelto es null aunque la fila se pase a enviarLote.
    const mock = crearSupabaseMock({ pendientes: [], cita: citaFilaCruda() })
    const { proveedor, correos } = proveedorGrabador({ ok: true, providerMessageId: 'm1' })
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

    assert.equal(informe.procesadas, 0)
    assert.equal(correos.length, 0, 'sin claim no se envía nada')
    assert.equal(informe.enviadas, 0)
    assert.equal(mock.updates.length, 1, 'sólo el intento de claim, sin cierre')
  })
})
