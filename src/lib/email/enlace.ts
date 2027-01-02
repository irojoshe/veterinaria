import { firmarAceptacion } from '../auth/aceptacion-token.ts'
import { origenDelSitio } from '../site-url.ts'
import type { CitaCorreo } from './contract.ts'

/**
 * Resultado de la construcción del enlace (C9): distingue un problema de
 * configuración (secreto o `SITE_URL` ausentes — recuperable al desplegar)
 * de una propuesta que ya no existe (estado de la cita — permanente).
 */
export type ResultadoEnlace =
  | { ok: true; url: string }
  | { ok: false; codigo: 'PROPUESTA_NO_DISPONIBLE' | 'CONFIG_INCOMPLETA'; mensaje: string }

/**
 * Enlace de aceptación construido en el WORKER, nunca en la RPC.
 *
 * Es el gemelo node-safe de `src/lib/services/citas-enlace.ts`: aquí no se
 * importa `@/lib/supabase/server` ni `@/lib/services/citas`, porque ambos
 * arrastran `next/headers` y no pueden entrar en los handlers fuera de Next
 * (route de Vercel y Edge Function).
 */
export function construirEnlaceAceptacion(cita: CitaCorreo): ResultadoEnlace {
  if (cita.estado !== 'reprogramada') {
    return {
      ok: false,
      codigo: 'PROPUESTA_NO_DISPONIBLE',
      mensaje: 'La cita ya no está reprogramada: no se envía el enlace.',
    }
  }
  if (!cita.fecha_propuesta || !cita.hora_propuesta) {
    return {
      ok: false,
      codigo: 'PROPUESTA_NO_DISPONIBLE',
      mensaje: 'La propuesta ya no está disponible: no se envía el enlace.',
    }
  }

  const origen = origenDelSitio()
  if (!origen) {
    return {
      ok: false,
      codigo: 'CONFIG_INCOMPLETA',
      mensaje: 'Falta SITE_URL o no es una URL absoluta válida: no se construye el enlace.',
    }
  }

  try {
    const token = firmarAceptacion(cita.id, cita.fecha_propuesta, cita.hora_propuesta)
    return { ok: true, url: `${origen}/cita/aceptar?id=${encodeURIComponent(cita.id)}&t=${token}` }
  } catch (error) {
    const msg = (error instanceof Error ? error.message : String(error)).slice(0, 200)
    return { ok: false, codigo: 'CONFIG_INCOMPLETA', mensaje: `No se pudo firmar el enlace: ${msg}` }
  }
}
