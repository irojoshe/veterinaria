/**
 * Contrato del envío de correo de citas. Tipos puros: sin cliente Supabase,
 * sin `next/*`, sin Resend. Es el único módulo que todos los demás de
 * `src/lib/email/` importan para hablar el mismo lenguaje.
 */

export const TIPOS_NOTIFICACION = [
  'solicitud_recibida',
  'aviso_admin',
  'confirmacion',
  'modificacion',
  'cancelacion',
  'recordatorio',
] as const

export type TipoNotificacion = (typeof TIPOS_NOTIFICACION)[number]

export function esTipoNotificacion(valor: string): valor is TipoNotificacion {
  return (TIPOS_NOTIFICACION as readonly string[]).includes(valor)
}

export const ESTADOS_NOTIFICACION = ['pendiente', 'enviada', 'error'] as const
export type EstadoNotificacion = (typeof ESTADOS_NOTIFICACION)[number]

/** Fila de `notificaciones` con sólo las columnas que consume el worker. */
export interface NotificacionFila {
  id: string
  cita_id: string
  tipo: string
  destinatario_email: string
  estado: string
  event_key: string
  payload: Record<string, unknown> | null
  intentos: number
  attempt_timestamps: string[]
  claim_until: string | null
  created_at: string
}

/** Fila de `citas` con las columnas que necesita un correo. Sin `SELECT *`. */
export interface CitaCorreo {
  id: string
  fecha: string
  hora: string
  estado: string
  mascota_nombre: string | null
  mascota_especie: string | null
  servicio_nombre: string | null
  propietario_nombre: string
  propietario_email: string | null
  propietario_telefono: string | null
  motivo_cancelacion: string | null
  fecha_propuesta: string | null
  hora_propuesta: string | null
}

export const CITA_COLUMNAS_CORREO =
  `id, fecha, hora, estado, mascota_nombre, mascota_especie, servicio_nombre_snapshot, propietario_nombre, propietario_email, propietario_telefono, motivo_cancelacion, fecha_propuesta, hora_propuesta` as const

/** Cuerpo de un correo ya renderizado, antes de añadirle el destinatario. */
export interface BorradorCorreo {
  asunto: string
  texto: string
  html: string
}

export interface CorreoPreparado extends BorradorCorreo {
  para: string
  /**
   * Clave idempotente del envío: el `event_key` de la fila. Se envía como
   * cabecera `Idempotency-Key` para que un reintento tras un corte de
   * energía no duplique el mensaje. Reduce el riesgo, no promete
   * exactly-once: si el proveedor acepta y el worker muere antes de cerrar
   * la fila, el resultado sigue siendo incierto hasta el siguiente intento.
   */
  idempotencia: string
}

/**
 * Resultado de un envío.
 *
 * `reintentable` decide el destino de la fila: `true` conserva
 * `estado='pendiente'` con backoff, `false` la lleva a `estado='error'`.
 */
export type ResultadoEnvio =
  | { ok: true; providerMessageId: string | null }
  | { ok: false; reintentable: boolean; motivo: string; statusCode: number | null }

/** Lectura fallida sin excepción: el worker la convierte en un estado de fila. */
export type ResultadoLectura<T> =
  | { ok: true; valor: T }
  | { ok: false; codigo: string; mensaje: string }

/** Adaptador de proveedor. `src/lib/email/providers/resend.ts` es el único. */
export interface ProveedorCorreo {
  enviar(correo: CorreoPreparado): Promise<ResultadoEnvio>
}
