import type { Negocio } from '@/lib/types'

function soloDigitos(valor: string | null | undefined): string {
  return String(valor ?? '').replace(/\D/g, '')
}

/** Enlace de WhatsApp al número real de la clínica con un mensaje preparado. */
export function enlaceWhatsApp(negocio: Negocio, mensaje: string): string {
  const numero = soloDigitos(negocio.whatsapp) || soloDigitos(negocio.telefono)
  if (!numero) return ''
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
}

export function enlaceTelefono(negocio: Negocio): string {
  const numero = soloDigitos(negocio.telefono)
  return numero ? `tel:+${numero}` : ''
}

export function mensajeDeContacto(referencia: string, mascota: string): string {
  const detalle = mascota ? ` (${mascota})` : ''
  return `Hola, sobre mi cita ${referencia}${detalle} quiero hablar de la reprogramación propuesta.`
}
