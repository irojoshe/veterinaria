/**
 * T8 — Prueba AISLADA de Resend (Fase 3).
 *
 * Un único correo real por la MISMA vía de producción
 * (`crearProveedorResend` → SDK `resend`), pero dirigido exclusivamente a
 * `onboarding@resend.dev` (bandja de prueba de Resend): jamás a clientes.
 * `EMAIL_SEND_ENABLED` no interviene — este script no pasa por el worker.
 *
 * Uso (desde la raíz del repo):
 *   npx tsc -p tsconfig.test.json
 *   node --env-file=.env.local .test-dist/tests/aislada/envio-resend.js
 *
 * Sale con 0 si el proveedor aceptó (ok:true) y con 1 en cualquier fallo.
 * Nunca imprime la API key: sólo el `ResultadoEnvio` clasificado.
 */
import { randomUUID } from 'node:crypto'
import { crearProveedorResend } from '../../src/lib/email/providers/resend'

/** Único destinatario permitido: la bandeja de prueba de Resend. */
const DESTINO = 'onboarding@resend.dev'

async function main(): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()

  if (!apiKey || !from) {
    console.error('Faltan RESEND_API_KEY o EMAIL_FROM en .env.local.')
    process.exit(1)
  }

  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || null
  const proveedor = crearProveedorResend(apiKey, from, replyTo)

  const resultado = await proveedor.enviar({
    para: DESTINO,
    asunto: 'HuellaVet — prueba aislada Fase 3 (T8)',
    texto: 'Prueba aislada de conectividad con Resend. No es un correo de producción.',
    html: '<p>Prueba aislada de conectividad con Resend. No es un correo de producción.</p>',
    idempotencia: randomUUID(),
  })

  console.log(JSON.stringify(resultado, null, 2))
  process.exit(resultado.ok ? 0 : 1)
}

void main()
