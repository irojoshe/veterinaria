import { createHash } from 'node:crypto'

/** Prefijo global de las claves de suscripción en Cloudflare KV. */
export const PREFIJO_SUB = 'sub'

/**
 * Clave KV de una suscripción: `sub:<admin>:<hash sha256 del endpoint>`.
 * El hash estable hace que la clave sea determinística por dispositivo y
 * evita usar el endpoint completo como nombre (tamaño y caracteres raros).
 */
export function claveSuscripcion(adminId: string, endpoint: string): string {
  const hash = createHash('sha256').update(endpoint).digest('hex').slice(0, 32)
  return `${PREFIJO_SUB}:${adminId}:${hash}`
}

/** Prefijo de listado de las suscripciones de un administrador. */
export function prefijoAdmin(adminId: string): string {
  return `${PREFIJO_SUB}:${adminId}:`
}
