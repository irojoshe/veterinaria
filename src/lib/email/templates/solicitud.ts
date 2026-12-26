import type { BorradorCorreo, CitaCorreo } from '../contract.ts'
import { cuando, nombreMascota, nombrePersona, referencia, servicioDe } from './comunes.ts'
import { renderizar } from './base.ts'

/** Correo al cliente cuando la clínica recibe su solicitud. */
export function plantillaSolicitudRecibida(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)

  return renderizar({
    tipo: 'solicitud_recibida',
    asunto: `Solicitud de cita recibida · ${ref}`,
    saludo: `Hola ${nombrePersona(cita)},`,
    titulo: 'Hemos recibido tu solicitud.',
    parrafos: [
      `Hemos recibido tu solicitud para ${nombreMascota(cita)}. Ahora la revisamos y te confirmamos el horario por correo.`,
      'Todavía no es una reserva confirmada.',
    ],
    datos: [
      ['Referencia', ref],
      ['Mascota', nombreMascota(cita)],
      ['Servicio', servicioDe(cita)],
      ['Fecha pedida', fecha],
      ['Hora pedida', hora],
    ],
    nota: 'Si algo no es correcto, responde a este correo o llámanos.',
  })
}
