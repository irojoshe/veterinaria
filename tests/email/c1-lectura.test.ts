import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cargarCita } from '../../src/lib/email/lectura'
import { citaFilaCruda } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

describe('C1 — cargarCita expone servicio_nombre desde la columna snapshot', () => {
  it('mapea servicio_nombre_snapshot a servicio_nombre', async () => {
    const mock = crearSupabaseMock({ cita: citaFilaCruda() })
    const cita = await cargarCita(mock.client, 'c1')

    assert.ok(cita)
    assert.equal(cita.servicio_nombre, 'Vacunación antirrábica')
  })

  it('prefiere servicio_nombre si la fila ya lo trae', async () => {
    const mock = crearSupabaseMock({ cita: citaFilaCruda({ servicio_nombre: 'Cirugía' }) })
    const cita = await cargarCita(mock.client, 'c1')

    assert.ok(cita)
    assert.equal(cita.servicio_nombre, 'Cirugía')
  })

  it('devuelve null cuando la cita no existe', async () => {
    const mock = crearSupabaseMock({ cita: null })
    const cita = await cargarCita(mock.client, 'no-existe')

    assert.equal(cita, null)
  })
})
