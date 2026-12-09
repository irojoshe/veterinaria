import type {
  CitaCorreo,
  NotificacionFila,
  ProveedorCorreo,
  ResultadoEnvio,
} from '../../src/lib/email/contract'
import type { InformeProceso } from '../../src/lib/email/dispatcher'

/** Fila de `notificaciones` válida para reclamo y render. */
export function filaNotificacion(extra: Partial<NotificacionFila> = {}): NotificacionFila {
  return {
    id: 'n1',
    cita_id: 'c1',
    tipo: 'confirmacion',
    destinatario_email: 'cliente@example.com',
    estado: 'pendiente',
    event_key: 'cita:c1:confirmacion',
    payload: {
      fecha: '2026-12-10',
      hora: '10:00',
      mascota_nombre: 'Firulais',
      mascota_especie: 'perro',
      propietario_nombre: 'Ana Pérez',
    },
    intentos: 0,
    attempt_timestamps: [],
    claim_until: null,
    created_at: '2026-12-05T10:00:00.000Z',
    ...extra,
  }
}

/**
 * Fila cruda de `citas` TAL CUAL la devuelve la query del worker: con
 * `servicio_nombre_snapshot` y sin `servicio_nombre` (C1).
 */
export function citaFilaCruda(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'c1',
    fecha: '2026-12-10',
    hora: '10:00',
    estado: 'confirmada',
    mascota_nombre: 'Firulais',
    mascota_especie: 'perro',
    servicio_nombre_snapshot: 'Vacunación antirrábica',
    propietario_nombre: 'Ana Pérez',
    propietario_email: 'cliente@example.com',
    propietario_telefono: '1144445555',
    motivo_cancelacion: null,
    fecha_propuesta: null,
    hora_propuesta: null,
    ...extra,
  }
}

/** Cita ya mapeada (lo que `cargarCita` devuelve tras C1). */
export function citaMapeada(extra: Partial<CitaCorreo> = {}): CitaCorreo {
  const cruda = citaFilaCruda()
  return {
    id: String(cruda.id),
    fecha: String(cruda.fecha),
    hora: String(cruda.hora),
    estado: String(cruda.estado),
    mascota_nombre: cruda.mascota_nombre as string | null,
    mascota_especie: cruda.mascota_especie as string | null,
    servicio_nombre: cruda.servicio_nombre_snapshot as string | null,
    propietario_nombre: String(cruda.propietario_nombre),
    propietario_email: cruda.propietario_email as string | null,
    propietario_telefono: cruda.propietario_telefono as string | null,
    motivo_cancelacion: null,
    fecha_propuesta: null,
    hora_propuesta: null,
    ...extra,
  }
}

/** Informe vacío para probar `enviarLote` de forma aislada. */
export function informeVacio(): InformeProceso {
  return {
    modo: 'simulacion',
    pendientes: 0,
    agotadas: 0,
    procesadas: 0,
    enviadas: 0,
    reintentos: 0,
    fallos: 0,
    borradores: [],
    motivos: [],
  }
}

/**
 * Proveedor fijo: devuelve el resultado dado (o lanza, si es una `Error`).
 * `estado.llamadas` permite afirmar que NUNCA se invocó.
 */
export function proveedorFijo(resultado: ResultadoEnvio | Error): {
  proveedor: ProveedorCorreo
  estado: { llamadas: number }
} {
  const estado = { llamadas: 0 }
  const proveedor: ProveedorCorreo = {
    async enviar() {
      estado.llamadas++
      if (resultado instanceof Error) throw resultado
      return resultado
    },
  }
  return { proveedor, estado }
}
