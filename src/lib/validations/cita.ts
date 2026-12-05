import { z } from 'zod'
import type { EstadoCita } from '@/lib/types'

/**
 * Fase 2 — máquina de transiciones permitidas de una cita.
 * Tabla cerrada: fuera de estas filas no existe ninguna transición.
 * Se comparte entre el Server Action (validación) y la UI (botones).
 */
export const TRANSICIONES_CITA: Record<EstadoCita, readonly EstadoCita[]> = {
  pendiente:    ['confirmada', 'reprogramada', 'cancelada'],
  reprogramada: ['confirmada', 'cancelada'],
  confirmada:   [],
  atendida:     [],
  cancelada:    [],
}

/**
 * Destinos que acepta el Server Action genérico de cambio de estado.
 * `reprogramada` no aparece aquí porque exige fecha y hora propuestas,
 * así que tiene su propio action y su propio schema.
 */
export const ESTADOS_DESTINO_CITA = ['confirmada', 'cancelada'] as const

export type EstadoDestinoCita = (typeof ESTADOS_DESTINO_CITA)[number]

export function puedeTransicionar(actual: EstadoCita, nuevo: EstadoCita): boolean {
  return TRANSICIONES_CITA[actual].includes(nuevo)
}

/** Normaliza `HH:MM` a `HH:MM:SS`, el formato de la columna `time` de Postgres. */
export function normalizarHora(hora: string): string {
  return hora.length === 5 ? `${hora}:00` : hora
}

const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/

/**
 * UUID de cita aceptado en formularios y en la query string de la ruta
 * pública de aceptación. Una única definición para toda la capa de validación
 * del módulo.
 */
export const UUID_CITA_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Fecha ISO de calendario real.
 *
 * `Date.parse('2026-02-30')` devuelve un timestamp en vez de fallar, así que
 * sólo con el round-trip se detectan fechas imposibles antes de mandarlas a
 * Postgres, donde provocarían un error de casteo con un mensaje genérico.
 */
export function esFechaISO(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false

  const dia = new Date(`${valor}T00:00:00Z`)
  if (Number.isNaN(dia.getTime())) return false

  return dia.toISOString().slice(0, 10) === valor
}

export const reprogramarSchema = z.object({
  id: z.string().uuid('ID de cita inválido.'),
  fecha: z
    .string()
    .min(1, 'Indica la nueva fecha.')
    .refine(esFechaISO, 'Fecha no válida.'),
  hora: z.string().regex(HORA_REGEX, 'Hora no válida.'),
})

export type ReprogramarValues = z.infer<typeof reprogramarSchema>

export const citaSchema = z.object({
  // Sobre ti
  nombre:  z.string().min(2, 'Indica tu nombre completo.'),
  telefono: z
    .string()
    .regex(/^\+?[\d\s\-]{9,15}$/, 'Formato de teléfono no válido.'),
  email: z.string().email('Introduce un email válido.'),

  // Tu mascota
  mascota_nombre: z.string().min(1, 'Indica el nombre de tu mascota.'),
  especie:        z.string().min(1, 'Selecciona la especie.'),
  raza:           z.string().optional(),
  sexo:           z.string().optional(),
  fecha_nacimiento: z.string().optional(),
  microchip:      z.string().optional(),

  // Preferencias de cita
  servicio:       z.string().min(1, 'Selecciona un servicio.'),
  fecha_preferida: z
    .string()
    .min(1, 'Indica una fecha preferida.')
    .refine(esFechaISO, 'Fecha no válida.'),
  hora_preferida: z.string().regex(HORA_REGEX, 'Hora no válida.'),
  motivo:         z.string().min(10, 'Describe brevemente el motivo (mín. 10 caracteres).'),

  // Privacidad
  acepta_privacidad: z
    .boolean()
    .refine((v) => v === true, 'Debes aceptar el aviso de privacidad.'),

  // Honeypot — debe estar vacío
  _hp: z.string().max(0),
})

export type CitaFormValues = z.infer<typeof citaSchema>
