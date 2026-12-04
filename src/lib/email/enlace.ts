import { firmarAceptacion } from '../auth/aceptacion-token'
import { origenDelSitio } from '../site-url'
import type { CitaCorreo } from './contract'

/**
 * Enlace de aceptación construido en el WORKER, nunca en la RPC.
 *
 * Es el gemelo node-safe de `src/lib/services/citas-enlace.ts`: aquí no se
 * importa `@/lib/supabase/server` ni `@/lib/services/citas`, porque ambos
 * arrastran `next/headers` y no pueden entrar en Netlify Functions.
 *
 * Devuelve `null` cuando no hay propuesta vigente (la cita ya no está
 * `reprogramada`, no tiene fecha/hora propuestas, o falta `SITE_URL`): el
 * caller decide si eso es un error permanente.
 */
export function construirEnlaceAceptacion(cita: CitaCorreo): string | null {
  if (cita.estado !== 'reprogramada') return null
  if (!cita.fecha_propuesta || !cita.hora_propuesta) return null

  const origen = origenDelSitio()
  if (!origen) return null

  try {
    const token = firmarAceptacion(cita.id, cita.fecha_propuesta, cita.hora_propuesta)
    return `${origen}/cita/aceptar?id=${encodeURIComponent(cita.id)}&t=${token}`
  } catch {
    return null
  }
}
