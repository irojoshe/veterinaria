'use server'

import { z } from 'zod'
import { getSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { AdminPreferencias } from '@/lib/types'

const preferenciaSchema = z.object({
  habilitada: z.boolean(),
})

export interface ResultadoLectura {
  ok: boolean
  preferencia: AdminPreferencias
  error?: string
}

export interface ResultadoEscritura {
  ok: boolean
  valor: boolean
  error?: string
}

/**
 * Lee `admins.pwa_admin_habilitada` del administrador en sesión.
 * Sólo la columna necesaria (nunca SELECT *) y con manejo explícito de errores.
 */
export async function getPreferenciaPwa(): Promise<ResultadoLectura> {
  const porDefecto: AdminPreferencias = { pwa_admin_habilitada: false }
  try {
    const session = await getSession()
    if (!session) {
      return {
        ok: false,
        preferencia: porDefecto,
        error: 'Tu sesión expiró. Inicia sesión nuevamente.',
      }
    }

    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('admins')
      .select('pwa_admin_habilitada')
      .eq('user_id', session.userId)
      .maybeSingle()

    if (error) {
      console.error('[ajustes] leer preferencia PWA:', error.message)
      return {
        ok: false,
        preferencia: porDefecto,
        error: 'No se pudo leer la preferencia de instalación.',
      }
    }

    return {
      ok: true,
      preferencia: { pwa_admin_habilitada: data?.pwa_admin_habilitada ?? false },
    }
  } catch (err) {
    console.error('[ajustes] leer preferencia PWA (excepción):', err)
    return {
      ok: false,
      preferencia: porDefecto,
      error: 'Error inesperado al leer la preferencia.',
    }
  }
}

/**
 * Persiste `admins.pwa_admin_habilitada` para el administrador en sesión.
 * Doble verificación en servidor (sesión + fila en `admins`, patrón de citas)
 * y validación con Zod. La RLS `admins_actualiza_propio` acota el UPDATE a la
 * fila propia.
 */
export async function guardarPreferenciaPwa(habilitada: boolean): Promise<ResultadoEscritura> {
  const parsed = preferenciaSchema.safeParse({ habilitada })
  if (!parsed.success) {
    return { ok: false, valor: false, error: 'Datos inválidos.' }
  }

  try {
    const session = await getSession()
    if (!session) {
      return { ok: false, valor: false, error: 'Tu sesión expiró. Inicia sesión nuevamente.' }
    }

    const supabase = await createSupabaseServerClient()

    const { data: adminRow, error: adminError } = await supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', session.userId)
      .maybeSingle()

    if (adminError) {
      console.error('[ajustes] verificar admin:', adminError.message)
      return { ok: false, valor: false, error: 'No se pudo verificar tu permiso de administrador.' }
    }
    if (!adminRow) {
      return { ok: false, valor: false, error: 'Tu cuenta no tiene permisos de administrador.' }
    }

    const { data, error: updateError } = await supabase
      .from('admins')
      .update({ pwa_admin_habilitada: parsed.data.habilitada })
      .eq('user_id', session.userId)
      .select('pwa_admin_habilitada')
      .maybeSingle()

    if (updateError) {
      console.error('[ajustes] guardar preferencia PWA:', updateError.message)
      return { ok: false, valor: false, error: 'No se pudo guardar la preferencia. Inténtalo de nuevo.' }
    }
    if (!data) {
      return { ok: false, valor: false, error: 'No se pudo confirmar el guardado.' }
    }

    return { ok: true, valor: data.pwa_admin_habilitada }
  } catch (err) {
    console.error('[ajustes] guardar preferencia PWA (excepción):', err)
    return { ok: false, valor: false, error: 'Error inesperado al guardar la preferencia.' }
  }
}
