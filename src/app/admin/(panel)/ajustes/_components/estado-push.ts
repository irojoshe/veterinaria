/**
 * Máquina de estados de la suscripción Push por dispositivo, como función pura.
 * Extraída del hook para poder probar permisos del navegador sin DOM.
 */

export type EstadoPush =
  | 'cargando'
  | 'sin-soporte'
  | 'denegado'
  | 'inactiva'
  | 'activa'
  | 'error'

/** Equivalente estructural de `NotificationPermission` (sin dependencia de lib DOM). */
export type PermisoPush = 'default' | 'granted' | 'denied'

/**
 * Estado terminal a partir de soporte, permiso y suscripción existente.
 * `cargando` y `error` no se calculan aquí: los asigna el hook alrededor
 * de las operaciones asíncronas.
 */
export function estadoPushDesde(
  soportado: boolean,
  permiso: PermisoPush,
  tieneSuscripcion: boolean,
): EstadoPush {
  if (!soportado) return 'sin-soporte'
  if (permiso === 'denied') return 'denegado'
  if (permiso !== 'granted') return 'inactiva'
  return tieneSuscripcion ? 'activa' : 'inactiva'
}
