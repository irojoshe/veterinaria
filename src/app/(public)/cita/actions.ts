'use server'

import { redirect } from 'next/navigation'
import { TOKEN_ACEPTACION_REGEX } from '@/lib/auth/aceptacion-token'
import { aceptarReprogramacion } from '@/lib/services/citas-aceptacion-confirmar'
import { crearSolicitudCita } from '@/lib/services/citas-solicitud'
import { getCitaReference } from '@/lib/types'
import { citaSchema, UUID_CITA_REGEX } from '@/lib/validations/cita'

export interface ActionResult {
  success: boolean
  error?: string
}

const MENSAJE_PENDIENTE =
  'Ya hay una solicitud pendiente con este correo. Cuando la clínica la ' +
  'revisa, recibirás una respuesta: no hace falta enviarla otra vez.'

const MENSAJE_CLAVE =
  'No se pudo preparar la solicitud. Recarga la página e inténtalo de nuevo.'

function normalizarEmail(valor: unknown): string {
  return String(valor ?? '').trim().toLowerCase()
}

export async function crearCita(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  // Capa 2 — honeypot: respuesta genérica, sin consultar ni insertar en Supabase.
  if (formData.get('_hp')) {
    return { success: true }
  }

  // Capa 3 — clave estable de la operación; un reintento reutiliza la misma.
  const submissionKey = String(formData.get('submission_key') ?? '').trim()
  if (!UUID_CITA_REGEX.test(submissionKey)) {
    return { success: false, error: MENSAJE_CLAVE }
  }

  const raw = {
    nombre:            formData.get('nombre'),
    telefono:          formData.get('telefono'),
    email:             normalizarEmail(formData.get('email')),
    mascota_nombre:    formData.get('mascota_nombre'),
    especie:           formData.get('especie'),
    raza:              formData.get('raza') ?? '',
    sexo:              formData.get('sexo') ?? '',
    fecha_nacimiento:  formData.get('fecha_nacimiento') ?? '',
    microchip:         formData.get('microchip') ?? '',
    servicio:          formData.get('servicio'),
    fecha_preferida:   formData.get('fecha_preferida'),
    hora_preferida:    formData.get('hora_preferida'),
    motivo:            formData.get('motivo'),
    acepta_privacidad: formData.get('acepta_privacidad') === 'true',
    _hp:               String(formData.get('_hp') ?? ''),
  }

  const parsed = citaSchema.safeParse(raw)

  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message ?? 'Revisa los campos del formulario.'
    return { success: false, error: first }
  }

  const datos = parsed.data

  const resultado = await crearSolicitudCita({
    submissionKey,
    servicioSlug: datos.servicio,
    propietarioNombre: datos.nombre.trim(),
    propietarioTelefono: datos.telefono.trim(),
    propietarioEmail: datos.email,
    mascotaNombre: datos.mascota_nombre.trim(),
    mascotaEspecie: datos.especie.trim(),
    fecha: datos.fecha_preferida,
    hora: datos.hora_preferida,
    motivo: datos.motivo.trim(),
  })

  if (resultado.status === 'pendiente') {
    return { success: false, error: MENSAJE_PENDIENTE }
  }

  if (resultado.status === 'error') {
    return { success: false, error: resultado.message }
  }

  const ref = getCitaReference(resultado.citaId)
  const nombre = encodeURIComponent(datos.nombre)

  redirect(`/cita/confirmacion?ref=${encodeURIComponent(ref)}&nombre=${nombre}`)
}

/**
 * Fase 4 — aceptación de la propuesta de reprogramación.
 * El GET de la página nunca modifica la cita; esta única acción lo hace,
 * tras validar el token contra la propuesta vigente y delegar el resto
 * a la RPC `aceptar_reprogramacion`. Post/Redirect/Get: el resultado se
 * muestra en una petición de lectura con un código fijo, sin mensajes
 * arbitrarios en la URL.
 *
 * Fase 6 — el redirect de éxito vuelve a transportar UUID, token y la
 * propuesta firmada (`fp`/`hp`), porque la pantalla de resultado debe
 * revalidar el HMAC ANTES de leer la cita y exigir estado `confirmada`.
 * Sin esos parámetros no hay ninguna lectura ni ningún éxito: el UUID por
 * sí solo no es un mecanismo de autorización.
 */
export async function aceptarPropuesta(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '').trim()
  const token = String(formData.get('t') ?? '').trim()

  if (!UUID_CITA_REGEX.test(id) || !TOKEN_ACEPTACION_REGEX.test(token.toLowerCase())) {
    redirect('/cita/aceptar?r=invalido')
  }

  const { codigo, fecha, hora } = await aceptarReprogramacion(id, token)

  if (codigo === 'ok') {
    if (!fecha || !hora) redirect('/cita/aceptar?r=error')

    const consulta = new URLSearchParams({
      r: 'ok',
      id,
      t: token.toLowerCase(),
      fp: fecha,
      hp: hora,
    })
    redirect(`/cita/aceptar?${consulta.toString()}`)
  }

  redirect(`/cita/aceptar?r=${encodeURIComponent(codigo)}`)
}
