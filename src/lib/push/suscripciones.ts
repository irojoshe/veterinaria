import { claveSuscripcion, PREFIJO_SUB } from './claves'
import { kvBorrar, kvGuardar, kvLeer, kvListar } from './kv'
import type { SuscripcionPush } from './envio'

/** Valor guardado en KV: la suscripción completa + fecha de alta. */
interface RegistroSuscripcion extends SuscripcionPush {
  creada: string
}

export interface SuscripcionAlmacenada {
  clave: string
  suscripcion: SuscripcionPush
}

/** Persiste (o actualiza) la suscripción de un dispositivo de un admin. */
export async function guardarSuscripcion(
  adminId: string,
  suscripcion: SuscripcionPush,
): Promise<void> {
  const registro: RegistroSuscripcion = {
    ...suscripcion,
    creada: new Date().toISOString(),
  }
  await kvGuardar(claveSuscripcion(adminId, suscripcion.endpoint), JSON.stringify(registro))
}

/** Elimina la suscripción de un endpoint concreto (desactivación manual). */
export async function eliminarSuscripcion(adminId: string, endpoint: string): Promise<void> {
  await kvBorrar(claveSuscripcion(adminId, endpoint))
}

/**
 * Lista todas las suscripciones vivas (multi-admin, multi-dispositivo).
 * Registros corruptos o incompletos se ignoran; un fallo de KV se propaga
 * para que el llamador lo reporte como `error` y no como `sin-suscripciones`.
 */
export async function listarTodas(): Promise<SuscripcionAlmacenada[]> {
  const claves = await kvListar(`${PREFIJO_SUB}:`)
  const salidas: SuscripcionAlmacenada[] = []
  for (const clave of claves) {
    const valor = await kvLeer(clave)
    if (!valor) continue
    try {
      const registro = JSON.parse(valor) as Partial<RegistroSuscripcion>
      if (registro.endpoint && registro.keys?.p256dh && registro.keys?.auth) {
        salidas.push({
          clave,
          suscripcion: {
            endpoint: registro.endpoint,
            keys: { p256dh: registro.keys.p256dh, auth: registro.keys.auth },
          },
        })
      }
    } catch {
      // Registro ilegible: se omite, no rompe el resto del envío.
    }
  }
  return salidas
}
