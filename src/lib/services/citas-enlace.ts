import { firmarAceptacion } from '@/lib/auth/aceptacion-token'
import { createSupabaseAdminClient } from '@/lib/supabase/server'
import { normalizeCitaStatus } from '@/lib/services/citas'
import { origenDelSitio } from '@/lib/site-url'

export interface EnlaceAceptacion {
  url?: string
  error?: string
}

const ERROR = 'No se pudo generar el enlace. Inténtalo de nuevo.'

/**
 * Fase 6 — el origen sale de `SITE_URL`, nunca de `x-forwarded-host`.
 * Sin una URL base explícita y válida no se construye el enlace: se devuelve
 * error en vez de adivinar el dominio.
 */
export async function construirEnlaceAceptacion(id: string): Promise<EnlaceAceptacion> {
  const origen = origenDelSitio()
  if (!origen) {
    return { error: 'El servidor no tiene configurada la variable SITE_URL.' }
  }

  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase
    .from('citas')
    .select('estado, fecha_propuesta, hora_propuesta')
    .eq('id', id)
    .maybeSingle()

  if (error) {
    console.error('[citas] construirEnlaceAceptacion:', error.message)
    return { error: ERROR }
  }

  if (!data) return { error: 'No existe ninguna cita con ese identificador.' }

  const estado = normalizeCitaStatus(String(data.estado))
  const fecha = data.fecha_propuesta ? String(data.fecha_propuesta) : ''
  const hora = data.hora_propuesta ? String(data.hora_propuesta) : ''

  if (estado !== 'reprogramada') {
    return { error: 'Sólo hay enlace para una cita reprogramada.' }
  }

  if (!fecha || !hora) {
    return { error: 'Esta cita no tiene ninguna propuesta pendiente de aceptación.' }
  }

  const token = firmarAceptacion(id, fecha, hora)
  return { url: `${origen}/cita/aceptar?id=${encodeURIComponent(id)}&t=${token}` }
}
