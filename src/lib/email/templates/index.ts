import type { BorradorCorreo, CitaCorreo, ResultadoLectura } from '../contract.ts'
import { plantillaAvisoAdmin } from './aviso.ts'
import { plantillaCancelacion, plantillaConfirmacion, plantillaModificacion } from './estado.ts'
import { plantillaRecordatorio } from './recordatorio.ts'
import { plantillaSolicitudRecibida } from './solicitud.ts'

export interface ExtrasRenderizado {
  /** Obligatorio para `modificacion`: lo construye el dispatcher. */
  enlaceAceptacion?: string
}

/**
 * Selecciona la plantilla por `tipo`.
 *
 * Devuelve `ResultadoLectura` en vez de lanzar: un tipo desconocido o un
 * enlace ausente se convierte en un error permanente de la fila, nunca en
 * una excepción que se escape del worker.
 */
export function renderizarNotificacion(
  tipo: string,
  cita: CitaCorreo,
  extras: ExtrasRenderizado = {},
): ResultadoLectura<BorradorCorreo> {
  switch (tipo) {
    case 'solicitud_recibida':
      return { ok: true, valor: plantillaSolicitudRecibida(cita) }
    case 'aviso_admin':
      return { ok: true, valor: plantillaAvisoAdmin(cita) }
    case 'confirmacion':
      return { ok: true, valor: plantillaConfirmacion(cita) }
    case 'cancelacion':
      return { ok: true, valor: plantillaCancelacion(cita) }
    case 'recordatorio':
      return { ok: true, valor: plantillaRecordatorio(cita) }
    case 'modificacion': {
      if (!extras.enlaceAceptacion) {
        return {
          ok: false,
          codigo: 'PROPUESTA_NO_DISPONIBLE',
          mensaje: 'La propuesta ya no está disponible: no se envía el enlace.',
        }
      }
      return { ok: true, valor: plantillaModificacion(cita, extras.enlaceAceptacion) }
    }
    default:
      return {
        ok: false,
        codigo: 'TIPO_DESCONOCIDO',
        mensaje: `Tipo de notificación no soportado: ${tipo}.`,
      }
  }
}
