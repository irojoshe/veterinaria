import { createSupabaseAdminClient } from '@/lib/supabase/server'
import {
  DURACION_POR_DEFECTO,
  MENSAJE_ENLACE_INVALIDO,
  MENSAJE_INVALID_DATA,
  MENSAJE_OCUPADO,
  leerCitaAceptacion,
  type CitaAceptacion,
  type CodigoAceptacion,
} from '@/lib/services/citas-aceptacion'

interface ResultadoRpc {
  ok?: boolean
  code?: string
}

/**
 * Comprobación de disponibilidad previa al render (sólo lectura).
 * Devuelve `null` cuando no se pudo consultar: en ese caso la página no
 * bloquea el botón, porque la comprobación definitiva vive dentro de la
 * RPC `aceptar_reprogramacion`.
 */
export async function horarioPropuestoOcupado(cita: CitaAceptacion): Promise<boolean | null> {
  if (!cita.fecha_propuesta || !cita.hora_propuesta) return null

  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase.rpc('_cita_tiene_solapamiento', {
    p_cita_id: cita.id,
    p_fecha: cita.fecha_propuesta,
    p_hora: cita.hora_propuesta,
    p_duracion: cita.duracion_minutos_snapshot ?? DURACION_POR_DEFECTO,
  })

  if (error) {
    console.error('[citas] horarioPropuestoOcupado:', error.message)
    return null
  }

  return data === true
}

export interface ResultadoAceptacion {
  codigo: CodigoAceptacion
  error?: string
  /** Propuesta firmada. Sólo se devuelven en el éxito, para el redirect. */
  fecha?: string
  hora?: string
}

/**
 * Aceptación de la propuesta. Estado + propuesta vigente + solapamiento +
 * UPDATE se resuelven de forma atómica dentro de la RPC, que aplica la
 * misma lógica de disponibilidad que el resto del módulo.
 */
export async function aceptarReprogramacion(
  id: string,
  token: string,
): Promise<ResultadoAceptacion> {
  const lectura = await leerCitaAceptacion(id, token)
  if (!lectura.ok) return { codigo: lectura.codigo, error: lectura.error }

  const { cita } = lectura
  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase.rpc('aceptar_reprogramacion', {
    p_cita_id: cita.id,
    p_fecha: cita.fecha_propuesta,
    p_hora: cita.hora_propuesta,
  })

  if (error) {
    console.error('[citas] aceptarReprogramacion:', error.message)
    return { codigo: 'error', error: 'No se pudo aceptar la propuesta. Inténtalo de nuevo.' }
  }

  const resultado = (data ?? {}) as ResultadoRpc

  // ACCEPTED: lo único que manda es `ok`. El texto del código no se interpreta.
  // Se devuelven fecha y hora de la propuesta firmada para que el redirect
  // permita revalidar el HMAC en la pantalla de resultado.
  if (resultado.ok === true) {
    return {
      codigo: 'ok',
      fecha: String(cita.fecha_propuesta ?? ''),
      hora: String(cita.hora_propuesta ?? ''),
    }
  }

  const code = resultado.code ?? ''

  // SLOT_TAKEN: el hueco se ocupó entre la lectura y la aceptación.
  if (code === 'SLOT_TAKEN') return { codigo: 'ocupado', error: MENSAJE_OCUPADO }

  // Propuesta caducada o la cita ya no está reprogramada: en ese caso
  // el enlace dejó de servir.
  if (code === 'STALE_PROPOSAL' || code === 'INVALID_STATE' || code === 'NOT_FOUND') {
    return { codigo: 'invalido', error: MENSAJE_ENLACE_INVALIDO }
  }

  // INVALID_DATA: datos de la petición rechazados. Mensaje genérico,
  // sin exponer qué campo falló ni ningún detalle interno.
  if (code === 'INVALID_DATA') return { codigo: 'invalida', error: MENSAJE_INVALID_DATA }

  // Respuesta desconocida, vacía o mal formada: fallo controlado, sin
  // afirmar que la propuesta no exista.
  return { codigo: 'error', error: 'No se pudo aceptar la propuesta. Inténtalo de nuevo.' }
}
