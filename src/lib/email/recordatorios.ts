import type { SupabaseClient } from '../supabase/node.ts'
import type { ConfigEmail } from './config.ts'
import {
  COLUMNAS_CITA_RECORDATORIO,
  instante,
  ventanaDiaSiguiente,
} from './ventana.ts'

/**
 * Generación de los recordatorios de las citas de MAÑANA (día siguiente en
 * la zona horaria del negocio, tomada de `admins.zona_horaria`).
 *
 * Sólo para citas `confirmada`. El evento es idempotente por
 * `event_key = cita:<uuid>:recordatorio`, que tiene `ON CONFLICT DO NOTHING`
 * en la base, así que un segundo worker no duplica nada.
 *
 * Zona horaria (T4 fase 3): una sola query a `admins`, fila más
 * recientemente verificada (`zona_horaria_verificada_at DESC NULLS LAST`).
 * Sin zona verificada la corrida se omite: no se inventa ninguna.
 */

export interface InformeRecordatorios {
  modo: 'simulacion' | 'escritura' | 'omitido'
  candidatas: number
  generados: number
  motivos: string[]
}

export async function generarRecordatorios(
  supabase: SupabaseClient,
  config: ConfigEmail,
  ahora = new Date(),
): Promise<InformeRecordatorios> {
  const informe: InformeRecordatorios = {
    modo: 'simulacion',
    candidatas: 0,
    generados: 0,
    motivos: [],
  }

  // Una sola query: la zona del administrador más recientemente verificado
  // (con dos administradores, la última verificada manda).
  const { data: admin, error: errorAdmin } = await supabase
    .from('admins')
    .select('zona_horaria')
    .order('zona_horaria_verificada_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()

  if (errorAdmin) {
    informe.modo = 'omitido'
    informe.motivos.push(
      `No se pudo leer la zona horaria del administrador: ${errorAdmin.message}`,
    )
    return informe
  }

  const ventana = ventanaDiaSiguiente(ahora, admin?.zona_horaria ?? null)
  if (!ventana) {
    informe.modo = 'omitido'
    informe.motivos.push(
      'Sin zona horaria verificada del administrador: no se calcula la ventana del día siguiente.',
    )
    return informe
  }

  const { data, error } = await supabase
    .from('citas')
    .select(COLUMNAS_CITA_RECORDATORIO)
    .eq('estado', 'confirmada')
    .gte('fecha', ventana.desde.fecha)
    .lt('fecha', ventana.hasta.fecha)
    .order('fecha', { ascending: true })
    .order('hora', { ascending: true })
    .limit(200)

  if (error) {
    informe.modo = 'omitido'
    informe.motivos.push(`No se pudieron leer las citas confirmadas: ${error.message}`)
    return informe
  }

  const desde = instante(ventana.desde)
  const hasta = instante(ventana.hasta)
  const candidatas = (data ?? []).filter((cita) => {
    const marca = instante(cita)
    return marca >= desde && marca < hasta
  })
  informe.candidatas = candidatas.length

  if (!config.habilitado) {
    informe.motivos.push(
      'EMAIL_SEND_ENABLED no es "true": sólo se cuentan las citas, no se crea ninguna notificación.',
    )
    return informe
  }

  informe.modo = 'escritura'
  if (candidatas.length === 0) return informe

  const claves = candidatas.map((cita) => `cita:${cita.id}:recordatorio`)
  const { data: existentes, error: errorLectura } = await supabase
    .from('notificaciones')
    .select('event_key')
    .in('event_key', claves)

  if (errorLectura) {
    informe.modo = 'omitido'
    informe.motivos.push(`No se pudieron leer los recordatorios existentes: ${errorLectura.message}`)
    return informe
  }

  const yaCreadas = new Set((existentes ?? []).map((fila) => String(fila.event_key)))

  for (const cita of candidatas) {
    const eventKey = `cita:${cita.id}:recordatorio`
    if (yaCreadas.has(eventKey)) continue

    if (!cita.propietario_email?.trim()) {
      informe.motivos.push(`${cita.id}: sin correo del propietario, no se genera recordatorio.`)
      continue
    }

    const { error: errorInsercion } = await supabase.rpc('_cita_insertar_notificacion', {
      p_cita_id: cita.id,
      p_tipo: 'recordatorio',
      p_email: cita.propietario_email.trim(),
      p_event_key: eventKey,
      p_payload: {
        fecha: cita.fecha,
        hora: cita.hora,
        mascota_nombre: cita.mascota_nombre,
        servicio_nombre: cita.servicio_nombre_snapshot,
        propietario_nombre: cita.propietario_nombre,
      },
    })

    if (errorInsercion) {
      informe.motivos.push(`${cita.id}: ${errorInsercion.message}`)
      continue
    }
    informe.generados++
  }

  return informe
}
