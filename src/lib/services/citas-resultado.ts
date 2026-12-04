import { verificarAceptacion } from '@/lib/auth/aceptacion-token'
import { createSupabaseAdminClient } from '@/lib/supabase/server'
import type { EstadoCita } from '@/lib/types'

const COLUMNAS = 'id, estado, fecha, hora, mascota_nombre'

export const MENSAJE_ENLACE_FALSO =
  'Este enlace no es válido o ya no está vigente.'

export interface CitaResultado {
  fecha: string
  hora: string
  mascota_nombre: string
  estado: EstadoCita
}

export type LecturaResultado =
  | { ok: true; codigo: 'ok'; cita: CitaResultado }
  | { ok: false; codigo: 'invalido' | 'error'; error: string }

/**
 * Fase 6 — pantalla de resultado del Post/Redirect/Get de la aceptación.
 *
 * ORDEN OBLIGATORIO: primero el HMAC y sólo DESPUÉS se lee la cita. Sin un
 * token válido no se emite ninguna consulta, así que una URL fabricada
 * (`?r=ok&ref=ABCDEF12`) ni recupera datos personales ni puede pintar un
 * éxito falso. No hay segunda primitiva HMAC: se reutiliza tal cual
 * `verificarAceptacion`.
 *
 * Además exige dos hechos reales del servidor:
 *   1. la cita está `confirmada`, y
 *   2. su fecha y hora definitivas coinciden exactamente con la propuesta
 *      que se firmó (al aceptar, la RPC copia la propuesta a fecha/hora).
 *
 * GET puro: no muta nada.
 */
export async function leerCitaResultado(
  id: string,
  token: string,
  fechaPropuesta: string,
  horaPropuesta: string,
): Promise<LecturaResultado> {
  if (!verificarAceptacion(id, fechaPropuesta, horaPropuesta, token)) {
    return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_FALSO }
  }

  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase
    .from('citas')
    .select(COLUMNAS)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    console.error('[citas] leerCitaResultado:', error.message)
    return { ok: false, codigo: 'error', error: 'No se pudo leer la cita.' }
  }

  if (!data) return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_FALSO }

  const estado = String(data.estado)
  const fecha = String(data.fecha)
  const hora = String(data.hora)

  if (estado !== 'confirmada') return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_FALSO }
  if (fecha !== fechaPropuesta || hora !== horaPropuesta) {
    return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_FALSO }
  }

  return {
    ok: true,
    codigo: 'ok',
    cita: { fecha, hora, mascota_nombre: String(data.mascota_nombre), estado: 'confirmada' },
  }
}
