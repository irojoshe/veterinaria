import { ejecutarWorker } from '../../../../lib/email/worker'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * Endpoint del cron de Vercel Schedules (path target). Se autentica con
 * `Authorization: Bearer ${CRON_SECRET}`: sólo Vercel (con el secreto del
 * dashboard) puede invocarlo. Ejecuta el mismo worker que el handler de
 * Netlify, que sigue activo hasta la fase de corte.
 */
export async function GET(request: Request): Promise<Response> {
  const secreto = process.env.CRON_SECRET
  const cabecera = request.headers.get('authorization')
  if (!secreto || cabecera !== `Bearer ${secreto}`) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const informe = await ejecutarWorker()
    // El informe no contiene claves: sólo es observable en los logs.
    console.log('[notificaciones]', JSON.stringify(informe))
    return Response.json(informe, { status: informe.ok ? 200 : 500 })
  } catch (error) {
    // Nunca se filtra la cadena de conexión ni API keys: sólo el mensaje.
    const mensaje = (error instanceof Error ? error.message : String(error)).slice(0, 300)
    console.error('[notificaciones] fallo del worker:', mensaje)
    return Response.json({ ok: false, error: mensaje }, { status: 500 })
  }
}
