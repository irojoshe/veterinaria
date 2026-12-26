import type { CorreoPreparado, CitaCorreo, NotificacionFila, ResultadoLectura } from './contract.ts'
import { construirEnlaceAceptacion } from './enlace.ts'
import { leerPayload, type PayloadNotificacion } from './payloads.ts'
import { emailValido } from './reservas.ts'
import { renderizarNotificacion, type ExtrasRenderizado } from './templates/index.ts'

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
  const extras: ExtrasRenderizado = {}
  if (fila.tipo === 'modificacion') {
    // C9: el código del resultado se propaga tal cual — `CONFIG_INCOMPLETA`
    // (secreto/SITE_URL ausentes) no debe confundirse con una propuesta
    // inexistente (`PROPUESTA_NO_DISPONIBLE`).
    const enlace = construirEnlaceAceptacion(datos)
    if (!enlace.ok) {
      return { ok: false, codigo: enlace.codigo, mensaje: enlace.mensaje }
    }
    extras.enlaceAceptacion = enlace.url
  }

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
