import { enviarPush } from './envio'
import { kvBorrar } from './kv'
import { listarTodas } from './suscripciones'

export interface InformeAviso {
  modo: 'enviado' | 'sin-suscripciones' | 'simulado' | 'error'
  enviados: number
  borrados: number
  fallos: number
}

function informe(modo: InformeAviso['modo']): InformeAviso {
  return { modo, enviados: 0, borrados: 0, fallos: 0 }
}

/**
 * Payload genérico del aviso: título, cuerpo e ida a `/admin/citas`.
 * Sin datos personales (condición del plan Fase 5 §2).
 */
export function crearPayloadAviso(): {
  titulo: string
  cuerpo: string
  url: string
} {
  return {
    titulo: 'Nueva solicitud de cita',
    cuerpo: 'Tienes una nueva solicitud pendiente de revisar.',
    url: '/admin/citas',
  }
}

/**
 * Aviso Push genérico de nueva solicitud de cita.
 *
 * Best-effort: NUNCA lanza (el llamador la espera con await no-lanzante
 * dentro de `crearSolicitudCita`; un fallo de Push no puede romper el alta
 * de la cita). Con `PUSH_SEND_ENABLED` distinto de `true` devuelve
 * `simulado` sin tocar KV ni web-push.
 *
 * El payload es genérico: título, cuerpo e ida a `/admin/citas`, sin datos
 * personales. `citaId` sólo se usa para correlación en el log del servidor.
 */
export async function enviarAvisoNuevaSolicitud(citaId: string): Promise<InformeAviso> {
  try {
    if (process.env.PUSH_SEND_ENABLED !== 'true') return informe('simulado')

    const suscripciones = await listarTodas()
    if (suscripciones.length === 0) return informe('sin-suscripciones')

    const payload = crearPayloadAviso()

    // Todos los dispositivos en paralelo: el fallo de uno no corta a los demás.
    const resultados = await Promise.allSettled(
      suscripciones.map(async ({ clave, suscripcion }) => {
        const resultado = await enviarPush(suscripcion, payload)
        if (resultado === 'borrar') {
          await kvBorrar(clave)
          return 'borrado' as const
        }
        if (resultado === 'enviado') return 'enviado' as const
        return 'fallo' as const
      }),
    )

    const informeFinal = informe('enviado')
    for (const resultado of resultados) {
      if (resultado.status === 'rejected') informeFinal.fallos++
      else if (resultado.value === 'enviado') informeFinal.enviados++
      else if (resultado.value === 'borrado') informeFinal.borrados++
      else informeFinal.fallos++
    }

    console.log(
      '[push] aviso de nueva cita:',
      JSON.stringify({ citaId, ...informeFinal }),
    )
    return informeFinal
  } catch (err) {
    const mensaje = (err instanceof Error ? err.message : String(err)).slice(0, 300)
    console.error('[push] aviso falló:', mensaje)
    return informe('error')
  }
}
