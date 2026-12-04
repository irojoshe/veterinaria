import { verificarAceptacion } from '@/lib/auth/aceptacion-token'
import { createSupabaseAdminClient } from '@/lib/supabase/server'
import { normalizeCitaStatus } from '@/lib/services/citas'
import type { EstadoCita } from '@/lib/types'

const COLUMNAS =
  'id, estado, fecha, hora, fecha_propuesta, hora_propuesta, ' +
  'duracion_minutos_snapshot, mascota_nombre, propietario_nombre, ' +
  'propietario_telefono, servicios(nombre)'

export const DURACION_POR_DEFECTO = 30

export const MENSAJE_OCUPADO =
  'Ese horario acaba de ocuparse, así que la cita no se ha confirmado. ' +
  'Escríbenos por WhatsApp o llámanos y buscamos otro hueco.'

export const MENSAJE_ENLACE_INVALIDO = 'Este enlace no es válido o ya no está vigente.'

export const MENSAJE_YA_ACEPTADA =
  'Esta cita ya está confirmada; el enlace deja de ser válido.'

export const MENSAJE_SIN_PROPUESTA = 'Esta cita no tiene ninguna propuesta pendiente de aceptación.'

/** Petición rechazada por datos inválidos: mensaje genérico, sin detalle interno. */
export const MENSAJE_INVALID_DATA =
  'La solicitud recibida no es válida. Vuelve a abrir el enlace tal como te lo enviamos.'

export interface CitaAceptacion {
  id: string
  estado: EstadoCita
  fecha: string
  hora: string
  fecha_propuesta: string | null
  hora_propuesta: string | null
  duracion_minutos_snapshot: number | null
  mascota_nombre: string
  propietario_nombre: string
  propietario_telefono: string
  servicio_nombre: string | null
}

export type CodigoAceptacion =
  | 'ok'
  | 'ocupado'
  | 'invalido'
  | 'invalida'
  | 'aceptada'
  | 'sin_propuesta'
  | 'error'

export type LecturaAceptacion =
  | { ok: true; codigo: 'ok'; cita: CitaAceptacion }
  | { ok: false; codigo: CodigoAceptacion; error: string }

interface Fila {
  [clave: string]: unknown
}

function nuloAString(valor: unknown): string | null {
  return valor === null || valor === undefined ? null : String(valor)
}

export function mapearCitaAceptacion(fila: Fila): CitaAceptacion {
  const duracion = fila.duracion_minutos_snapshot
  const servicios = fila.servicios as { nombre?: unknown } | null

  return {
    id: String(fila.id),
    estado: normalizeCitaStatus(String(fila.estado)),
    fecha: String(fila.fecha),
    hora: String(fila.hora),
    fecha_propuesta: nuloAString(fila.fecha_propuesta),
    hora_propuesta: nuloAString(fila.hora_propuesta),
    duracion_minutos_snapshot:
      duracion === null || duracion === undefined ? null : Number(duracion),
    mascota_nombre: String(fila.mascota_nombre),
    propietario_nombre: String(fila.propietario_nombre),
    propietario_telefono: String(fila.propietario_telefono),
    servicio_nombre: nuloAString(servicios?.nombre),
  }
}

async function buscarCita(id: string): Promise<CitaAceptacion | null> {
  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase
    .from('citas')
    .select(COLUMNAS)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    console.error('[citas] buscarCita:', error.message)
    throw new Error('No se pudo leer la cita. Inténtalo de nuevo en unos minutos.')
  }

  if (!data) return null
  return mapearCitaAceptacion(data as unknown as Fila)
}

/**
 * Valida el enlace de aceptación. Sólo es válido mientras la cita siga
 * `reprogramada` y el token coincida con la propuesta vigente, así que
 * cualquier cambio posterior lo invalida sin guardar nada en la base.
 *
 * Es la ÚNICA puerta de lectura de una cita por id: exige el token HMAC.
 * No existe ninguna lectura pública por UUID.
 */
export async function leerCitaAceptacion(
  id: string,
  token: string,
): Promise<LecturaAceptacion> {
  let cita: CitaAceptacion | null

  try {
    cita = await buscarCita(id)
  } catch (err) {
    return {
      ok: false,
      codigo: 'error',
      error: err instanceof Error ? err.message : MENSAJE_ENLACE_INVALIDO,
    }
  }

  if (!cita) return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_INVALIDO }

  // El estado manda antes que la propuesta: al aceptar se limpia, y
  // un enlace ya usado debe explicar que la cita quedó confirmada.
  if (cita.estado === 'confirmada') {
    return { ok: false, codigo: 'aceptada', error: MENSAJE_YA_ACEPTADA }
  }
  if (cita.estado !== 'reprogramada') {
    return { ok: false, codigo: 'sin_propuesta', error: MENSAJE_SIN_PROPUESTA }
  }
  if (!cita.fecha_propuesta || !cita.hora_propuesta) {
    return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_INVALIDO }
  }

  if (!verificarAceptacion(cita.id, cita.fecha_propuesta, cita.hora_propuesta, token)) {
    return { ok: false, codigo: 'invalido', error: MENSAJE_ENLACE_INVALIDO }
  }

  return { ok: true, codigo: 'ok', cita }
}
