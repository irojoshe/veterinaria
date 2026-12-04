import type { SupabaseClient } from '../supabase/node'
import { leerConfigEmail } from './config'
import type { NotificacionFila } from './contract'
import { enviarLote } from './envio'
import { listarPendientes } from './reservas'
import { simularLote } from './simulacion'

export interface BorradorInfo {
  id: string
  tipo: string
  para: string
  asunto: string
}

export interface InformeProceso {
  /** `simulacion` = sólo lectura; `envio` = escribe; `bloqueado` = config inválida. */
  modo: 'simulacion' | 'envio' | 'bloqueado'
  pendientes: number
  procesadas: number
  enviadas: number
  reintentos: number
  fallos: number
  borradores: BorradorInfo[]
  motivos: string[]
}

export interface OpcionesProceso {
  supabase: SupabaseClient
  limite?: number
  /** Presupuesto de la corrida en ms; por defecto deja margen bajo el corte de 30 s de Netlify. */
  limiteMs?: number
  ahora?: Date
}

function mensajeDe(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 300)
}

/**
 * Procesa el lote de notificaciones pendientes.
 *
 * Orden garantizado: la configuración se valida ANTES de reclamar (una
 * configuración mala nunca consume un intento), y en simulación no hay un
 * solo UPDATE. El informe distingue lo enviado, lo que se reintentará, lo
 * que falló y lo que se bloqueó.
 */
export async function procesarNotificaciones(
  opciones: OpcionesProceso,
): Promise<InformeProceso> {
  const { supabase, limite = 8, limiteMs = 22_000, ahora = new Date() } = opciones
  const informe: InformeProceso = {
    modo: 'simulacion',
    pendientes: 0,
    procesadas: 0,
    enviadas: 0,
    reintentos: 0,
    fallos: 0,
    borradores: [],
    motivos: [],
  }

  const resultadoConfig = leerConfigEmail()
  const maxIntentos = resultadoConfig.config.maxIntentos
  const desdeIso = resultadoConfig.config.desdeIso

  let pendientes: NotificacionFila[]
  try {
    pendientes = await listarPendientes(supabase, ahora, limite, maxIntentos, desdeIso)
  } catch (error) {
    informe.modo = 'bloqueado'
    informe.motivos.push(mensajeDe(error))
    return informe
  }
  informe.pendientes = pendientes.length

  if (!resultadoConfig.ok) {
    informe.modo = 'bloqueado'
    informe.motivos.push(...resultadoConfig.motivos)
    return informe
  }

  if (!resultadoConfig.config.habilitado) {
    await simularLote(supabase, pendientes, informe)
    return informe
  }

  informe.modo = 'envio'
  await enviarLote(supabase, resultadoConfig.config, pendientes, ahora, informe, limiteMs)
  return informe
}
