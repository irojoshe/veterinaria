import type { BorradorCorreo, CitaCorreo } from '../contract'
import { cuando, nombreMascota, nombrePersona, referencia, servicioDe } from './comunes'
import { renderizar } from './base'

/** Correo al cliente recordándole la cita del día siguiente. */
export function plantillaRecordatorio(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)

  return renderizar({
    asunto: `Mañana tienes cita · ${ref}`,
    titulo: `Hola ${nombrePersona(cita)},`,
    parrafos: [
      `Mañana ${nombreMascota(cita)} tiene cita con nosotros. Te esperamos.`,
      'Si no puedes venir, avísanos cuanto antes.',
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
