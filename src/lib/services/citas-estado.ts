import { createSupabaseServerClient } from '@/lib/supabase/server'
import { normalizeCitaStatus, type EstadoResultado } from '@/lib/services/citas'
import { puedeTransicionar, type EstadoDestinoCita } from '@/lib/validations/cita'

/**
 * Mensajes amables para los errores que puede devolver `admin_confirmar_cita`.
 * El motivo real se registra en consola.
 */
function mensajeConfirmacion(motivo: string): string {
  const m = motivo.toLowerCase()

  if (m.includes('autoriz')) return 'No tienes permisos para confirmar citas.'
  if (m.includes('solap') || m.includes('ocupad') || m.includes('disponib') || m.includes('horario')) {
    return 'Ese horario ya está ocupado por otra cita confirmada.'
  }
  return 'No se pudo confirmar la cita.'
}

/** Códigos JSONB `ok: false` de `admin_confirmar_cita`; las excepciones
 * pasan por `mensajeConfirmacion`. */
function mensajeCodigoConfirmacion(code: string | undefined): string {
  if (code === 'NOT_FOUND') return 'La cita no existe o ya fue eliminada.'
  if (code === 'INVALID_STATE') return 'La cita ya no está pendiente de confirmación.'
  if (code === 'SLOT_CONFLICT') return 'Ese horario ya está ocupado por otra cita confirmada.'
  return 'No se pudo confirmar la cita.'
}

/** Mensajes para los códigos JSONB `ok: false` de `admin_cancelar_cita`. */
function mensajeCodigoCancelacion(code: string | undefined): string {
  if (code === 'NOT_FOUND') return 'La cita ya no existe o no está disponible.'
  if (code === 'INVALID_STATE') return 'Esta cita no se puede cancelar desde su estado actual.'
  return 'No se pudo cancelar la cita.'
}

/**
 * Aplica una transición de estado. `ESTADOS_DESTINO_CITA` sólo admite
 * `confirmada` y `cancelada`, y las dos tienen su propia RPC, así que ya no
 * queda ningún UPDATE directo:
 *
 *   - `confirmada` → `admin_confirmar_cita`: solapamiento y escritura en una
 *     sola transacción. Exige `auth.uid()`, corre con el cliente de sesión y
 *     responde en JSONB: hay que leer `data.ok` porque un `ok: false` llega
 *     con HTTP 200.
 *   - `cancelada` → `admin_cancelar_cita`: escribe el estado y crea la
 *     notificación en la misma transacción, con el cliente de sesión, porque
 *     la autorización definitiva vive en `_cita_es_admin()`.
 *
 * Sólo admite citas `pendiente`; `reprogramada -> confirmada` la ejecuta el
 * cliente desde su enlace HMAC. La lectura previa da el mensaje amable y la
 * guarda contra carreras es atómica dentro de cada RPC.
 */
export async function transicionarEstadoCita(
  id: string,
  nuevoEstado: EstadoDestinoCita,
): Promise<EstadoResultado> {
  const supabase = await createSupabaseServerClient()

  const { data: fila, error: readError } = await supabase
    .from('citas')
    .select('id, estado, fecha, hora, fecha_propuesta, hora_propuesta')
    .eq('id', id)
    .maybeSingle()

  if (readError) {
    console.error('[citas] leer estado:', readError.message)
    return { success: false, error: 'No se pudo leer el estado de la cita.' }
  }

  if (!fila) {
    return { success: false, error: 'La cita no existe o ya fue eliminada.' }
  }

  const estadoCrudo = String(fila.estado)
  const estadoActual = normalizeCitaStatus(estadoCrudo)

  if (!puedeTransicionar(estadoActual, nuevoEstado)) {
    return {
      success: false,
      error: `Transición no permitida: «${estadoActual}» → «${nuevoEstado}».`,
    }
  }

  if (nuevoEstado === 'confirmada') {
    // El panel no confirma directamente una cita reprogramada: esa
    // transición la ejecuta el cliente desde su enlace HMAC. Aquí sólo
    // puede entrar una pendiente.
    if (estadoActual === 'reprogramada') {
      return {
        success: false,
        error: 'Esta cita está reprogramada: la confirmación la realiza el cliente desde su enlace.',
      }
    }

    if (!fila.fecha || !fila.hora) {
      return { success: false, error: 'La cita no tiene fecha y hora definidas.' }
    }

    const { data, error: rpcError } = await supabase.rpc('admin_confirmar_cita', {
      p_cita_id: id,
      p_fecha: fila.fecha,
      p_hora: fila.hora,
    })

    if (rpcError) {
      console.error('[citas] admin_confirmar_cita:', rpcError.message)
      return { success: false, error: mensajeConfirmacion(rpcError.message) }
    }

    // La RPC responde en JSONB: un `ok: false` NO es un éxito, aunque
    // PostgREST no lo reporte como error HTTP.
    const resultado = (data ?? {}) as { ok?: boolean; code?: string }

    if (resultado.ok !== true) {
      console.error('[citas] admin_confirmar_cita:', resultado.code ?? 'sin code')
      return { success: false, error: mensajeCodigoConfirmacion(resultado.code) }
    }

    return { success: true }
  }

  // Cancelación: única transición que llega aquí. Sustituye al UPDATE
  // directo por `admin_cancelar_cita`, que escribe el estado y crea la
  // notificación en la misma transacción. Sin alternativa: si la RPC
  // falla, se devuelve el fallo tal cual.
  const { data, error: rpcError } = await supabase.rpc('admin_cancelar_cita', {
    p_cita_id: id,
    p_motivo: null,
  })

  if (rpcError) {
    console.error('[citas] admin_cancelar_cita:', rpcError.message)
    // 42501: `_cita_es_admin()` lanza la excepción de autorización.
    if (rpcError.code === '42501' || /autoriz|permiso|permission/i.test(rpcError.message)) {
      return { success: false, error: 'No tienes permisos para cancelar citas.' }
    }
    return { success: false, error: 'No se pudo cancelar la cita.' }
  }

  const resultado = (data ?? {}) as { ok?: boolean; code?: string }

  // Éxito sólo con `ok: true` y `code: CANCELLED`. `notificacion_id` puede
  // ser null —sin correo destinatario— y no invalida la cancelación.
  if (resultado.ok !== true || resultado.code !== 'CANCELLED') {
    console.error('[citas] admin_cancelar_cita:', resultado.code ?? 'sin code')
    return { success: false, error: mensajeCodigoCancelacion(resultado.code) }
  }

  return { success: true }
}
