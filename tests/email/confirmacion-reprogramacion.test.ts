import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { prepararCorreo } from '../../src/lib/email/preparar'
import { formatCitaDate, formatCitaTime } from '../../src/lib/types'
import { entornoSimulacion, restaurarEntorno } from '../helpers/entorno'
import { citaFilaCruda, citaMapeada, filaNotificacion } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

/**
 * 6C T1 — Integración de la confirmación de reprogramación con el sistema
 * de notificaciones existente (worker, plantilla, idempotencia).
 *
 * Contrato bloqueado aquí:
 *   1. La fila `confirmacion` que la RPC inserta al aceptar se renderiza
 *      con la cita YA confirmada en su nueva hora y sin propuesta.
 *   2. `EMAIL_SEND_ENABLED=false` => modo simulación con CERO escrituras.
 *   3. La idempotencia del envío sale del `event_key` de la fila.
 *
 * El módulo TS de aceptación NO inserta notificaciones (la RPC lo hace en
 * su transacción): por eso no hay doble fila que probar del lado cliente.
 */

/** Cita tal como queda DESPUÉS de aceptar la reprogramación. */
function citaPostAceptacion() {
  return citaMapeada({
    fecha: '2026-12-15',
    hora: '15:30',
    estado: 'confirmada',
    fecha_propuesta: null,
    hora_propuesta: null,
  })
}

describe('6C T1 — confirmación de reprogramación → notificaciones', () => {
  it('EMAIL_SEND_ENABLED=false: renderiza la confirmación sin escrituras', async () => {
    entornoSimulacion()
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda({ fecha: '2026-12-15', hora: '15:30' }),
    })

    const informe = await procesarNotificaciones({ supabase: mock.client })

    assert.equal(informe.modo, 'simulacion')
    assert.equal(informe.pendientes, 1)
    assert.equal(informe.borradores.length, 1)
    assert.equal(informe.borradores[0]?.tipo, 'confirmacion')
    assert.equal(informe.borradores[0]?.para, 'cliente@example.com')
    assert.equal(mock.updates.length, 0, 'la simulación no escribe en la base')
  })

  it('la cita post-aceptación (hora nueva, sin propuesta) es la fuente del correo', () => {
    entornoSimulacion()
    const cita = citaPostAceptacion()

    // payload vacío a propósito: la fila `citas` es la fuente autoritativa.
    const r = prepararCorreo(filaNotificacion({ payload: {} }), cita)

    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.ok(r.valor.asunto.startsWith('Cita confirmada'))
    assert.ok(r.valor.texto.includes('Firulais'))
    assert.ok(r.valor.texto.includes(formatCitaDate('2026-12-15')))
    assert.ok(r.valor.texto.includes(formatCitaTime('15:30')))
  })

  it('idempotencia = event_key: los reintentos no duplican el correo', () => {
    entornoSimulacion()

    const r = prepararCorreo(filaNotificacion(), citaPostAceptacion())

    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.valor.idempotencia, 'cita:c1:confirmacion')
    assert.equal(r.valor.para, 'cliente@example.com')
    // `confirmacion` no necesita el enlace de aceptación (eso es de `modificacion`).
    assert.ok(!r.valor.asunto.includes('http'))
  })
})
