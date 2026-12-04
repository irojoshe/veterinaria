import type { BorradorCorreo, CitaCorreo } from '../contract'
import { cuando, nombreMascota, referencia, servicioDe } from './comunes'
import { renderizar } from './base'

/** Correo interno a la clínica con una solicitud nueva. */
export function plantillaAvisoAdmin(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)

  return renderizar({
    asunto: `Nueva solicitud de cita · ${ref} · ${nombreMascota(cita)}`,
    titulo: 'Nueva solicitud de cita',
    parrafos: [
      `${cita.propietario_nombre.trim()} ha pedido una cita para ${nombreMascota(cita)}.`,
      'Pendiente de confirmar desde el panel de administración.',
    ],
    datos: [
      ['Referencia', ref],
      ['Cliente', cita.propietario_nombre.trim()],
      ['Teléfono', cita.propietario_telefono?.trim() || '—'],
      ['Mascota', nombreMascota(cita)],
      ['Servicio', servicioDe(cita)],
      ['Fecha pedida', fecha],
      ['Hora pedida', hora],
    ],
    nota: 'Este aviso es interno: no lo reenvíes al cliente.',
  })
}
