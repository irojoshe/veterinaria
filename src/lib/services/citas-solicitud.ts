import { createSupabaseAdminClient } from '../supabase/server'
import { enviarAvisoNuevaSolicitud } from '../push/aviso'

export interface NuevaSolicitudCita {
  submissionKey: string
  servicioSlug: string
  propietarioNombre: string
  propietarioTelefono: string
  propietarioEmail: string
  mascotaNombre: string
  mascotaEspecie: string
  fecha: string
  hora: string
  motivo: string
}

export type ResultadoSolicitudCita =
  | { status: 'creada'; citaId: string }
  | { status: 'pendiente' }
  | { status: 'error'; message: string }

interface RespuestaRpc {
  ok?: boolean
  code?: string
  cita_id?: string
}

interface ErrorRpc {
  code?: string | null
  message: string
  details?: string | null
  hint?: string | null
}

const MENSAJE_ERROR =
  'No se pudo registrar la solicitud. Inténtalo de nuevo en unos minutos.'

const MENSAJES_CODIGO: Record<string, string> = {
  INVALID_SERVICE:
    'El servicio seleccionado no está disponible. Elige otro e inténtalo de nuevo.',
}

/**
 * Crea una solicitud de cita pública.
 *
 * La escritura pasa por la RPC `crear_cita_publica`, que resuelve el servicio
 * por su slug, congela nombre y duración y garantiza la idempotencia de
 * `submission_key`. El rol `anon` no tiene EXECUTE sobre esa función, así que
 * se usa el cliente privilegiado exclusivo del servidor.
 */
export async function crearSolicitudCita(
  input: NuevaSolicitudCita
): Promise<ResultadoSolicitudCita> {
  try {
    const supabase = createSupabaseAdminClient()

    // Capa 4 — ¿ya existe otra solicitud pendiente para este correo?
    const { data: pendiente, error: errorLectura } = await supabase
      .from('citas')
      .select('id, submission_key')
      .eq('estado', 'pendiente')
      .eq('propietario_email', input.propietarioEmail)
      .limit(1)
      .maybeSingle()

    if (errorLectura) {
      // No lo convertimos en "sin duplicados": el índice único es la garantía.
      console.error('[citas] crearSolicitudCita lectura:', errorLectura.message)
    } else if (pendiente) {
      if (pendiente.submission_key === input.submissionKey) {
        // Reintento de la misma operación: ya está registrada.
        return { status: 'creada', citaId: pendiente.id }
      }
      return { status: 'pendiente' }
    }

    const { data, error } = await supabase.rpc('crear_cita_publica', {
      p_submission_key: input.submissionKey,
      p_servicio_slug: input.servicioSlug,
      p_propietario_nombre: input.propietarioNombre,
      p_propietario_telefono: input.propietarioTelefono,
      p_propietario_email: input.propietarioEmail,
      p_mascota_nombre: input.mascotaNombre,
      p_mascota_especie: input.mascotaEspecie,
      p_fecha: input.fecha,
      p_hora: input.hora,
      p_motivo: input.motivo,
    })

    if (error) return mapearError(error, input.submissionKey, supabase)

    const respuesta = (data ?? null) as RespuestaRpc | null

    if (respuesta?.cita_id) {
      // Push best-effort: await no-lanzante. La función ya no propaga
      // errores y este await evita que la ejecución se congele al
      // terminar la respuesta en serverless. Un fallo de Push jamás
      // rompe el alta de la cita.
      await enviarAvisoNuevaSolicitud(respuesta.cita_id)
      return { status: 'creada', citaId: respuesta.cita_id }
    }

    if (respuesta?.ok === false) {
      if (respuesta.code === 'PENDING_EMAIL') {
        return { status: 'pendiente' }
      }
      console.error('[citas] crearSolicitudCita rechazada:', respuesta.code)
      return {
        status: 'error',
        message: MENSAJES_CODIGO[respuesta.code ?? ''] ?? MENSAJE_ERROR,
      }
    }

    console.error('[citas] crearSolicitudCita respuesta inesperada:', data)
    return { status: 'error', message: MENSAJE_ERROR }
  } catch (error) {
    console.error('[citas] crearSolicitudCita:', error)
    return { status: 'error', message: MENSAJE_ERROR }
  }
}

async function mapearError(
  error: ErrorRpc,
  submissionKey: string,
  supabase: ReturnType<typeof createSupabaseAdminClient>
): Promise<ResultadoSolicitudCita> {
  const detalle = `${error.message} ${error.details ?? ''} ${error.hint ?? ''}`

  if (error.code === '23505') {
    // La misma operación repetida: la cita ya existe, no es un fallo.
    if (/submission_key/i.test(detalle)) {
      const { data } = await supabase
        .from('citas')
        .select('id')
        .eq('submission_key', submissionKey)
        .maybeSingle()
      if (data) return { status: 'creada', citaId: data.id }
    }

    // Índice parcial de correo: otra solicitud pendiente.
    if (/propietario_email|btrim/i.test(detalle)) {
      return { status: 'pendiente' }
    }
  }

  console.error('[citas] crearSolicitudCita:', error.code, error.message)
  return { status: 'error', message: MENSAJE_ERROR }
}
