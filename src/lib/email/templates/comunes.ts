import { formatCitaDate, formatCitaTime, getCitaReference } from '../../types/index.ts'
import type { CitaCorreo } from '../contract.ts'

/**
 * Datos comunes de todos los correos. Se leen de la fila `citas`, no de
 * `payload`: los registros antiguos tienen `payload: {}` y la columna
 * `citas` es la fuente autoritativa.
 */

export function referencia(cita: CitaCorreo): string {
  return getCitaReference(cita.id)
}

export function nombreMascota(cita: CitaCorreo): string {
  return cita.mascota_nombre?.trim() || 'tu mascota'
}

export function servicioDe(cita: CitaCorreo): string {
  return cita.servicio_nombre?.trim() || 'consulta'
}

export function cuando(cita: CitaCorreo): { fecha: string; hora: string } {
  return { fecha: formatCitaDate(cita.fecha), hora: formatCitaTime(cita.hora) }
}

export function cuandoPropuesto(cita: CitaCorreo): { fecha: string; hora: string } | null {
  if (!cita.fecha_propuesta || !cita.hora_propuesta) return null
  return {
    fecha: formatCitaDate(cita.fecha_propuesta),
    hora: formatCitaTime(cita.hora_propuesta),
  }
}

export function nombrePersona(cita: CitaCorreo): string {
  return cita.propietario_nombre.trim().split(' ')[0] || 'Hola'
}

/**
 * URL absoluta a una ruta que YA existe en el sitio. Sin `SITE_URL`
 * devuelve `null` y el CTA se omite: nunca se inventan enlaces.
 */
export function urlDelSitio(ruta: string): string | null {
  const base = (process.env.SITE_URL ?? '').trim().replace(/\/+$/, '')
  if (!base) return null
  return `${base}${ruta}`
}
