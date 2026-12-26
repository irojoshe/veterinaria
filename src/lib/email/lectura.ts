import type { SupabaseClient } from '../supabase/node.ts'
import { CITA_COLUMNAS_CORREO, type CitaCorreo } from './contract.ts'

/**
 * Lectura de una `citas` por id, con las columnas exactas que necesita el
 * correo. Sin `SELECT *` y sin crear el cliente dentro: el worker sólo
 * instancia `createSupabaseNodeClient()` una vez.
 *
 * C1: la columna real es `servicio_nombre_snapshot`; se expone como
 * `servicio_nombre` (lo que consumen las plantillas) para que el servicio
 * no aparezca siempre como "consulta" por defecto.
 */
export async function cargarCita(
  supabase: SupabaseClient,
  id: string,
  columnas: string = CITA_COLUMNAS_CORREO,
): Promise<CitaCorreo | null> {
  const { data, error } = await supabase.from('citas').select(columnas).eq('id', id).maybeSingle()

  if (error) throw new Error(`No se pudo leer la cita ${id}: ${error.message}`)
  if (!data) return null

  const fila = data as unknown as Record<string, unknown>
  const servicio =
    (typeof fila.servicio_nombre === 'string' && fila.servicio_nombre) ||
    (typeof fila.servicio_nombre_snapshot === 'string' && fila.servicio_nombre_snapshot) ||
    null

  return { ...fila, servicio_nombre: servicio } as unknown as CitaCorreo
}
