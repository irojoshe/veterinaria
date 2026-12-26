import proc from 'node:process'
import { renderToStaticMarkup } from 'react-dom/server'
import { createSupabaseNodeClient } from '../../../src/lib/supabase/node.ts'
import { leerConfigEmail } from '../../../src/lib/email/config.ts'
import { procesarNotificaciones, type InformeProceso } from '../../../src/lib/email/dispatcher.ts'
import { generarRecordatorios, type InformeRecordatorios } from '../../../src/lib/email/recordatorios.ts'
import { LIMITE_FILAS, PRESUPUESTO_MS } from '../../../src/lib/email/worker.ts'
import { registrarRenderizador } from '../../../src/lib/email/render-engine.ts'
import { verificarDespertar } from './hmac.ts'

// El grafo de email lee process.env; Deno no siempre expone `process` como
// global. El import de node:process lo garantiza antes del primer handler.
const entorno = globalThis as { process?: typeof proc }
if (!entorno.process) entorno.process = proc

// React Email renderiza con `renderToStaticMarkup`: este entrypoint (fuera
// del grafo de Next) lo importa como ESM — resuelto por el import map de
// deno.json — y lo registra para que `base.ts` no necesite `createRequire`
// (imposible en Edge: sin `node_modules` en disco).
registrarRenderizador(renderToStaticMarkup)

const MODOS = ['evento', 'recuperacion', 'recordatorios'] as const

function respuesta(cuerpo: unknown, status: number): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** Los motivos pueden traer direcciones (EMAIL_INVALIDO): nunca en logs. */
function sinPII(texto: string): string {
  return texto.replace(/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g, '[email]')
}

function resumenNotificaciones(informe: InformeProceso): Record<string, unknown> {
  return {
    modo: informe.modo,
    pendientes: informe.pendientes,
    agotadas: informe.agotadas,
    procesadas: informe.procesadas,
    enviadas: informe.enviadas,
    reintentos: informe.reintentos,
    fallos: informe.fallos,
    borradores: informe.borradores.map((b) => ({ id: b.id, tipo: b.tipo })),
    motivos: informe.motivos.map(sinPII),
  }
}

function resumenRecordatorios(informe: InformeRecordatorios): Record<string, unknown> {
  return {
    modo: informe.modo,
    candidatas: informe.candidatas,
    generados: informe.generados,
    motivos: informe.motivos.map(sinPII),
  }
}

/**
 * Despertar firmado: `evento` lo manda el trigger pg_net (una notificación);
 * `recuperacion` y `recordatorios` los manda pg_cron (lote / diario).
 * Sin firma válida no hay ejecución. Con EMAIL_SEND_ENABLED distinto de
 * `true` todo es sólo lectura: 0 UPDATE, 0 llamadas a Resend.
 */
Deno.serve(async (req) => {
  if (req.method !== 'POST') return respuesta({ ok: false, error: 'Método no permitido' }, 405)

  const secreto = Deno.env.get('NOTIF_HMAC_SECRET')
  if (!secreto) {
    console.error('[notif] falta NOTIF_HMAC_SECRET')
    return respuesta({ ok: false, error: 'Configuración incompleta' }, 500)
  }

  let cuerpo: unknown
  try {
    cuerpo = await req.json()
  } catch {
    return respuesta({ ok: false, error: 'JSON inválido' }, 400)
  }

  const verificacion = await verificarDespertar(cuerpo, secreto)
  if (!verificacion.ok) {
    console.warn('[notif] rechazo:', verificacion.motivo)
    return respuesta({ ok: false, error: 'No autorizado' }, 401)
  }

  const modo = verificacion.mode
  if (!(MODOS as readonly string[]).includes(modo)) {
    return respuesta({ ok: false, error: 'Modo desconocido' }, 400)
  }

  try {
    const supabase = createSupabaseNodeClient()
    const inicio = Date.now()

    if (modo === 'recordatorios') {
      const cfg = leerConfigEmail()
      const informe = cfg.ok
        ? await generarRecordatorios(supabase, cfg.config)
        : { modo: 'omitido' as const, candidatas: 0, generados: 0, motivos: cfg.motivos }
      const resumen = resumenRecordatorios(informe)
      console.log('[notif]', JSON.stringify({ ok: true, modo, ...resumen }))
      return respuesta({ ok: true, modo, recordatorios: resumen }, 200)
    }

    // evento y recuperación comparten el pipeline; sólo cambia el filtro.
    const informe = await procesarNotificaciones({
      supabase,
      limite: LIMITE_FILAS,
      fechaLimite: inicio + PRESUPUESTO_MS,
      soloIds: modo === 'evento' ? [verificacion.notificationId] : undefined,
    })
    const resumen = resumenNotificaciones(informe)
    console.log('[notif]', JSON.stringify({ ok: true, modo, ...resumen }))
    return respuesta({ ok: true, modo, informe: resumen }, 200)
  } catch (error) {
    console.error('[notif] error:', error instanceof Error ? error.message : String(error))
    return respuesta({ ok: false, error: 'Error interno' }, 500)
  }
})
