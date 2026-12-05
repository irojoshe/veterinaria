import { Resend } from 'resend'
import type { ConfigEmail } from '../config'
import type { CorreoPreparado, ProveedorCorreo, ResultadoEnvio } from '../contract'

/**
 * Adaptador Resend. Único punto donde se importa el SDK.
 *
 * Clasificación de errores — decide si la fila reintenta o se queda en
 * `error`:
 *   * sin `statusCode` (red, timeout, SDK) -> reintentable
 *   * 429 y 5xx -> reintentable
 *   * resto de 4xx (remite inválido, destinatario rechazado) -> permanente
 *
 * El motivo se normaliza a `RESEND_<código> …`, acotado a 300 caracteres y
 * sin secretos: ni la API key ni la URL de la cita aparecen nunca aquí.
 */

function etiqueta(statusCode: number | null): string {
  return statusCode === null ? 'RED' : String(statusCode)
}

export function clasificarErrorResend(statusCode: number | null, motivo: string): ResultadoEnvio {
  const reintentable = statusCode === null || statusCode === 429 || statusCode >= 500
  return {
    ok: false,
    reintentable,
    motivo: `RESEND_${etiqueta(statusCode)} ${motivo}`.replace(/\s+/g, ' ').slice(0, 300),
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
        const { data, error } = await resend.emails.send(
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
          return clasificarErrorResend(error.statusCode, `${error.name}: ${error.message}`)
        }

        return { ok: true, providerMessageId: data?.id ?? null }
      } catch (error) {
        return clasificarErrorResend(null, mensajeDe(error))
      }
    },
  }
}

export function crearProveedor(config: ConfigEmail): ProveedorCorreo {
  return crearProveedorResend(config.reenviarApiKey, config.from, config.replyTo)
}
