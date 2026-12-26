import type { SupabaseClient } from '../supabase/node.ts'
import type { NotificacionFila, ResultadoEnvio } from './contract.ts'

/**
 * Reserva y cierre de filas de `notificaciones`.
 *
 * Reclamo optimista por fila: cada intento es un único `UPDATE ... WHERE`
 * con la condición de claim en la propia cláusula, de modo que sólo un
 * worker gana. No hace falta `SKIP LOCKED` ni transacción desde JavaScript:
 * el perdedor actualiza 0 filas y lo detecta por el `RETURNING`.
 *
 * `intentos` y `attempt_timestamps` se incrementan EN EL CLAIM, no al
 * cerrar: si el worker muere a mitad de envío, el intento queda contado y
 * `claim_until` evita el bucle infinito.
 */

const COLUMNAS =
  `id, cita_id, tipo, destinatario_email, estado, event_key, payload, intentos, attempt_timestamps, claim_until, created_at` as const

const EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

export function emailValido(valor: string): boolean {
  return EMAIL_REGEX.test(valor.trim())
}

function condicionClaim(ahora: Date): string {
  return `claim_until.is.null,claim_until.lt.${ahora.toISOString()}`
}

/** Pendientes ordenadas por antigüedad, con el claim ya expirado. */
export async function listarPendientes(
  supabase: SupabaseClient,
  ahora: Date,
  limite: number,
  maxIntentos: number,
  desdeIso: string | null,
  ids?: string[],
): Promise<NotificacionFila[]> {
  if (ids !== undefined && ids.length === 0) return []
  let consulta = supabase
    .from('notificaciones')
    .select(COLUMNAS)
    .eq('estado', 'pendiente')
    .lt('intentos', maxIntentos)
    .or(condicionClaim(ahora))
    .order('created_at', { ascending: true })
    .limit(limite)

  // Modo evento (Edge Function): sólo estos ids; `undefined` = sin filtro.
  if (ids) consulta = consulta.in('id', ids)

  // EMAIL_SEND_AFTER: nada creado antes de la fecha de activación se lista,
  // se reclama ni se reenvía. Los registros históricos quedan intactos.
  if (desdeIso) consulta = consulta.gte('created_at', desdeIso)

  const { data, error } = await consulta

  if (error) {
    throw new Error(`No se pudieron leer las notificaciones pendientes: ${error.message}`)
  }

  return (data ?? []) as NotificacionFila[]
}

/**
 * Filas `pendiente` cuyo `intentos` ya llegó al máximo (C2): `listarPendientes`
 * las excluye con `.lt('intentos', …)`, así que sin este listado quedarían
 * invisibles para siempre, sin pasar nunca a `error`.
 */
export async function listarAgotadas(
  supabase: SupabaseClient,
  ahora: Date,
  limite: number,
  maxIntentos: number,
  desdeIso: string | null,
  ids?: string[],
): Promise<NotificacionFila[]> {
  if (ids !== undefined && ids.length === 0) return []
  let consulta = supabase
    .from('notificaciones')
    .select(COLUMNAS)
    .eq('estado', 'pendiente')
    .gte('intentos', maxIntentos)
    .or(condicionClaim(ahora))
    .order('created_at', { ascending: true })
    .limit(limite)

  if (ids) consulta = consulta.in('id', ids)
  if (desdeIso) consulta = consulta.gte('created_at', desdeIso)

  const { data, error } = await consulta

  if (error) {
    throw new Error(`No se pudieron leer las notificaciones agotadas: ${error.message}`)
  }

  return (data ?? []) as NotificacionFila[]
}

/**
 * Cierra a `error` las filas agotadas que sigan `pendiente`. Se llama SÓLO
 * en modo envío: en simulación no se escribe nada y el informe sólo las
 * reporta. El `.eq('estado', …)` evita pisar una fila que cambió entre el
 * listado y el cierre.
 */
export async function cerrarAgotadas(
  supabase: SupabaseClient,
  ids: string[],
  motivo: string,
): Promise<number> {
  if (ids.length === 0) return 0

  const { data, error } = await supabase
    .from('notificaciones')
    .update({ estado: 'error', error: motivo, claim_until: null })
    .in('id', ids)
    .eq('estado', 'pendiente')
    .select('id')

  if (error) {
    throw new Error(`No se pudieron cerrar las notificaciones agotadas: ${error.message}`)
  }

  return (data ?? []).length
}

/**
 * Reclama una fila. Devuelve `null` si otro worker se la llevó: en ese caso
 * no se hace ningún envío para esta.
 */
export async function reclamarFila(
  supabase: SupabaseClient,
  fila: NotificacionFila,
  ahora: Date,
  retrasoMs: number,
): Promise<NotificacionFila | null> {
  const { data, error } = await supabase
    .from('notificaciones')
    .update({
      claim_until: new Date(ahora.getTime() + retrasoMs).toISOString(),
      intentos: fila.intentos + 1,
      attempt_timestamps: [...(fila.attempt_timestamps ?? []), ahora.toISOString()],
      last_attempt_at: ahora.toISOString(),
    })
    .eq('id', fila.id)
    .eq('estado', 'pendiente')
    .or(condicionClaim(ahora))
    .select(COLUMNAS)
    .maybeSingle()

  if (error) throw new Error(`No se pudo reclamar la notificación ${fila.id}: ${error.message}`)
  return data ? (data as NotificacionFila) : null
}

function backoffMs(retrasoBaseMs: number, intentos: number): number {
  const exponente = Math.min(intentos - 1, 8)
  return retrasoBaseMs * 2 ** exponente
}

/**
 * Cierra el intento. Tres destinos:
 *   * envío correcto -> `enviada` y `sent_at`
 *   * fallo reintentable con intentos disponibles -> sigue `pendiente` con backoff
 *   * fallo permanente o intentos agotados -> `error`
 */
export async function finalizarFila(
  supabase: SupabaseClient,
  id: string,
  resultado: ResultadoEnvio,
  ahora: Date,
  retrasoBaseMs: number,
  maxIntentos: number,
  intentos: number,
): Promise<void> {
  const base =
    resultado.ok
      ? {
          estado: 'enviada',
          sent_at: ahora.toISOString(),
          provider_message_id: resultado.providerMessageId,
          error: null,
          claim_until: null,
        }
      : resultado.reintentable && intentos < maxIntentos
        ? {
            error: resultado.motivo,
            claim_until: new Date(
              ahora.getTime() + backoffMs(retrasoBaseMs, intentos),
            ).toISOString(),
          }
        : {
            estado: 'error',
            error: resultado.motivo,
            claim_until: null,
          }

  const { data, error } = await supabase
    .from('notificaciones')
    .update(base)
    .eq('id', id)
    .select('id, estado')
    .maybeSingle()

  if (error) throw new Error(`No se pudo cerrar la notificación ${id}: ${error.message}`)
  if (!data) throw new Error(`La notificación ${id} desapareció al cerrarla.`)
}
