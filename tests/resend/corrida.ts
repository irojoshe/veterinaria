/**
 * Pruebas CONTROLADAS del adaptador Resend (6 tipos de HuellaVet).
 *
 * Manual, aislada y segura:
 *   * NO importa Supabase: no consulta ni escribe `citas`/`notificaciones`.
 *   * NO ejecuta el worker ni procesa pendientes: llama al adaptador
 *     directamente con datos 100% ficticios en memoria.
 *   * Remitente EXCLUSIVO de pruebas: `HuellaVet <onboarding@resend.dev>`
 *     (override en memoria; EMAIL_FROM de producción no se toca).
 *   * Entrega: los 6 tipos → delivered@resend.dev.
 *   * Eventos: pruebas independientes → bounced@ y complained@resend.dev.
 *   * Aborta si `EMAIL_SEND_ENABLED=true`.
 *   * Idempotencia única por prueba y grupo
 *     (`prueba-resend-<runId>-<grupo>-<tipo>`), nunca reutilizada.
 *
 * Uso:
 *   npm run test:resend                 → entrega (6) + eventos (2)
 *   RESEND_TEST_TO=<dir> npm run test:resend -- unico
 *       → un solo correo (solicitud_recibida) al destinatario indicado;
 *         falla si RESEND_TEST_TO no está definido (nunca se inventa).
 */
import { leerConfigEmail } from '../../src/lib/email/config'
import type { CitaCorreo, ProveedorCorreo } from '../../src/lib/email/contract'
import { prepararCorreo } from '../../src/lib/email/preparar'
import { crearProveedor } from '../../src/lib/email/providers'
import { citaMapeada, filaNotificacion } from '../helpers/fixtures'

const DEST_ENTREGA = 'delivered@resend.dev'
const DEST_RECHAZO = 'bounced@resend.dev'
const DEST_QUEJA = 'complained@resend.dev'

/** Remitente sólo para este entorno de pruebas; no altera producción. */
const REMITENTE_PRUEBA = 'HuellaVet <onboarding@resend.dev>'

interface Prueba {
  tipo: string
  destino: string
  citaExtra?: Partial<CitaCorreo>
}

/** Entrega inicial: los seis tipos de correo a delivered@resend.dev. */
const PRUEBAS_ENTREGA: Prueba[] = [
  { tipo: 'solicitud_recibida', destino: DEST_ENTREGA },
  { tipo: 'aviso_admin', destino: DEST_ENTREGA },
  { tipo: 'confirmacion', destino: DEST_ENTREGA },
  {
    tipo: 'modificacion',
    destino: DEST_ENTREGA,
    citaExtra: { estado: 'reprogramada', fecha_propuesta: '2026-12-20', hora_propuesta: '10:30' },
  },
  { tipo: 'cancelacion', destino: DEST_ENTREGA },
  { tipo: 'recordatorio', destino: DEST_ENTREGA },
]

/** Eventos de rechazo y queja: independientes de la entrega. */
const PRUEBAS_EVENTO_RECHAZO: Prueba[] = [{ tipo: 'cancelacion', destino: DEST_RECHAZO }]
const PRUEBAS_EVENTO_QUEJA: Prueba[] = [{ tipo: 'recordatorio', destino: DEST_QUEJA }]

interface RegistroPrueba {
  grupo: string
  tipo: string
  plantilla: string
  asunto: string | null
  destinatario: string
  idempotencia: string
  idResend: string | null
  ok: boolean
  error: string | null
}

async function ejecutarGrupo(
  grupo: string,
  pruebas: Prueba[],
  runId: string,
  proveedor: ProveedorCorreo,
): Promise<RegistroPrueba[]> {
  const registros: RegistroPrueba[] = []

  for (const prueba of pruebas) {
    const idempotencia = `prueba-resend-${runId}-${grupo}-${prueba.tipo}`
    const fila = filaNotificacion({
      tipo: prueba.tipo,
      destinatario_email: prueba.destino,
      event_key: idempotencia,
    })
    const cita = citaMapeada(prueba.citaExtra ?? {})
    const preparado = prepararCorreo(fila, cita)

    if (!preparado.ok) {
      registros.push({
        grupo,
        tipo: prueba.tipo,
        plantilla: prueba.tipo,
        asunto: null,
        destinatario: prueba.destino,
        idempotencia,
        idResend: null,
        ok: false,
        error: `${preparado.codigo}: ${preparado.mensaje}`,
      })
      continue
    }

    const envio = await proveedor.enviar(preparado.valor)
    registros.push({
      grupo,
      tipo: prueba.tipo,
      plantilla: prueba.tipo,
      asunto: preparado.valor.asunto,
      destinatario: prueba.destino,
      idempotencia,
      idResend: envio.ok ? envio.providerMessageId : null,
      ok: envio.ok,
      error: envio.ok
        ? null
        : `${envio.motivo} (status=${envio.statusCode ?? 'n/a'}, reintentable=${envio.reintentable})`,
    })
  }

  return registros
}

async function main(): Promise<void> {
  if (process.env.EMAIL_SEND_ENABLED?.trim() === 'true') {
    throw new Error('ABORTADO: EMAIL_SEND_ENABLED=true; esta prueba sólo usa el adaptador.')
  }

  const resultadoConfig = leerConfigEmail()
  // Override local de pruebas: sólo este objeto en memoria lleva otro remitente.
  const configPrueba = { ...resultadoConfig.config, from: REMITENTE_PRUEBA }
  const proveedor = crearProveedor(configPrueba)
  // PRUEBA_RUN_ID permite reintentar reutilizando la MISMA clave de
  // idempotencia (nunca reutilizarla con contenido distinto).
  const runId = process.env.PRUEBA_RUN_ID?.trim() || Date.now().toString(36)

  // Modo `unico`: un solo correo a RESEND_TEST_TO (destino nunca supuesto).
  // PRUEBA_TIPO elige el tipo (por defecto solicitud_recibida).
  if (process.argv.includes('unico')) {
    const destino = process.env.RESEND_TEST_TO?.trim()
    if (!destino) {
      throw new Error('RESEND_TEST_TO no definido: falta el destinatario de la prueba única.')
    }
    const tipo = process.env.PRUEBA_TIPO?.trim() || 'solicitud_recibida'
    const registro = await ejecutarGrupo('unico', [{ tipo, destino }], runId, proveedor)
    console.log(JSON.stringify(registro, null, 2))
    return
  }

  const registros = [
    ...(await ejecutarGrupo('entrega', PRUEBAS_ENTREGA, runId, proveedor)),
    ...(await ejecutarGrupo('evento-rechazo', PRUEBAS_EVENTO_RECHAZO, runId, proveedor)),
    ...(await ejecutarGrupo('evento-queja', PRUEBAS_EVENTO_QUEJA, runId, proveedor)),
  ]

  console.log(JSON.stringify(registros, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
