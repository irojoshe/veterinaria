import { Resend } from 'resend'
import type { CorreoPreparado, ProveedorCorreo, ResultadoEnvio } from '../contract.ts'

/**
 * Adaptador Resend. Único punto donde se importa el SDK.
 *
 * Clasificación de errores — decide si la fila reintenta o se queda en
 * `error`:
 *   * `monthly_quota_exceeded` (vía `error.name`) -> permanente: reintentar
 *     el mismo día no agota la cuota mensual
 *   * `daily_quota_exceeded` y `rate_limit_exceeded` (vía `error.name`) ->
 *     reintentables: la ventana se libera sola
 *   * sin `statusCode` (red, timeout, SDK) -> reintentable
 *   * 429 y 5xx -> reintentable
 *   * resto de 4xx (remite inválido, destinatario rechazado) -> permanente
 *
 * El motivo se normaliza a `RESEND_<código> …`, con un resumen de las
 * cabeceras `x-ratelimit-*` de uso, acotado a 300 caracteres y sin secretos:
 * ni la API key ni la URL de la cita aparecen nunca aquí.
 */

const CUOTA_DIARIA = 'daily_quota_exceeded'
const CUOTA_MENSUAL = 'monthly_quota_exceeded'
const LIMITE_TASA = 'rate_limit_exceeded'

/** Cabeceras de uso admitidas en el motivo; ninguna otra se copia. */
const CABECERAS_USO = ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset']

function etiqueta(statusCode: number | null): string {
  return statusCode === null ? 'RED' : String(statusCode)
}

function resumirCabeceras(cabeceras: Record<string, string> | null | undefined): string {
  if (!cabeceras) return ''
  const bajos = new Map(Object.entries(cabeceras).map(([k, v]) => [k.toLowerCase(), v]))
  const partes = CABECERAS_USO.filter((clave) => bajos.has(clave)).map(
    (clave) => `${clave}=${bajos.get(clave)}`,
  )
  return partes.join(' ')
}

export function clasificarErrorResend(
  statusCode: number | null,
  mensaje: string,
  nombre?: string | null,
  cabeceras?: Record<string, string> | null,
): ResultadoEnvio {
  const codigo = (nombre ?? '').trim()
  let reintentable: boolean
  if (codigo === CUOTA_MENSUAL) {
    reintentable = false
  } else if (codigo === CUOTA_DIARIA || codigo === LIMITE_TASA) {
    reintentable = true
  } else {
    reintentable = statusCode === null || statusCode === 429 || statusCode >= 500
  }

  const prefijo = codigo ? `${codigo}: ` : ''
  const uso = resumirCabeceras(cabeceras)
  const bruto = `RESEND_${etiqueta(statusCode)} ${prefijo}${mensaje}${uso ? ` [${uso}]` : ''}`
  return {
    ok: false,
    reintentable,
    motivo: bruto.replace(/\s+/g, ' ').slice(0, 300),
    statusCode,
  }
}

function mensajeDe(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

export function crearProveedorResend(
  apiKey: string,
  from: string,
  replyTo: string | null,
): ProveedorCorreo {
  const resend = new Resend(apiKey)

  return {
    async enviar(correo: CorreoPreparado): Promise<ResultadoEnvio> {
      try {
        const opciones = { idempotencyKey: correo.idempotencia }
        const { data, error, headers } = await resend.emails.send(
          {
            from,
            to: [correo.para],
            subject: correo.asunto,
            text: correo.texto,
            html: correo.html,
            ...(replyTo ? { replyTo } : {}),
          },
          opciones,
        )

        if (error) {
          return clasificarErrorResend(error.statusCode, error.message, error.name, headers)
        }

        return { ok: true, providerMessageId: data?.id ?? null }
      } catch (error) {
        return clasificarErrorResend(null, mensajeDe(error))
      }
    },
  }
}
