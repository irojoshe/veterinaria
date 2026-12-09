import type { BorradorCorreo, CitaCorreo } from '../contract'
import { cuando, nombreMascota, nombrePersona, referencia, servicioDe, urlDelSitio } from './comunes'
import { renderizar } from './base'

/** Correo al cliente recordándole la cita del día siguiente. */
export function plantillaRecordatorio(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)
  const contacto = urlDelSitio('/contacto')

  return renderizar({
    tipo: 'recordatorio',
    asunto: `Mañana tienes cita · ${ref}`,
    saludo: `Hola ${nombrePersona(cita)},`,
    titulo: 'Mañana tienes una cita.',
    parrafos: [
      `Mañana ${nombreMascota(cita)} tiene cita con nosotros. Te esperamos a las ${hora}.`,
      'Si no puedes venir, avísanos cuanto antes.',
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
