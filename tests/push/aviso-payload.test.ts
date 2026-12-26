import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crearPayloadAviso } from '../../src/lib/push/aviso'

/**
 * Fase 5 §2: el contenido de la notificación Push debe ser exactamente
 * título/mensaje/url del plan, sin datos personales.
 */
test('payload del aviso: texto exacto del plan Fase 5', () => {
  const payload = crearPayloadAviso()
  assert.equal(payload.titulo, 'Nueva solicitud de cita')
  assert.equal(payload.cuerpo, 'Tienes una nueva solicitud pendiente de revisar.')
  assert.equal(payload.url, '/admin/citas')
})

test('payload del aviso: sin claves de datos personales', () => {
  const payload = crearPayloadAviso() as Record<string, unknown>
  const claves = Object.keys(payload)
  assert.deepEqual(claves.sort(), ['cuerpo', 'titulo', 'url'])
  const prohibidas = [
    'nombre',
    'email',
    'telefono',
    'propietario',
    'mascota',
    'motivo',
    'fecha',
    'hora',
    'especie',
    'clinica',
    'historia',
  ]
  for (const clave of claves) {
    assert.ok(
      !prohibidas.some((p) => clave.toLowerCase().includes(p)),
      `clave prohibida en payload: ${clave}`,
    )
  }
  const serializado = JSON.stringify(payload).toLowerCase()
  for (const termino of ['@', 'tel', 'mailto']) {
    assert.ok(!serializado.includes(termino), `payload no debe contener ${termino}`)
  }
})
