import { leerConfigEmail } from './config.ts'
import { procesarNotificaciones, type InformeProceso } from './dispatcher.ts'
import { generarRecordatorios, type InformeRecordatorios } from './recordatorios.ts'
import { createSupabaseNodeClient, type SupabaseClient } from '../supabase/node.ts'

/** Techo de la corrida completa; deja margen dentro de la ventana del cron. */
export const PRESUPUESTO_MS = 26_000

/** Filas por corrida; el presupuesto de tiempo manda si llega antes. */
export const LIMITE_FILAS = 6

export interface InformeWorker {
  ok: boolean
  presupuestoMs: number
  recordatorios: InformeRecordatorios
  notificaciones: InformeProceso
}

/**
 * Orquestador del worker de notificaciones: lo ejecuta la route de
 * Vercel (`/api/cron/notificaciones`), y la Edge Function de Supabase
 * (`supabase/functions/procesar-notificaciones`) reutiliza los mismos
 * módulos para el mismo flujo.
 *
 * Orden dentro de una misma ejecución:
 *   1. genera los recordatorios de MAÑANA (día siguiente en la zona del
 *      negocio, idempotente)
 *   2. reclama, renderiza y envía las notificaciones pendientes
 *
 * Con `EMAIL_SEND_ENABLED` distinto de `true` ambas fases son de SÓLO
 * LECTURA: no se reclama, no se inserta y no se llama a Resend.
 *
 * Sólo importa módulos sin `next/*` (rutas relativas, sin alias `@/`) para
 * poder ejecutarse fuera de Next. Propaga errores: el llamador decide la
 * respuesta HTTP.
 */
export async function ejecutarWorker(
  supabase?: SupabaseClient,
): Promise<InformeWorker> {
  const inicio = Date.now()
  const resultadoConfig = leerConfigEmail()
  const cliente = supabase ?? createSupabaseNodeClient()

  // 1. Recordatorios primero, para que los creados ahora mismo también
  //    se procesen en esta misma ejecución.
  const recordatorios = resultadoConfig.ok
    ? await generarRecordatorios(cliente, resultadoConfig.config)
    : {
        modo: 'omitido' as const,
        candidatas: 0,
        generados: 0,
        motivos: resultadoConfig.motivos,
      }

  // 2. Pendientes de todos los tipos, con un corte ABSOLUTO único para
  //    toda la corrida: el mismo reloj gana recordatorios y envíos.
  const restante = PRESUPUESTO_MS - (Date.now() - inicio)
  const notificaciones =
    restante > 0
      ? await procesarNotificaciones({
          supabase: cliente,
          limite: LIMITE_FILAS,
          fechaLimite: inicio + PRESUPUESTO_MS,
        })
      : bloqueadoPorPresupuesto()

  return {
    ok: notificaciones.modo !== 'bloqueado',
    presupuestoMs: Date.now() - inicio,
    recordatorios,
    notificaciones,
  }
}

function bloqueadoPorPresupuesto(): InformeProceso {
  return {
    modo: 'bloqueado',
    pendientes: 0,
    agotadas: 0,
    procesadas: 0,
    enviadas: 0,
    reintentos: 0,
    fallos: 0,
    borradores: [],
    motivos: ['Presupuesto de tiempo agotado antes de la fase de notificaciones.'],
  }
}
