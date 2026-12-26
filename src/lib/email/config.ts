import 'server-only'

import { origenDelSitio } from '../site-url.ts'

/**
 * Configuración del envío, leída SOLO de variables de entorno.
 *
 * Regla dura: si `EMAIL_SEND_ENABLED` no es exactamente `true` el modo es
 * simulación — se lee y se renderiza, no se reclama ni se escribe nada. Si
 * está activo y falta cualquier requerimiento, se aborta ANTES de tocar
 * `notificaciones`: ningún fallo de configuración consume un intento. En
 * simulación los mismos problemas se reportan como `avisos` sin bloquear.
 *
 * `EMAIL_SEND_AFTER` es el punto de activación: sin una fecha válida no se
 * envía nada, para que el correo histórico de noviembre nunca salga solo.
 */

export interface ConfigEmail {
  habilitado: boolean
  /** Proveedor seleccionado; sólo `resend` está en el registro. */
  proveedor: string
  reenviarApiKey: string
  from: string
  /** `EMAIL_REPLY_TO` opcional; `null` si falta o no es una dirección válida. */
  replyTo: string | null
  siteUrl: string
  /** Zona horaria IANA del negocio; `null` si falta o no es válida. */
  zonaHoraria: string | null
  /** Límite inferior de `created_at` en ISO 8601; `null` si no está definido. */
  desdeIso: string | null
  /** Valor crudo de `EMAIL_SEND_AFTER`, para los mensajes de bloqueo. */
  desdeCrudo: string | null
  maxIntentos: number
  /** Retraso base del claim y del backoff entre reintentos. */
  retrasoBaseMs: number
}

export type ResultadoConfig =
  | { ok: true; config: ConfigEmail; avisos: string[] }
  | { ok: false; config: ConfigEmail; motivos: string[] }

const EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

/**
 * Espejo local de `esFechaISO`: la capa de correo se mantiene sin importar
 * `@/lib/validations/cita` para que el bundle del worker no dependa del
 * alias `@/*` de Next.
 */
function fechaIsoValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const fecha = new Date(`${valor}T00:00:00Z`)
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor
}

/**
 * Acepta una fecha (`2026-12-04`) o un instante ISO 8601 completo
 * (`2026-12-04T09:00:00Z`). Devuelve siempre un instante con offset, para
 * que la comparación con `created_at` no dependa de la zona del servidor.
 */
function normalizarDesde(valor: string | undefined): { iso: string | null; invalido: boolean } {
  const bruto = valor?.trim()
  if (!bruto) return { iso: null, invalido: false }

  if (/^\d{4}-\d{2}-\d{2}$/.test(bruto)) {
    if (!fechaIsoValida(bruto)) return { iso: null, invalido: true }
    return { iso: `${bruto}T00:00:00.000Z`, invalido: false }
  }

  if (!/^\d{4}-\d{2}-\d{2}T/.test(bruto)) return { iso: null, invalido: true }
  const instante = Date.parse(bruto)
  if (Number.isNaN(instante)) return { iso: null, invalido: true }
  return { iso: new Date(instante).toISOString(), invalido: false }
}

function enteroEnviron(nombre: string, defecto: string, min: number, max: number): number {
  const bruto = process.env[nombre]?.trim()
  const valor = bruto ? Number.parseInt(bruto, 10) : Number.NaN
  if (!Number.isInteger(valor)) return Number.parseInt(defecto, 10)
  return Math.min(max, Math.max(min, valor))
}

function zonaHorariaValida(valor: string | undefined): string | null {
  const bruto = valor?.trim()
  if (!bruto) return null
  try {
    new Intl.DateTimeFormat('es-ES', { timeZone: bruto }).format(new Date())
    return bruto
  } catch {
    return null
  }
}

function direccionValida(valor: string | undefined): string | null {
  const bruto = valor?.trim()
  if (!bruto) return null
  const limpio = bruto.replace(/^[^<]*<|>$/g, '').trim()
  return EMAIL_REGEX.test(limpio) ? bruto : null
}

export function leerConfigEmail(): ResultadoConfig {
  const habilitado = process.env.EMAIL_SEND_ENABLED?.trim() === 'true'
  const desde = normalizarDesde(process.env.EMAIL_SEND_AFTER)
  const proveedorCrudo = process.env.EMAIL_PROVIDER?.trim().toLowerCase() ?? ''

  const config: ConfigEmail = {
    habilitado,
    proveedor: proveedorCrudo || 'resend',
    reenviarApiKey: process.env.RESEND_API_KEY?.trim() ?? '',
    from: process.env.EMAIL_FROM?.trim() ?? '',
    replyTo: direccionValida(process.env.EMAIL_REPLY_TO),
    siteUrl: origenDelSitio(),
    zonaHoraria: zonaHorariaValida(process.env.BUSINESS_TIME_ZONE),
    desdeIso: desde.iso,
    desdeCrudo: process.env.EMAIL_SEND_AFTER?.trim() || null,
    maxIntentos: enteroEnviron('EMAIL_MAX_INTENTOS', '3', 1, 3),
    retrasoBaseMs: enteroEnviron('EMAIL_RETRASO_MS', '300000', 60_000, 3_600_000),
  }

  // Los motivos se calculan SIEMPRE: en modo simulación se reportan como
  // `avisos` (visibles sin bloquear), en modo envío bloquean la corrida.
  const motivos: string[] = []
  if (proveedorCrudo && proveedorCrudo !== 'resend') {
    motivos.push(`EMAIL_PROVIDER="${proveedorCrudo}" no está soportado: sólo se integra resend.`)
  }
  if (!config.reenviarApiKey) motivos.push('Falta RESEND_API_KEY.')
  if (!direccionValida(config.from)) motivos.push('EMAIL_FROM no es una dirección válida.')
  if (process.env.EMAIL_REPLY_TO?.trim() && !config.replyTo) {
    motivos.push('EMAIL_REPLY_TO no es una dirección válida.')
  }
  if (!config.siteUrl) motivos.push('Falta SITE_URL o no es una URL absoluta válida.')
  if (!process.env.CITA_ACEPTACION_SECRET?.trim()) {
    motivos.push('Falta CITA_ACEPTACION_SECRET: sin ella no se firma el enlace de aceptación.')
  }
  if (!config.zonaHoraria) {
    motivos.push('Falta BUSINESS_TIME_ZONE o la zona horaria no es válida.')
  }
  if (desde.invalido) {
    motivos.push('EMAIL_SEND_AFTER no es una fecha ISO 8601 válida (AAAA-MM-DD o instante ISO).')
  } else if (!config.desdeIso) {
    motivos.push(
      'Falta EMAIL_SEND_AFTER: sin fecha de activación se enviaría el correo histórico.',
    )
  }

  // El `config` se devuelve también en el fallo: así `EMAIL_SEND_AFTER`
  // sigue filtrando aunque el resto de la configuración esté incompleta.
  if (habilitado) {
    return motivos.length > 0
      ? { ok: false, config, motivos }
      : { ok: true, config, avisos: [] }
  }
  return { ok: true, config, avisos: motivos }
}
