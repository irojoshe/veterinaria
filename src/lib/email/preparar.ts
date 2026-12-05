import type { CorreoPreparado, CitaCorreo, NotificacionFila, ResultadoLectura } from './contract'
import { construirEnlaceAceptacion } from './enlace'
import { leerPayload, type PayloadNotificacion } from './payloads'
import { emailValido } from './reservas'
import { renderizarNotificacion } from './templates'

/** Rellena desde `payload` lo que la fila `citas` trae vacío. */
function conRespaldo(cita: CitaCorreo, payload: PayloadNotificacion): CitaCorreo {
  return {
    ...cita,
    fecha: cita.fecha || payload.fecha || '',
    hora: cita.hora || payload.hora || '',
    mascota_nombre: cita.mascota_nombre || payload.mascota_nombre || null,
    mascota_especie: cita.mascota_especie || payload.mascota_especie || null,
    servicio_nombre: cita.servicio_nombre || payload.servicio_nombre || null,
    propietario_nombre: cita.propietario_nombre || payload.propietario_nombre || '',
  }
}

/**
 * Fila + cita -> correo listo para enviar. No envía ni escribe: es la misma
 * función para el modo simulación y para el modo de envío, así que lo que se
 * previsualiza es exactamente lo que se mandaría.
 *
 * Gates, en orden: destinatario, payload (Zod), estado vigente para el
 * recordatorio, y por último la plantilla.
 */
export function prepararCorreo(
  fila: NotificacionFila,
  cita: CitaCorreo,
): ResultadoLectura<CorreoPreparado> {
  if (!emailValido(fila.destinatario_email)) {
    return {
      ok: false,
      codigo: 'EMAIL_INVALIDO',
      mensaje: `Destinatario no válido: ${fila.destinatario_email}`,
    }
  }

  const payload = leerPayload(fila.payload)
  if (!payload.ok) return payload

  // El recordatorio se relee justo antes de enviar: si la cita se canceló
  // entre la generación y este intento, no se manda nada.
  if (fila.tipo === 'recordatorio' && cita.estado !== 'confirmada') {
    return {
      ok: false,
      codigo: 'ESTADO_INVALIDO',
      mensaje: `El recordatorio exige cita confirmada; estado actual: ${cita.estado}.`,
    }
  }

  const datos = conRespaldo(cita, payload.valor)
  const extras =
    fila.tipo === 'modificacion'
      ? { enlaceAceptacion: construirEnlaceAceptacion(datos) ?? undefined }
      : {}

  const render = renderizarNotificacion(fila.tipo, datos, extras)
  if (!render.ok) return render

  return {
    ok: true,
    valor: {
      ...render.valor,
      para: fila.destinatario_email.trim(),
      idempotencia: fila.event_key,
    },
  }
}
