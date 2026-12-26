import { z } from 'zod'
import type { ResultadoLectura } from './contract.ts'

/**
 * Validación Zod del campo `payload` de `notificaciones`.
 *
 * Todos los campos son opcionales a propósito: los registros legados tienen
 * `payload: {}` y aun así deben renderizarse usando la fila de `citas`. Lo
 * que sí se rechaza es un tipo incorrecto (`fecha: 123`), que sería corrupción
 * real y no una ausencia.
 *
 * Tras validar, los valores se usan como respaldo cuando la columna
 * equivalente de `citas` viene vacía (por ejemplo `servicio_nombre_snapshot`
 * en las citas antiguas). Así la validación no es decorativa.
 */

const payloadNotificacionSchema = z.object({
  fecha: z.string().nullish(),
  hora: z.string().nullish(),
  mascota_nombre: z.string().nullish(),
  mascota_especie: z.string().nullish(),
  servicio_nombre: z.string().nullish(),
  propietario_nombre: z.string().nullish(),
})

export type PayloadNotificacion = z.infer<typeof payloadNotificacionSchema>

export const PAYLOAD_VACIO: PayloadNotificacion = {}

export function leerPayload(bruto: unknown): ResultadoLectura<PayloadNotificacion> {
  if (bruto === null || bruto === undefined) return { ok: true, valor: PAYLOAD_VACIO }

  const resultado = payloadNotificacionSchema.safeParse(bruto)
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`)
      .slice(0, 3)
      .join('; ')
    return { ok: false, codigo: 'PAYLOAD_INVALIDO', mensaje: `payload inválido → ${detalle}` }
  }

  return { ok: true, valor: resultado.data }
}
