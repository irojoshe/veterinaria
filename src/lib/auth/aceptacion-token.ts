import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

const ENTORNO = 'CITA_ACEPTACION_SECRET'
export const TOKEN_ACEPTACION_REGEX = /^[0-9a-f]{64}$/

function secreto(): string {
  const valor = process.env[ENTORNO]
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${ENTORNO} en el servidor.`)
  }
  return valor
}

/**
 * Cadena canónica firmada: id de la cita + propuesta vigente.
 * Si la propuesta cambia, el token deja de coincidir.
 */
function carga(id: string, fechaPropuesta: string, horaPropuesta: string): string {
  return `${id}|${fechaPropuesta}|${horaPropuesta}`
}

export function firmarAceptacion(
  id: string,
  fechaPropuesta: string,
  horaPropuesta: string,
): string {
  return createHmac('sha256', secreto())
    .update(carga(id, fechaPropuesta, horaPropuesta))
    .digest('hex')
}

/** Comparación en tiempo constante contra la propuesta vigente de la cita. */
export function verificarAceptacion(
  id: string,
  fechaPropuesta: string,
  horaPropuesta: string,
  token: string,
): boolean {
  const bruto = String(token ?? '').trim().toLowerCase()
  if (!TOKEN_ACEPTACION_REGEX.test(bruto)) return false

  const esperado = Buffer.from(firmarAceptacion(id, fechaPropuesta, horaPropuesta), 'hex')
  const recibido = Buffer.from(bruto, 'hex')

  if (esperado.length !== recibido.length || recibido.length === 0) return false
  return timingSafeEqual(esperado, recibido)
}
