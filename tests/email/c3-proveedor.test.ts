import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { leerConfigEmail } from '../../src/lib/email/config'
import { crearProveedor } from '../../src/lib/email/providers'
import { entornoEnvio, restaurarEntorno } from '../helpers/entorno'

afterEach(restaurarEntorno)

function configValido() {
  entornoEnvio()
  const resultado = leerConfigEmail()
  if (!resultado.ok) throw new Error('se esperaba una config válida para la prueba')
  return resultado.config
}

describe('C3 — registry de proveedores', () => {
  it('crearProveedor devuelve un proveedor para resend', () => {
    const proveedor = crearProveedor(configValido())

    assert.equal(typeof proveedor.enviar, 'function')
  })

  it('crearProveedor lanza para un proveedor fuera del registro', () => {
    const config = { ...configValido(), proveedor: 'sendgrid' }

    assert.throws(() => crearProveedor(config), /no soportado/)
  })
})
