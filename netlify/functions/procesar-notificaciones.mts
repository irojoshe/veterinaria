import { leerConfigEmail } from '../../src/lib/email/config'
import { procesarNotificaciones, type InformeProceso } from '../../src/lib/email/dispatcher'
import { generarRecordatorios, type InformeRecordatorios } from '../../src/lib/email/recordatorios'
import { createSupabaseNodeClient } from '../../src/lib/supabase/node'

/**
 * Worker de notificaciones de citas.
 *
 * Programador único: se ejecuta cada 5 minutos (ver `config` más abajo).
 * También puede invocarse a mano (`netlify functions:serve` o el disparo
 * manual de la consola) para una verificación puntual.
 *
 * Orden dentro de una misma ejecución:
 *   1. genera los recordatorios de MAÑANA (día siguiente en la zona del
 *      negocio, idempotente)
 *   2. reclama, renderiza y envía las notificaciones pendientes
 *
 * Presupuesto de tiempo: Netlify corta la ejecución programada en 30 s.
 * Se calcula un techo de 26 s para toda la corrida y el resto se pasa a la
 * fase de envío, que deja de reclamar al agotarlo. Lo que no alcance sigue
 * `pendiente` y lo retoma la siguiente corrida.
 *
 * Con `EMAIL_SEND_ENABLED` distinto de `true` ambas fases son de SÓLO
 * LECTURA: no se reclama, no se inserta y no se llama a Resend. El informe
 * JSON que devuelve es la evidencia de lo que habría ocurrido.
 *
 * Sólo importa módulos sin `next/*`: `@/lib/supabase/server` y
 * `@/lib/services/citas` arrastran `next/headers` y no podrían ejecutarse
 * aquí. Por eso las rutas son relativas y no usan el alias `@/`.
 */
export const config = { schedule: '*/5 * * * *' }

/** Techo de la corrida completa, por debajo del corte de 30 s de Netlify. */
const PRESUPUESTO_MS = 26_000

/** Filas por corrida; el presupuesto de tiempo manda si llega antes. */
const LIMITE_FILAS = 6

interface Respuesta {
  ok: boolean
  presupuestoMs?: number
  recordatorios?: InformeRecordatorios
  notificaciones?: InformeProceso
  error?: string
}

function json(cuerpo: Respuesta, status: number): Response {
  return new Response(JSON.stringify(cuerpo, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

export default async function procesar(_request: Request): Promise<Response> {
  const inicio = Date.now()
  try {
    const resultadoConfig = leerConfigEmail()
    const supabase = createSupabaseNodeClient()

    // 1. Recordatorios primero, para que los creados ahora mismo también
    //    se procesen en esta misma ejecución.
    const recordatorios = resultadoConfig.ok
      ? await generarRecordatorios(supabase, resultadoConfig.config)
      : {
          modo: 'omitido' as const,
          candidatas: 0,
          generados: 0,
          motivos: resultadoConfig.motivos,
        }

    // 2. Pendientes de todos los tipos, con un corte ABSOLUTO único para
    //    toda la corrida (C4): el mismo reloj gana recordatorios y envíos.
    const restante = PRESUPUESTO_MS - (Date.now() - inicio)
    const notificaciones =
      restante > 0
        ? await procesarNotificaciones({
            supabase,
            limite: LIMITE_FILAS,
            fechaLimite: inicio + PRESUPUESTO_MS,
          })
        : bloqueadoPorPresupuesto()

    const ok = notificaciones.modo !== 'bloqueado'
    const cuerpo: Respuesta = {
      ok,
      presupuestoMs: Date.now() - inicio,
      recordatorios,
      notificaciones,
    }

    // Las funciones programadas no entregan el cuerpo a nadie: el informe
    // sólo es observable en los logs de Netlify. Nunca incluye claves.
    console.log('[notificaciones]', JSON.stringify(cuerpo))

    return json(cuerpo, ok ? 200 : 500)
  } catch (error) {
    // Nunca se filtra la cadena de conexión ni la API key: sólo el mensaje.
    const mensaje = (error instanceof Error ? error.message : String(error)).slice(0, 300)
    console.error('[notificaciones] fallo del worker:', mensaje)
    return json({ ok: false, error: mensaje }, 500)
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
