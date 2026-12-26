'use server'

import { z } from 'zod'
import { getSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const zonaSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_+\-/]+$/, 'Identificador de zona inválido.')

const VEINTICUATRO_HORAS_MS = 24 * 60 * 60 * 1000

export interface ResultadoComprobacion {
  ok: boolean
  necesita: boolean
  error?: string
}

export interface ResultadoGuardado {
  ok: boolean
  zona?: string
  error?: string
}

/**
 * Pregunta en servidor, con la fecha ALMACENADA EN POSTGRESQL
 * (`admins.zona_horaria_verificada_at` de la fila propia), si corresponde
 * detectar de nuevo la zona del dispositivo. Sólo lectura; no hay escrituras
 * ni detección dentro de las 24 h.
 */
export async function comprobarZonaHoraria(): Promise<ResultadoComprobacion> {
  try {
    const session = await getSession()
    if (!session) {
      return { ok: false, necesita: false, error: 'Tu sesión expiró. Inicia sesión nuevamente.' }
    }

    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('admins')
      .select('zona_horaria_verificada_at')
      .eq('user_id', session.userId)
      .maybeSingle()

    if (error) {
      console.error('[zona] comprobar:', error.message)
      return { ok: false, necesita: false, error: 'No se pudo consultar la zona horaria.' }
    }

    const guardada = data?.zona_horaria_verificada_at
    const necesita =
      !guardada || Date.now() - new Date(guardada).getTime() >= VEINTICUATRO_HORAS_MS
    return { ok: true, necesita }
  } catch (err) {
    console.error('[zona] comprobar (excepción):', err)
    return { ok: false, necesita: false, error: 'Error inesperado al comprobar la zona horaria.' }
  }
}

/**
 * Recibe la zona detectada en el navegador (`Intl…timeZone`) y la persiste.
 * La validación real (`pg_timezone_names`) y el UPDATE de la fila propia
 * los hace PostgreSQL vía `admin_guardar_zona_horaria` (security invoker:
 * aplica la RLS de fila propia).
 */
export async function guardarZonaHoraria(entrada: unknown): Promise<ResultadoGuardado> {
  const parsed = zonaSchema.safeParse(entrada)
  if (!parsed.success) return { ok: false, error: 'Zona horaria inválida.' }

  try {
    const session = await getSession()
    if (!session) {
      return { ok: false, error: 'Tu sesión expiró. Inicia sesión nuevamente.' }
    }

    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('admin_guardar_zona_horaria', {
      p_zona: parsed.data,
    })

    if (error) {
      console.error('[zona] guardar:', error.message)
      const motivo = error.message.includes('zona_horaria_invalida')
        ? 'La zona del dispositivo no está reconocida por la base de datos.'
        : 'No se pudo guardar la zona horaria.'
      return { ok: false, error: motivo }
    }

    // La RPC devuelve 0 filas cuando la guardia de 24 h impide el UPDATE o
    // cuando no hay fila propia: en el primer caso la zona ya está vigente
    // (no es un error para el usuario), en el segundo sí lo es.
    const filas: Array<{ zona_horaria?: string | null }> = Array.isArray(data)
      ? data
      : []
    const fila = filas[0]
    if (fila?.zona_horaria) return { ok: true, zona: fila.zona_horaria }

    const { data: actual, error: errorLectura } = await supabase
      .from('admins')
      .select('zona_horaria, zona_horaria_verificada_at')
      .eq('user_id', session.userId)
      .maybeSingle()

    if (errorLectura) {
      console.error('[zona] releer tras 0 filas:', errorLectura.message)
      return { ok: false, error: 'No se pudo confirmar la zona horaria.' }
    }

    if (actual?.zona_horaria && actual.zona_horaria_verificada_at) {
      // Zona ya vigente dentro de las 24 h: la RPC no actualizó nada a propósito.
      return { ok: true, zona: actual.zona_horaria }
    }
    return { ok: false, error: 'No hay fila de administrador para actualizar.' }
  } catch (err) {
    console.error('[zona] guardar (excepción):', err)
    return { ok: false, error: 'Error inesperado al guardar la zona horaria.' }
  }
}
