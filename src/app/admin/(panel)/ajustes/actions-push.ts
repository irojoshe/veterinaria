'use server'

import { z } from 'zod'
import { getSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { eliminarSuscripcion, guardarSuscripcion } from '@/lib/push/suscripciones'
import type { SuscripcionPush } from '@/lib/push/envio'

const suscripcionSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
})

const endpointSchema = z.object({
  endpoint: z.string().url().max(2048),
})

export interface ResultadoPush {
  ok: boolean
  error?: string
}

/**
 * Doble verificación en servidor (sesión + fila en `admins`), mismo patrón
 * que `guardarPreferenciaPwa`. Sólo se selecciona la columna necesaria.
 */
async function verificarAdmin(): Promise<{ userId: string } | { error: string }> {
  const session = await getSession()
  if (!session) return { error: 'Tu sesión expiró. Inicia sesión nuevamente.' }

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('admins')
    .select('user_id')
    .eq('user_id', session.userId)
    .maybeSingle()

  if (error) {
    console.error('[push] verificar admin:', error.message)
    return { error: 'No se pudo verificar tu permiso de administrador.' }
  }
  if (!data) return { error: 'Tu cuenta no tiene permisos de administrador.' }
  return { userId: session.userId }
}

/** Guarda (o actualiza) la suscripción Push del dispositivo en sesión. */
export async function guardarSuscripcionPush(entrada: unknown): Promise<ResultadoPush> {
  const parsed = suscripcionSchema.safeParse(entrada)
  if (!parsed.success) return { ok: false, error: 'Datos de suscripción inválidos.' }

  try {
    const admin = await verificarAdmin()
    if ('error' in admin) return { ok: false, error: admin.error }
    await guardarSuscripcion(admin.userId, parsed.data)
    return { ok: true }
  } catch (err) {
    // El mensaje de KV no lleva token; lo registramos igual recortado.
    const mensaje = (err instanceof Error ? err.message : String(err)).slice(0, 300)
    console.error('[push] guardar suscripción:', mensaje)
    return { ok: false, error: 'No se pudo guardar la suscripción en este dispositivo.' }
  }
}

/** Elimina la suscripción de un endpoint concreto (desactivación manual). */
export async function eliminarSuscripcionPush(entrada: unknown): Promise<ResultadoPush> {
  const parsed = endpointSchema.safeParse(entrada)
  if (!parsed.success) return { ok: false, error: 'Datos inválidos.' }

  try {
    const admin = await verificarAdmin()
    if ('error' in admin) return { ok: false, error: admin.error }
    await eliminarSuscripcion(admin.userId, parsed.data.endpoint)
    return { ok: true }
  } catch (err) {
    const mensaje = (err instanceof Error ? err.message : String(err)).slice(0, 300)
    console.error('[push] eliminar suscripción:', mensaje)
    return { ok: false, error: 'No se pudo eliminar la suscripción del servidor.' }
  }
}
