import type { BorradorCorreo, CitaCorreo } from '../contract.ts'
import { cuando, nombreMascota, referencia, servicioDe, urlDelSitio } from './comunes.ts'
import { renderizar } from './base.ts'

/** Correo interno a la clínica con una solicitud nueva (sin saludo personal). */
export function plantillaAvisoAdmin(cita: CitaCorreo): BorradorCorreo {
  const { fecha, hora } = cuando(cita)
  const ref = referencia(cita)
  const panel = urlDelSitio('/admin')

  return renderizar({
    tipo: 'aviso_admin',
    asunto: `Nueva solicitud de cita · ${ref} · ${nombreMascota(cita)}`,
    titulo: 'Hay una nueva solicitud de cita.',
    parrafos: [
      `${cita.propietario_nombre.trim()} ha pedido una cita para ${nombreMascota(cita)}. Hay que revisarla y gestionarla desde el panel.`,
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
    ...(panel ? { cta: { etiqueta: 'Abrir panel de citas', url: panel } } : {}),
    nota: 'Este aviso es interno: no lo reenvíes al cliente.',
  })
}
