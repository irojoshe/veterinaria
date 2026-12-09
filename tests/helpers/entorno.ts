/** Control del entorno de correo para pruebas: limpia, fija y restaura. */

const CLAVES = [
  'EMAIL_SEND_ENABLED',
  'EMAIL_PROVIDER',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'EMAIL_REPLY_TO',
  'SITE_URL',
  'BUSINESS_TIME_ZONE',
  'EMAIL_SEND_AFTER',
  'CITA_ACEPTACION_SECRET',
  'EMAIL_MAX_INTENTOS',
  'EMAIL_RETRASO_MS',
] as const

const original = new Map<string, string | undefined>(
  CLAVES.map((clave) => [clave, process.env[clave]]),
)

export function limpiarEntorno(): void {
  for (const clave of CLAVES) delete process.env[clave]
}

export function restaurarEntorno(): void {
  for (const [clave, valor] of original) {
    if (valor === undefined) delete process.env[clave]
    else process.env[clave] = valor
  }
}

/**
 * Configuración mínima VÁLIDA para modo simulación (habilitado=false).
 * Los secretos igualmente se declaran para que el render no se queje.
 */
export function entornoSimulacion(): void {
  limpiarEntorno()
  process.env.EMAIL_SEND_ENABLED = 'false'
  process.env.EMAIL_FROM = 'clinica@example.com'
  process.env.SITE_URL = 'https://example.com'
  process.env.BUSINESS_TIME_ZONE = 'America/Argentina/Buenos_Aires'
  process.env.EMAIL_SEND_AFTER = '2026-12-05'
  process.env.CITA_ACEPTACION_SECRET = 's'.repeat(40)
}

/** Configuración mínima VÁLIDA para modo envío (habilitado=true). */
export function entornoEnvio(): void {
  entornoSimulacion()
  process.env.EMAIL_SEND_ENABLED = 'true'
  process.env.RESEND_API_KEY = 're_test_falso'
}
