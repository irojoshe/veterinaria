import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { leerConfigEmail } from '../../src/lib/email/config'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { prepararCorreo } from '../../src/lib/email/preparar'
import {
  entornoSimulacion,
  limpiarEntorno,
  restaurarEntorno,
} from '../helpers/entorno'
import { citaMapeada, filaNotificacion } from '../helpers/fixtures'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

function filaModificacion(): ReturnType<typeof filaNotificacion> {
  return filaNotificacion({ tipo: 'modificacion', event_key: 'cita:c1:modificacion' })
}

describe('C9 — avisos de configuración y enlace discriminado', () => {
  it('simulación con secretos faltantes: ok con avisos, sin bloquear', () => {
    limpiarEntorno()
    process.env.EMAIL_SEND_ENABLED = 'false'

    const resultado = leerConfigEmail()

    assert.equal(resultado.ok, true)
    if (resultado.ok) {
      assert.ok(resultado.avisos.some((a) => a.includes('Falta RESEND_API_KEY')))
      assert.ok(resultado.avisos.some((a) => a.includes('Falta EMAIL_SEND_AFTER')))
    }
  })

  it('envío con secretos faltantes: ok=false con motivos', () => {
    limpiarEntorno()
    process.env.EMAIL_SEND_ENABLED = 'true'

    const resultado = leerConfigEmail()

    assert.equal(resultado.ok, false)
    if (!resultado.ok) {
      assert.ok(resultado.motivos.some((m) => m.includes('Falta RESEND_API_KEY')))
    }
  })

  it('el dispatcher vuelca los avisos en el informe de simulación', async () => {
    limpiarEntorno()
    process.env.EMAIL_SEND_ENABLED = 'false'

    const mock = crearSupabaseMock()
    const informe = await procesarNotificaciones({ supabase: mock.client })

    assert.equal(informe.modo, 'simulacion')
    assert.ok(informe.motivos.some((m) => m.includes('Falta RESEND_API_KEY')))
    assert.equal(mock.updates.length, 0)
  })

  it('modificación sin cita reprogramada: PROPUESTA_NO_DISPONIBLE', () => {
    entornoSimulacion()
    const cita = citaMapeada({ estado: 'confirmada' })

    const resultado = prepararCorreo(filaModificacion(), cita)

    assert.equal(resultado.ok, false)
    if (!resultado.ok) assert.equal(resultado.codigo, 'PROPUESTA_NO_DISPONIBLE')
  })

  it('modificación reprogramada sin propuesta: PROPUESTA_NO_DISPONIBLE', () => {
    entornoSimulacion()
    const cita = citaMapeada({ estado: 'reprogramada', fecha_propuesta: null, hora_propuesta: null })

    const resultado = prepararCorreo(filaModificacion(), cita)

    assert.equal(resultado.ok, false)
    if (!resultado.ok) assert.equal(resultado.codigo, 'PROPUESTA_NO_DISPONIBLE')
  })

  it('modificación con propuesta pero sin SITE_URL: CONFIG_INCOMPLETA', () => {
    entornoSimulacion()
    delete process.env.SITE_URL
    const cita = citaMapeada({
      estado: 'reprogramada',
      fecha_propuesta: '2026-12-15',
      hora_propuesta: '11:00',
    })

    const resultado = prepararCorreo(filaModificacion(), cita)

    assert.equal(resultado.ok, false)
    if (!resultado.ok) assert.equal(resultado.codigo, 'CONFIG_INCOMPLETA')
  })

  it('modificación completa: ok con el enlace firmado', () => {
    entornoSimulacion()
    const cita = citaMapeada({
      estado: 'reprogramada',
      fecha_propuesta: '2026-12-15',
      hora_propuesta: '11:00',
    })

    const resultado = prepararCorreo(filaModificacion(), cita)

    assert.equal(resultado.ok, true)
    if (resultado.ok) {
      assert.ok(resultado.valor.html.includes('/cita/aceptar'))
      assert.equal(resultado.valor.idempotencia, 'cita:c1:modificacion')
    }
  })
})
