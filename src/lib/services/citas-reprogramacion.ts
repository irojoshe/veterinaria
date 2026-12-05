import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { EstadoResultado } from '@/lib/services/citas'

interface ResultadoRpc {
  ok?: boolean
  code?: string
}

/**
 * Mensajes conservados de la implementación anterior (UPDATE directo) para que
 * el panel no cambie de texto. `INVALID_DATA` e `INVALID_EMAIL` son códigos
 * nuevos de la RPC.
 */
const MENSAJES: Record<string, string> = {
  NOT_FOUND: 'La cita no existe o ya fue eliminada.',
  INVALID_STATE: 'Solo se puede reprogramar una cita en estado pendiente.',
  INVALID_DATA: 'Los datos de la propuesta no son válidos.',
  INVALID_EMAIL: 'Esta cita no tiene un correo válido para avisar al propietario.',
  SLOT_CONFLICT: 'Ese horario ya está ocupado por una cita confirmada.',
}

/**
 * Fase 6 — única reprogramación formal de una cita pendiente.
 *
 * La operación vive entera en la RPC `admin_reprogramar_cita`: permiso
 * administrativo, bloqueo global `(74122001, 1)`, `FOR UPDATE`, disponibilidad
 * preventiva, escritura de la propuesta y registro de la notificación
 * `modificacion` ocurren en la MISMA transacción. Aquí no hay UPDATE
 * alternativo ni inserción de notificaciones desde TypeScript: si la RPC
 * falla, no se reintenta por otra vía.
 *
 * Se usa el cliente de SESIÓN a propósito. La RPC es `security definer` y
 * llama a `_cita_es_admin()`, que depende de `auth.uid()`; con `service_role`
 * no hay usuario autenticado y la llamada recibiría 42501. La comprobación de
 * administrador del Server Action sigue siendo la primera barrera.
 *
 * El enlace HMAC NO viaja aquí: se genera después, al procesar el correo.
 */
export async function reprogramarCita(
  id: string,
  fecha: string,
  hora: string,
): Promise<EstadoResultado> {
  const supabase = await createSupabaseServerClient()

  const { data, error } = await supabase.rpc('admin_reprogramar_cita', {
    p_cita_id: id,
    p_fecha: fecha,
    p_hora: hora,
  })

  if (error) {
    if (error.code === '42501' || /autoriz|permiso|permission/i.test(error.message)) {
      return { success: false, error: 'Tu cuenta no tiene permisos de administrador.' }
    }
    console.error('[citas] admin_reprogramar_cita:', error.message)
    return { success: false, error: 'No se pudo reprogramar la cita.' }
  }

  const resultado = (data ?? null) as ResultadoRpc | null
  if (!resultado || typeof resultado !== 'object') {
    console.error('[citas] admin_reprogramar_cita: respuesta no interpretable')
    return { success: false, error: 'No se pudo reprogramar la cita.' }
  }

  // Éxito estricto: sólo `ok === true` Y `code === 'PROPOSED'`.
  if (resultado.ok === true && resultado.code === 'PROPOSED') return { success: true }

  const code = typeof resultado.code === 'string' ? resultado.code : ''
  console.error('[citas] admin_reprogramar_cita:', code || 'sin code')
  return { success: false, error: MENSAJES[code] ?? 'No se pudo reprogramar la cita.' }
}
