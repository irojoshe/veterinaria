import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Notificacion } from '@/lib/types'

const NOTIFICATION_COLUMNS =
  'id,cita_id,tipo,destinatario_email,estado,error,created_at,sent_at,citas(mascota_nombre,propietario_nombre)'

type NotificacionRow = Omit<Notificacion, 'citas'> & {
  citas: { mascota_nombre: string; propietario_nombre: string } | null
}

export async function getNotificaciones(): Promise<Notificacion[]> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('notificaciones')
      .select(NOTIFICATION_COLUMNS)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[notificaciones] getNotificaciones:', error.message)
      return []
    }

    return ((data ?? []) as unknown as NotificacionRow[]).map((row) => ({
      ...row,
      citas: row.citas ?? undefined,
    }))
  } catch (error) {
    console.error('[notificaciones] getNotificaciones:', error)
    return []
  }
}

export interface ConteosNotificaciones {
  total: number
  /** Clave: estado normalizado (trim + minúsculas). Valor: cantidad. */
  por_estado: Record<string, number>
}

/**
 * Conteo ligero por estado para la página de Estados de operación.
 * Una sola query lineal sobre la columna `estado` (sin SELECT *).
 */
export async function getNotificacionesConteos(): Promise<ConteosNotificaciones> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.from('notificaciones').select('estado')

    if (error) {
      console.error('[notificaciones] getNotificacionesConteos:', error.message)
      return { total: 0, por_estado: {} }
    }

    const rows = (data ?? []) as { estado: string }[]
    const por_estado: Record<string, number> = {}

    for (const row of rows) {
      const key = row.estado.trim().toLowerCase() || 'sin_estado'
      por_estado[key] = (por_estado[key] ?? 0) + 1
    }

    return { total: rows.length, por_estado }
  } catch (error) {
    console.error('[notificaciones] getNotificacionesConteos:', error)
    return { total: 0, por_estado: {} }
  }
}
