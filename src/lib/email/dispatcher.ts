import type { SupabaseClient } from '../supabase/node.ts'
import { leerConfigEmail } from './config.ts'
import type { NotificacionFila } from './contract.ts'
import { enviarLote } from './envio.ts'
import { cerrarAgotadas, listarAgotadas, listarPendientes } from './reservas.ts'
import { simularLote } from './simulacion.ts'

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
  /** Filas pendientes con `intentos` al máximo; en modo envío pasan a `error`. */
  agotadas: number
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
  /**
   * Corte ABSOLUTO de la corrida en epoch ms (C4): un solo reloj, calculado
   * por el llamador, en vez de un presupuesto relativo por llamada. Por
   * defecto, 22 s desde ahora.
   */
  fechaLimite?: number
  ahora?: Date
  /**
   * Modo evento (Edge Function): sólo estas notificaciones se listan y
   * procesan; `[]` no consulta nada. `undefined` = sin filtro (Netlify/Vercel).
   */
  soloIds?: string[]
}

function mensajeDe(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 300)
}

/**
 * Procesa el lote de notificaciones pendientes.
 *
 * Orden garantizado: la configuración se valida ANTES de cualquier consulta
 * a Supabase (C8) — una configuración mala no toca la base ni consume un
 * intento — y en simulación no hay un solo UPDATE. El informe distingue lo
 * enviado, lo que se reintentará, lo que falló, lo agotado y lo bloqueado.
 */
export async function procesarNotificaciones(
  opciones: OpcionesProceso,
): Promise<InformeProceso> {
  const {
    supabase,
    limite = 8,
    fechaLimite = Date.now() + 22_000,
    ahora = new Date(),
    soloIds,
  } = opciones
  const informe: InformeProceso = {
    modo: 'simulacion',
    pendientes: 0,
    agotadas: 0,
    procesadas: 0,
    enviadas: 0,
    reintentos: 0,
    fallos: 0,
    borradores: [],
    motivos: [],
  }

  // C8: validar ANTES de consultar. Si la config está rota, 0 queries.
  const resultadoConfig = leerConfigEmail()
  if (!resultadoConfig.ok) {
    informe.modo = 'bloqueado'
    informe.motivos.push(...resultadoConfig.motivos)
    return informe
  }
  const config = resultadoConfig.config

  let pendientes: NotificacionFila[]
  let agotadas: NotificacionFila[]
  try {
    pendientes = await listarPendientes(supabase, ahora, limite, config.maxIntentos, config.desdeIso, soloIds)
    agotadas = await listarAgotadas(supabase, ahora, limite, config.maxIntentos, config.desdeIso, soloIds)
  } catch (error) {
    informe.modo = 'bloqueado'
    informe.motivos.push(mensajeDe(error))
    return informe
  }
  informe.pendientes = pendientes.length
  informe.agotadas = agotadas.length

  if (!config.habilitado) {
    // C9: los secretos faltantes se reportan como avisos, sin bloquear.
    if (resultadoConfig.avisos.length > 0) informe.motivos.push(...resultadoConfig.avisos)
    if (agotadas.length > 0) {
      informe.motivos.push(
        `${agotadas.length} notificaciones con intentos agotadas: pasarán a "error" en modo envío.`,
      )
    }
    await simularLote(supabase, pendientes, informe)
    return informe
  }

  informe.modo = 'envio'
  if (agotadas.length > 0) {
    try {
      const cerradas = await cerrarAgotadas(
        supabase,
        agotadas.map((fila) => fila.id),
        'INTENTOS_AGOTADOS',
      )
      informe.motivos.push(`${cerradas} notificaciones agotadas cerradas a "error".`)
    } catch (error) {
      informe.motivos.push(mensajeDe(error))
    }
  }
  await enviarLote(supabase, config, pendientes, ahora, informe, fechaLimite)
  return informe
}
