/**
 * Ventana de los recordatorios: el día siguiente en la zona horaria del
 * negocio, tomada de `admins.zona_horaria` (ver T4 de la fase 3).
 *
 * Se calcula con `Intl` sobre la zona indicada y no con la zona del
 * servidor: los cron se ejecutan en UTC y usar la hora del host desplazaría
 * el recordatorio a la medianoche equivocada. Tampoco se asume
 * `Europe/Madrid`.
 *
 * La ventana es el calendario de mañana, de 00:00 a 00:00 del día
 * siguiente (semiabierta): una cita de hoy NO recorde "mañana", sólo las
 * de mañana.
 */

export interface InstanteLocal {
  fecha: string
  hora: string
}

export interface VentanaRecordatorio {
  desde: InstanteLocal
  hasta: InstanteLocal
}

export function enZona(ahora: Date, zona: string): InstanteLocal {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora)

  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '00'
  return {
    fecha: `${valor('year')}-${valor('month')}-${valor('day')}`,
    hora: `${valor('hour')}:${valor('minute')}`,
  }
}

/** Marca comparable a precisión de minuto: `YYYY-MM-DD HH:MM`. */
export function instante(c: InstanteLocal): string {
  return `${c.fecha} ${c.hora.slice(0, 5)}`
}

/** Columnas mínimas para generar un recordatorio; sin `SELECT *`. */
export const COLUMNAS_CITA_RECORDATORIO =
  `id, fecha, hora, mascota_nombre, servicio_nombre_snapshot, propietario_nombre, propietario_email` as const

/** Suma días a una fecha calendario `AAAA-MM-DD` sin tocar la hora. */
function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const resultado = new Date(Date.UTC(anio, mes - 1, dia) + dias * 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${resultado.getUTCFullYear()}-${pad(resultado.getUTCMonth() + 1)}-${pad(resultado.getUTCDate())}`
}

/**
 * `zona`: `admins.zona_horaria` del administrador más recientemente
 * verificado. `null` ⇒ `null`: sin zona verificada no se calcula la
 * ventana (no se inventa ninguna).
 */
export function ventanaDiaSiguiente(ahora: Date, zona: string | null): VentanaRecordatorio | null {
  if (!zona) return null

  const hoy = enZona(ahora, zona).fecha
  return {
    desde: { fecha: sumarDias(hoy, 1), hora: '00:00' },
    hasta: { fecha: sumarDias(hoy, 2), hora: '00:00' },
  }
}
