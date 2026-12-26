import type { ConfigEmail } from '../config.ts'
import type { ProveedorCorreo } from '../contract.ts'
import { crearProveedorResend } from './resend.ts'

/**
 * Registro de proveedores (C3): única puerta de entrada para crear uno.
 *
 * Para incorporar un segundo adaptador (p. ej. SendPulse o Brevo) sin
 * reconstruir el sistema:
 *   1. Crear `providers/<nombre>.ts` que implemente `ProveedorCorreo`,
 *      normalizando sus errores al `ResultadoEnvio` común (igual que
 *      `resend.ts`).
 *   2. Sumar su entrada en `CREADORES`.
 *   3. Ampliar la validación de `EMAIL_PROVIDER` en `config.ts`.
 * Plantillas, dispatcher, envío y reservas no cambian: sólo conocen
 * `crearProveedor(config)`.
 */
const CREADORES: Record<string, (config: ConfigEmail) => ProveedorCorreo> = {
  resend: (config) => crearProveedorResend(config.reenviarApiKey, config.from, config.replyTo),
}

export function crearProveedor(config: ConfigEmail): ProveedorCorreo {
  const crear = CREADORES[config.proveedor]
  if (!crear) throw new Error(`Proveedor de correo no soportado: ${config.proveedor}`)
  return crear(config)
}

export { crearProveedorResend } from './resend.ts'
