import * as webpush from 'web-push'

let vapidListo = false

function prepararVapid(): void {
  if (vapidListo) return
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT
  if (!publicKey || !privateKey || !subject) {
    throw new Error(
      'Faltan variables VAPID (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT).',
    )
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)
  vapidListo = true
}

export type ResultadoEnvio = 'enviado' | 'simulado' | 'reintentar' | 'borrar' | 'error'

export interface SuscripcionPush {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

/**
 * Envía una notificación Push a un dispositivo. Best-effort: NUNCA lanza.
 *
 * - Gate `PUSH_SEND_ENABLED`: si no es `true`, devuelve `simulado` sin
 *   tocar web-push (los tests de simulación no generan red).
 * - 404/410 del servicio Push → `borrar`: la suscripción ya no sirve.
 * - 429/5xx → `reintentar`; el resto de errores → `error`.
 * - Nunca registra el endpoint ni las claves en logs.
 */
export async function enviarPush(
  suscripcion: SuscripcionPush,
  payload: Record<string, unknown>,
): Promise<ResultadoEnvio> {
  if (process.env.PUSH_SEND_ENABLED !== 'true') return 'simulado'
  try {
    prepararVapid()
    await webpush.sendNotification(suscripcion, JSON.stringify(payload))
    return 'enviado'
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    if (status === 404 || status === 410) return 'borrar'
    console.error('[push] fallo de envío:', status ?? (err instanceof Error ? err.message : String(err)))
    if (status === 429 || (status !== undefined && status >= 500)) return 'reintentar'
    return 'error'
  }
}
