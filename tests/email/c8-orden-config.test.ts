import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { limpiarEntorno, restaurarEntorno } from '../helpers/entorno'
import { crearSupabaseMock } from '../helpers/supabase-mock'

afterEach(restaurarEntorno)

describe('C8 — la configuración se valida ANTES de consultar Supabase', () => {
  it('config inválida: bloqueado con CERO queries a la base', async () => {
    limpiarEntorno()
    process.env.EMAIL_SEND_ENABLED = 'true'
    // Todo lo demás (RESEND_API_KEY, EMAIL_FROM, …) falta a propósito.

    const mock = crearSupabaseMock()
    const informe = await procesarNotificaciones({ supabase: mock.client })

    assert.equal(informe.modo, 'bloqueado')
    assert.equal(informe.pendientes, 0)
    assert.equal(mock.registros.length, 0)
    assert.equal(mock.updates.length, 0)
    assert.ok(informe.motivos.some((m) => m.includes('Falta RESEND_API_KEY')))
    assert.ok(informe.motivos.some((m) => m.includes('EMAIL_FROM')))
  })
})
