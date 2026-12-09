import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { entornoEnvio, restaurarEntorno } from '../helpers/entorno'
import { citaFilaCruda, filaNotificacion } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

describe('C4 — reloj único: fechaLimite absoluta', () => {
  it('fechaLimite ya vencida: no reclama ninguna fila', async () => {
    entornoEnvio()
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      cita: citaFilaCruda(),
    })

    const informe = await procesarNotificaciones({
      supabase: mock.client,
      fechaLimite: Date.now() - 1,
    })

    assert.equal(informe.procesadas, 0)
    assert.equal(mock.updates.length, 0)
    assert.ok(informe.motivos.some((m) => m.includes('Presupuesto de tiempo agotado')))
  })

  it('fechaLimite futura: reclama y procesa la fila', async () => {
    entornoEnvio()
    // Tipo `modificacion` sin propuesta: falla en preparar ANTES del
    // proveedor, así la prueba nunca toca la red.
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion({ tipo: 'modificacion', event_key: 'cita:c1:modificacion' })],
      cita: citaFilaCruda(),
    })

    const informe = await procesarNotificaciones({
      supabase: mock.client,
      fechaLimite: Date.now() + 60_000,
    })

    assert.equal(informe.procesadas, 1)
    assert.equal(informe.fallos, 1)
    // claim + cierre permanente, sin ninguna fila aplazada.
    assert.equal(mock.updates.length, 2)
    assert.ok(!informe.motivos.some((m) => m.includes('Presupuesto de tiempo agotado')))
  })
})
