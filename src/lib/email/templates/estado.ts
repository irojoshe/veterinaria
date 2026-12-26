import type { BorradorCorreo, CitaCorreo } from '../contract.ts'
import { cuando, cuandoPropuesto, nombreMascota, nombrePersona, referencia, servicioDe, urlDelSitio } from './comunes.ts'
import { renderizar } from './base.ts'

/** Correo al cliente cuando la clínica confirma la cita. */
export function plantillaConfirmacion(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)
  const contacto = urlDelSitio('/contacto')

  return renderizar({
    tipo: 'confirmacion',
    asunto: `Cita confirmada · ${ref}`,
    saludo: `Hola ${nombrePersona(cita)},`,
    titulo: 'Tu cita está confirmada.',
    parrafos: [
      `La cita de ${nombreMascota(cita)} está confirmada. Te esperamos el ${fecha} a las ${hora}.`,
      'Si no puedes ir, avísanos con antelación para ofrecer el hueco a otra persona.',
    ],
    datos: [
      ['Referencia', ref],
      ['Mascota', nombreMascota(cita)],
      ['Servicio', servicioDe(cita)],
      ['Fecha', fecha],
      ['Hora', hora],
    ],
    ...(contacto ? { cta: { etiqueta: 'Contactar con la clínica', url: contacto } } : {}),
  })
}

/**
 * Correo al cliente con la propuesta de reprogramar y el enlace para
 * revisarla. El token firmado se conserva exactamente como lo genera el
 * worker: no se reconstruye ni se altera.
 */
export function plantillaModificacion(cita: CitaCorreo, enlace: string): BorradorCorreo {
  const actual = cuando(cita)
  const propuesta = cuandoPropuesto(cita)
  const ref = referencia(cita)

  return renderizar({
    tipo: 'modificacion',
    asunto: `Propuesta de nueva hora · ${ref}`,
    saludo: `Hola ${nombrePersona(cita)},`,
    titulo: 'Tenemos una propuesta para tu cita.',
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
    cta: { etiqueta: 'Revisar propuesta', url: enlace },
    nota: 'Este enlace es personal y caduca cuando la propuesta cambia. No lo compartas.',
  })
}

/** Correo al cliente cuando la clínica cancela la cita. */
export function plantillaCancelacion(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)
  const motivo = cita.motivo_cancelacion?.trim()
  const nueva = urlDelSitio('/cita')

  return renderizar({
    tipo: 'cancelacion',
    asunto: `Cita cancelada · ${ref}`,
    saludo: `Hola ${nombrePersona(cita)},`,
    titulo: 'Tu cita ha sido cancelada.',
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
    ...(nueva ? { cta: { etiqueta: 'Solicitar otra cita', url: nueva } } : {}),
  })
}
