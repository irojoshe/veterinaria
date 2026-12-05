'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { transicionarEstadoCita } from '@/lib/services/citas-estado'
import { construirEnlaceAceptacion } from '@/lib/services/citas-enlace'
import { reprogramarCita as ejecutarReprogramacion } from '@/lib/services/citas-reprogramacion'
import {
  ESTADOS_DESTINO_CITA,
  normalizarHora,
  reprogramarSchema,
} from '@/lib/validations/cita'

const schema = z.object({
  id: z.string().uuid('ID de cita inválido.'),
  estado: z.enum(ESTADOS_DESTINO_CITA),
})

export interface ActionResult {
  success: boolean
  error?: string
  url?: string
}

const idSchema = z.string().uuid('ID de cita inválido.')

/**
 * La sesión del panel fija `role: 'admin'` sin consultar la tabla `admins`,
 * así que aquí se comprueba de verdad contra la base de datos.
 */
async function errorDePermiso(): Promise<string | null> {
  const session = await getSession()
  if (!session) return 'Tu sesión expiró. Inicia sesión nuevamente para continuar.'

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('admins')
    .select('user_id')
    .eq('user_id', session.userId)
    .maybeSingle()

  if (error) {
    console.error('[citas] verificar admin:', error.message)
    return 'No se pudo verificar tu permiso de administrador. Inténtalo de nuevo.'
  }

  if (!data) return 'Tu cuenta no tiene permisos de administrador.'
  return null
}

function refrescar(): void {
  revalidatePath('/admin/citas')
  revalidatePath('/admin/clientes')
  revalidatePath('/admin')
}

export async function cambiarEstadoCita(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const permiso = await errorDePermiso()
  if (permiso) return { success: false, error: permiso }

  const parsed = schema.safeParse({
    id: formData.get('id'),
    estado: formData.get('estado'),
  })

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
    }
  }

  const result = await transicionarEstadoCita(parsed.data.id, parsed.data.estado)

  if (!result.success) {
    return {
      success: false,
      error: result.error ?? 'No se pudo actualizar el estado de la cita.',
    }
  }

  refrescar()
  return { success: true }
}

/** Fase 3 — única reprogramación formal de una cita pendiente. */
export async function reprogramarCitaAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const permiso = await errorDePermiso()
  if (permiso) return { success: false, error: permiso }

  const parsed = reprogramarSchema.safeParse({
    id: formData.get('id'),
    fecha: formData.get('fecha'),
    hora: formData.get('hora'),
  })

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
    }
  }

  const result = await ejecutarReprogramacion(
    parsed.data.id,
    parsed.data.fecha,
    normalizarHora(parsed.data.hora),
  )

  if (!result.success) {
    return { success: false, error: result.error ?? 'No se pudo reprogramar la cita.' }
  }

  refrescar()
  return { success: true }
}

/** Fase 4 — enlace firmado que el cliente usa para aceptar la propuesta. */
export async function obtenerEnlaceAceptacion(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const permiso = await errorDePermiso()
  if (permiso) return { success: false, error: permiso }

  const parsed = idSchema.safeParse(formData.get('id'))
  if (!parsed.success) return { success: false, error: 'Datos inválidos.' }

  const resultado = await construirEnlaceAceptacion(parsed.data)

  if (!resultado.url) {
    return { success: false, error: resultado.error ?? 'No se pudo generar el enlace.' }
  }

  return { success: true, url: resultado.url }
}
