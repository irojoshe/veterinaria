import 'server-only'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Cliente Supabase para código que corre FUERA de Next.js
 * (Netlify Functions y Supabase Edge Functions).
 *
 * `@/lib/supabase/server` importa `next/headers` y `@/lib/services/citas`
 * arrastra `unstable_cache`: ninguno de los dos puede entrar en un worker.
 * Este módulo sólo depende de `@supabase/supabase-js`, así que es seguro
 * importarlo desde `netlify/functions/*.mts`.
 *
 * Usa la service-role key: RLS queda anulado y el worker puede leer
 * `citas` y escribir `notificaciones`. Nunca se expone al navegador.
 */
export function createSupabaseNodeClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  // Supabase Edge Functions reserva el prefijo `SUPABASE_` y no permite
  // crear secretos personalizados con ese nombre (rechaza
  // `SUPABASE_SERVICE_ROLE_KEY` en el Dashboard): allí la clave se guarda
  // como `HUELLAVET_SERVICE_ROLE_KEY`. El nombre anterior queda como
  // respaldo para Netlify y el entorno local, que siguen exponiéndolo.
  const serviceRoleKey =
    process.env.HUELLAVET_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Faltan NEXT_PUBLIC_SUPABASE_URL o HUELLAVET_SERVICE_ROLE_KEY en el entorno del worker.',
    )
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type { SupabaseClient }
