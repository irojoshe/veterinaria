import { ejecutarWorker, type InformeWorker } from '../../src/lib/email/worker'

/**
 * Worker de notificaciones de citas — handler de Netlify (respaldo).
 *
 * Programador único mientras Netlify siga activo: cada 5 minutos (ver
 * `config` más abajo). La orquestación vive en `src/lib/email/worker.ts`,
 * compartida con la route de Vercel `/api/cron/notificaciones`, para que
 * ambos cron tengan exactamente el mismo comportamiento.
 *
 * Con `EMAIL_SEND_ENABLED` distinto de `true` ambas fases son de SÓLO
 * LECTURA: no se reclama, no se inserta y no se llama a Resend. El informe
 * JSON que devuelve es la evidencia de lo que habría ocurrido.
 *
 * Sólo importa módulos sin `next/*`: por eso las rutas son relativas y no
 * usan el alias `@/`.
 */
export const config = { schedule: '*/5 * * * *' }

type Respuesta = InformeWorker | { ok: false; error: string }

function json(cuerpo: Respuesta, status: number): Response {
  return new Response(JSON.stringify(cuerpo, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

export default async function procesar(_request: Request): Promise<Response> {
  try {
    const informe = await ejecutarWorker()

    // Las funciones programadas no entregan el cuerpo a nadie: el informe
    // sólo es observable en los logs de Netlify. Nunca incluye claves.
    console.log('[notificaciones]', JSON.stringify(informe))

    return json(informe, informe.ok ? 200 : 500)
  } catch (error) {
    // Nunca se filtra la cadena de conexión ni la API key: sólo el mensaje.
    const mensaje = (error instanceof Error ? error.message : String(error)).slice(0, 300)
    console.error('[notificaciones] fallo del worker:', mensaje)
    return json({ ok: false, error: mensaje }, 500)
  }
}
