import type { BorradorCorreo, CitaCorreo } from '../contract'
import { cuando, cuandoPropuesto, nombreMascota, nombrePersona, referencia, servicioDe } from './comunes'
import { renderizar } from './base'

/** Correo al cliente cuando la clínica confirma la cita. */
export function plantillaConfirmacion(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)

  return renderizar({
    asunto: `Cita confirmada · ${ref}`,
    titulo: `Hola ${nombrePersona(cita)},`,
    parrafos: [
      `La cita de ${nombreMascota(cita)} está confirmada. Te esperamos.`,
      'Si no puedes ir, avísanos con antelación para ofrecer el hueco a otra persona.',
    ],
    datos: [
      ['Referencia', ref],
      ['Mascota', nombreMascota(cita)],
      ['Servicio', servicioDe(cita)],
      ['Fecha', fecha],
      ['Hora', hora],
    ],
  })
}

/**
 * Correo al cliente con la propuesta de reprogramar y el enlace para
 * aceptarla. El enlace se construye en el worker, nunca en la RPC.
 */
export function plantillaModificacion(cita: CitaCorreo, enlace: string): BorradorCorreo {
  const actual = cuando(cita)
  const propuesta = cuandoPropuesto(cita)
  const ref = referencia(cita)

  return renderizar({
    asunto: `Propuesta de nueva hora · ${ref}`,
    titulo: `Hola ${nombrePersona(cita)},`,
    parrafos: [
      `Queremos mover la cita de ${nombreMascota(cita)} a otro horario. Confírmalo tú con un clic.`,
      'Hasta que no lo aceptes, la cita sigue en su horario actual.',
    ],
    datos: [
      ['Referencia', ref],
      ['Horario actual', `${actual.fecha} · ${actual.hora}`],
      ['Nueva propuesta', propuesta ? `${propuesta.fecha} · ${propuesta.hora}` : '—'],
      ['Servicio', servicioDe(cita)],
    ],
    cta: { etiqueta: 'Aceptar esta propuesta', url: enlace },
    nota: 'Este enlace es personal y caduca cuando la propuesta cambia. No lo compartas.',
  })
}

/** Correo al cliente cuando la clínica cancela la cita. */
export function plantillaCancelacion(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)
  const motivo = cita.motivo_cancelacion?.trim()

  return renderizar({
    asunto: `Cita cancelada · ${ref}`,
    titulo: `Hola ${nombrePersona(cita)},`,
    parrafos: [
      `Hemos cancelado la cita de ${nombreMascota(cita)} del ${fecha} a las ${hora}.`,
      motivo
        ? `Motivo: ${motivo}`
        : 'Si quieres, pide otra hora respondiendo a este correo o llamándonos.',
    ],
    datos: [
      ['Referencia', ref],
      ['Mascota', nombreMascota(cita)],
      ['Servicio', servicioDe(cita)],
      ['Fecha cancelada', fecha],
      ['Hora cancelada', hora],
    ],
  })
}
