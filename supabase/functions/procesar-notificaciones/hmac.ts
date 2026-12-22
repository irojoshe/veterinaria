/** Contrato HMAC entre el trigger pg_net / pg_cron y la Edge Function.
 * Lógica pura con WebCrypto: sin dependencias de Deno ni de la base. */

export const VENTANA_MS = 300_000

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Verificacion =
  | { ok: true; notificationId: string; ts: number; mode: string }
  | { ok: false; motivo: string }

/** Cadena firmada: el `mode` queda cubierto para impedir reutilizar un
 * token de un modo en otro (replay cruzado). */
export function cadenaFirma(notificationId: string, ts: number, mode: string): string {
  return `${notificationId}:${ts}:${mode}`
}

export async function firmarDespertar(
  notificationId: string,
  ts: number,
  mode: string,
  secreto: string,
): Promise<string> {
  const clave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = await crypto.subtle.sign(
    'HMAC',
    clave,
    new TextEncoder().encode(cadenaFirma(notificationId, ts, mode)),
  )
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function compararConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let dif = 0
  for (let i = 0; i < a.length; i += 1) dif |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return dif === 0
}

/** Valida estructura, ventana ±300 s y firma. Cualquier fallo es rechazo. */
export async function verificarDespertar(
  cuerpo: unknown,
  secreto: string,
  ahoraMs = Date.now(),
): Promise<Verificacion> {
  if (typeof cuerpo !== 'object' || cuerpo === null) {
    return { ok: false, motivo: 'cuerpo no es un objeto' }
  }
  const { notification_id: id, ts, mode, firma } = cuerpo as Record<string, unknown>
  if (typeof id !== 'string' || !UUID_RE.test(id)) {
    return { ok: false, motivo: 'notification_id inválido' }
  }
  if (typeof ts !== 'number' || !Number.isFinite(ts)) return { ok: false, motivo: 'ts inválido' }
  if (typeof mode !== 'string' || mode === '') return { ok: false, motivo: 'mode inválido' }
  if (typeof firma !== 'string' || firma === '') return { ok: false, motivo: 'firma ausente' }
  if (Math.abs(ahoraMs - ts) > VENTANA_MS) return { ok: false, motivo: 'ts fuera de ventana' }
  const esperada = await firmarDespertar(id, ts, mode, secreto)
  if (!compararConstante(esperada, firma)) return { ok: false, motivo: 'firma no coincide' }
  return { ok: true, notificationId: id, ts, mode }
}
