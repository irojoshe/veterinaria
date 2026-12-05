import type { SupabaseClient } from '../supabase/node'
import type { ConfigEmail } from './config'
import type { NotificacionFila, ResultadoEnvio } from './contract'
import type { InformeProceso } from './dispatcher'
import { cargarCita } from './lectura'
import { prepararCorreo } from './preparar'
import { crearProveedor } from './providers'
import { finalizarFila, reclamarFila } from './reservas'

const MOTIVO_EXCEPCION = 'WORKER_EXCEPCION'

/**
 * Modo de envío: reclama, renderiza, envía y cierra cada fila.
 *
 * Orden estricto por fila: claim -> cita -> render -> proveedor -> cierre.
 *
 * Dos garantías:
 *   * **Presupuesto de tiempo** — Netlify corta la ejecución programada en
 *     30 s, así que se deja de reclamar antes de agotarlo y lo que quede
 *     sigue pendiente para la próxima corrida.
 *   * **Nunca una reserva huérfana** — si algo lanza después del claim, se
 *     hace un cierre de emergencia en `pendiente` con backoff. Si el cierre
 *     falla, `claim_until` liberará la fila sola.
 *
 * Resultado incierto: si el proveedor acepta y el worker muere antes de
 * cerrar, la fila queda pendiente y el siguiente intento reutiliza el mismo
 * `event_key` como clave idempotente. No se promete exactly-once.
 */
export async function enviarLote(
  supabase: SupabaseClient,
  config: ConfigEmail,
  pendientes: NotificacionFila[],
  ahora: Date,
  informe: InformeProceso,
  limiteMs: number,
): Promise<void> {
  const proveedor = crearProveedor(config)
  const inicio = Date.now()

  for (const fila of pendientes) {
    if (Date.now() - inicio >= limiteMs) {
      informe.motivos.push(
        'Presupuesto de tiempo agotado: filas restantes aplazadas a la próxima ejecución.',
      )
      return
    }

    let reclamada: NotificacionFila | null = null
    let finalizado = false

    const cerrar = async (resultado: ResultadoEnvio): Promise<void> => {
      await finalizarFila(
        supabase,
        reclamada!.id,
        resultado,
        ahora,
        config.retrasoBaseMs,
        config.maxIntentos,
        reclamada!.intentos,
      )
      finalizado = true
    }

    try {
      reclamada = await reclamarFila(supabase, fila, ahora, config.retrasoBaseMs)
      if (!reclamada) continue
      informe.procesadas++

      const cita = await cargarCita(supabase, reclamada.cita_id)
      if (!cita) {
        informe.fallos++
        await cerrar({ ok: false, reintentable: false, motivo: 'CITA_NO_ENCONTRADA', statusCode: null })
        continue
      }

      const preparado = prepararCorreo(reclamada, cita)
      if (!preparado.ok) {
        informe.fallos++
        await cerrar({ ok: false, reintentable: false, motivo: preparado.codigo, statusCode: null })
        continue
      }

      const envio = await proveedor.enviar(preparado.valor)
      if (envio.ok) {
        informe.enviadas++
      } else if (envio.reintentable) {
        informe.reintentos++
      } else {
        informe.fallos++
      }
      await cerrar(envio)
    } catch (error) {
      informe.fallos++
      informe.motivos.push(
        `${fila.id}: ${(error instanceof Error ? error.message : String(error)).slice(0, 300)}`,
      )

      if (reclamada && !finalizado) {
        try {
          await cerrar({ ok: false, reintentable: true, motivo: MOTIVO_EXCEPCION, statusCode: null })
        } catch (liberacion) {
          informe.motivos.push(
            `No se pudo liberar ${reclamada.id}: ${
              (liberacion instanceof Error ? liberacion.message : String(liberacion)).slice(0, 200)
            }`,
          )
        }
      }
    }
  }
}
