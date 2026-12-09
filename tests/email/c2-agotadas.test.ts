import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { cerrarAgotadas, listarAgotadas } from '../../src/lib/email/reservas'
import { entornoEnvio, entornoSimulacion, restaurarEntorno } from '../helpers/entorno'
import { citaFilaCruda, filaNotificacion } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

describe('C2 — notificaciones con intentos agotados', () => {
  it('listarAgotadas filtra pendiente con intentos >= máximo', async () => {
    const mock = crearSupabaseMock({ agotadas: [] })
    await listarAgotadas(mock.client, new Date(), 8, 5, null)

    const pasos = mock.registros[0].pasos
    assert.ok(pasos.some((p) => p.metodo === 'eq' && p.args[0] === 'estado' && p.args[1] === 'pendiente'))
    assert.ok(pasos.some((p) => p.metodo === 'gte' && p.args[0] === 'intentos' && p.args[1] === 5))
    assert.ok(!pasos.some((p) => p.metodo === 'lt' && p.args[0] === 'intentos'))
  })

  it('listarAgotadas aplica EMAIL_SEND_AFTER', async () => {
    const mock = crearSupabaseMock({ agotadas: [] })
    await listarAgotadas(mock.client, new Date(), 8, 5, '2026-12-05T00:00:00.000Z')

    const pasos = mock.registros[0].pasos
    assert.ok(
      pasos.some(
        (p) => p.metodo === 'gte' && p.args[0] === 'created_at' && p.args[1] === '2026-12-05T00:00:00.000Z',
      ),
    )
  })

  it('cerrarAgotadas actualiza sólo los ids dados y devuelve el conteo', async () => {
    const mock = crearSupabaseMock()
    const cerradas = await cerrarAgotadas(mock.client, ['a1', 'a2'], 'INTENTOS_AGOTADOS')

    assert.equal(cerradas, 2)
    assert.equal(mock.updates.length, 1)
    assert.equal(mock.updates[0].estado, 'error')
    assert.equal(mock.updates[0].error, 'INTENTOS_AGOTADOS')
  })

  it('cerrarAgotadas con lista vacía no toca la base', async () => {
    const mock = crearSupabaseMock()
    const cerradas = await cerrarAgotadas(mock.client, [], 'INTENTOS_AGOTADOS')

    assert.equal(cerradas, 0)
    assert.equal(mock.registros.length, 0)
    assert.equal(mock.updates.length, 0)
  })

  it('simulación: reporta las agotadas sin escribir nada', async () => {
    entornoSimulacion()
    const agotadas = [
      filaNotificacion({ id: 'a1', intentos: 5 }),
      filaNotificacion({ id: 'a2', intentos: 5 }),
    ]
    const mock = crearSupabaseMock({
      pendientes: [filaNotificacion()],
      agotadas,
      cita: citaFilaCruda(),
    })

    const informe = await procesarNotificaciones({ supabase: mock.client })

    assert.equal(informe.modo, 'simulacion')
    assert.equal(informe.pendientes, 1)
    assert.equal(informe.agotadas, 2)
    assert.equal(mock.updates.length, 0)
    assert.ok(informe.motivos.some((m) => m.includes('2 notificaciones con intentos agotadas')))
  })

  it('envío: cierra las agotadas a error antes de enviar', async () => {
    entornoEnvio()
    const mock = crearSupabaseMock({
      pendientes: [],
      agotadas: [filaNotificacion({ id: 'a1', intentos: 5 })],
      cita: citaFilaCruda(),
    })

    const informe = await procesarNotificaciones({ supabase: mock.client })

    assert.equal(informe.modo, 'envio')
    assert.equal(informe.agotadas, 1)
    assert.equal(mock.updates.length, 1)
    assert.equal(mock.updates[0].estado, 'error')
    assert.equal(mock.updates[0].error, 'INTENTOS_AGOTADOS')
    assert.ok(informe.motivos.some((m) => m.includes('cerradas a "error"')))
  })
})
