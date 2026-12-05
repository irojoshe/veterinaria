import type { SupabaseClient } from '../supabase/node'
import { CITA_COLUMNAS_CORREO, type CitaCorreo } from './contract'

/**
 * Lectura de una `citas` por id, con las columnas exactas que necesita el
 * correo. Sin `SELECT *` y sin crear el cliente dentro: el worker sólo
 * instancia `createSupabaseNodeClient()` una vez.
 */
export async function cargarCita(
  supabase: SupabaseClient,
  id: string,
  columnas: string = CITA_COLUMNAS_CORREO,
): Promise<CitaCorreo | null> {
  const { data, error } = await supabase.from('citas').select(columnas).eq('id', id).maybeSingle()

  if (error) throw new Error(`No se pudo leer la cita ${id}: ${error.message}`)
  return data ? (data as unknown as CitaCorreo) : null
}
