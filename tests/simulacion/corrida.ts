/**
 * Corrida de SIMULACIÓN real (T10) contra la base de datos.
 *
 * Uso (desde la raíz del repo):
 *   npx tsc -p tsconfig.test.json
 *   node --env-file=.env.local --require ./tests/setup/register.cjs \
 *     .test-dist/tests/simulacion/corrida.js
 *
 * Garantías:
 *   * Aborta si `EMAIL_SEND_ENABLED=true` (restricción 1 de la Fase 1).
 *   * Snapshot de `notificaciones` (sin datos personales) antes y después:
 *     cualquier diferencia ⇒ exit 1.
 *   * En modo simulación el worker no hace UPDATE/INSERT ni llama al
 *     proveedor; el snapshot idéntico es la evidencia.
 */
import { leerConfigEmail } from '../../src/lib/email/config'
import { procesarNotificaciones } from '../../src/lib/email/dispatcher'
import { generarRecordatorios } from '../../src/lib/email/recordatorios'
import { createSupabaseNodeClient, type SupabaseClient } from '../../src/lib/supabase/node'

const COLUMNAS_SNAPSHOT = 'id, estado, intentos, claim_until, error, sent_at, created_at'

async function snapshot(supabase: SupabaseClient): Promise<unknown[]> {
  const { data, error } = await supabase
    .from('notificaciones')
    .select(COLUMNAS_SNAPSHOT)
    .order('id', { ascending: true })

  if (error) throw new Error(`No se pudo leer el snapshot: ${error.message}`)
  return data ?? []
}

async function main(): Promise<void> {
  if (process.env.EMAIL_SEND_ENABLED?.trim() === 'true') {
    throw new Error('ABORTADO: EMAIL_SEND_ENABLED=true; la simulación exige modo simulación.')
  }

  const config = leerConfigEmail()
  const supabase = createSupabaseNodeClient()

  const antes = await snapshot(supabase)
  const recordatorios = await generarRecordatorios(supabase, config.config)
  const notificaciones = await procesarNotificaciones({ supabase })
  const despues = await snapshot(supabase)

  const identico = JSON.stringify(antes) === JSON.stringify(despues)
  const informe = {
    identico,
    filasNotificaciones: antes.length,
    configOk: config.ok,
    avisosOmotivos: config.ok ? config.avisos : config.motivos,
    recordatorios: {
      modo: recordatorios.modo,
      candidatas: recordatorios.candidatas,
      generados: recordatorios.generados,
      motivos: recordatorios.motivos,
    },
    notificaciones: {
      modo: notificaciones.modo,
      pendientes: notificaciones.pendientes,
      agotadas: notificaciones.agotadas,
      procesadas: notificaciones.procesadas,
      borradores: notificaciones.borradores.length,
      enviadas: notificaciones.enviadas,
      reintentos: notificaciones.reintentos,
      fallos: notificaciones.fallos,
      motivos: notificaciones.motivos,
    },
  }

  console.log(JSON.stringify(informe, null, 2))

  if (!identico) {
    console.error('EL SNAPSHOT CAMBIÓ: la simulación escribió en la base.')
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
