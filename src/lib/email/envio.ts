import type { SupabaseClient } from '../supabase/node.ts'
import type { ConfigEmail } from './config.ts'
import type { NotificacionFila, ProveedorCorreo, ResultadoEnvio } from './contract.ts'
import type { InformeProceso } from './dispatcher.ts'
import { cargarCita } from './lectura.ts'
import { prepararCorreo } from './preparar.ts'
import { crearProveedor } from './providers/index.ts'
import { finalizarFila, reclamarFila } from './reservas.ts'

const MOTIVO_EXCEPCION = 'WORKER_EXCEPCION'

function mensajeDe(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 300)
}

/**
 * Modo de envío: reclama, renderiza, envía y cierra cada fila.
 *
 * Tres bloques por fila (C5), para que un fallo de uno no reescriba el
 * resultado del anterior:
 *   * **A — claim**: si falla, no hay nada que cerrar.
 *   * **B — cita, render y envío**: una excepción del proveedor se
 *     convierte en un `ResultadoEnvio` reintentable, no en una excepción.
 *   * **C — cierre**: si el cierre falla tras un envío ACEPTADO se reporta
 *     `ENVIO_ACEPTADO_CIERRE_FALLIDO` y NO se reescribe la fila como fallo;
 *     si el cierre falla con el envío NO aceptado, cierre de emergencia.
 *
 * Los contadores (enviadas/reintentos/fallos) salen del `envio`, nunca del
 * cierre: el cierre es consecuencia, no causa.
 *
 * Presupuesto de tiempo (C4): `fechaLimite` es un epoch ABSOLUTO que el
 * llamador calcula una sola vez; antes de reclamar cada fila se comprueba
 * `Date.now() >= fechaLimite`. Lo que quede sigue `pendiente`.
 *
 * Nunca una reserva huérfana: si el worker muere tras el claim, `claim_until`
 * libera la fila sola. Si el proveedor acepta y el cierre falla, la fila
 * queda reclamada y el siguiente intento reutiliza el mismo `event_key` como
 * clave idempotente. No se promete exactly-once.
 */
export async function enviarLote(
  supabase: SupabaseClient,
  config: ConfigEmail,
  pendientes: NotificacionFila[],
  ahora: Date,
  informe: InformeProceso,
  fechaLimite: number,
  proveedorInyectado?: ProveedorCorreo,
): Promise<void> {
  const proveedor = proveedorInyectado ?? crearProveedor(config)

  for (const fila of pendientes) {
    if (Date.now() >= fechaLimite) {
      informe.motivos.push(
        'Presupuesto de tiempo agotado: filas restantes aplazadas a la próxima ejecución.',
      )
      return
    }

    // Bloque A — claim.
    let reclamada: NotificacionFila | null
    try {
      reclamada = await reclamarFila(supabase, fila, ahora, config.retrasoBaseMs)
    } catch (error) {
      informe.fallos++
      informe.motivos.push(`${fila.id}: ${mensajeDe(error)}`)
      continue
    }
    if (!reclamada) continue
    informe.procesadas++

    // Bloque B — cita, render y envío.
    let envio: ResultadoEnvio
    try {
      const cita = await cargarCita(supabase, reclamada.cita_id)
      if (!cita) {
        envio = { ok: false, reintentable: false, motivo: 'CITA_NO_ENCONTRADA', statusCode: null }
      } else {
        const preparado = prepararCorreo(reclamada, cita)
        if (!preparado.ok) {
          envio = { ok: false, reintentable: false, motivo: preparado.codigo, statusCode: null }
        } else {
          try {
            envio = await proveedor.enviar(preparado.valor)
          } catch (error) {
            informe.motivos.push(`${reclamada.id}: ${mensajeDe(error)}`)
            envio = { ok: false, reintentable: true, motivo: MOTIVO_EXCEPCION, statusCode: null }
          }
        }
      }
    } catch (error) {
      informe.motivos.push(`${reclamada.id}: ${mensajeDe(error)}`)
      envio = { ok: false, reintentable: true, motivo: MOTIVO_EXCEPCION, statusCode: null }
    }

    // Contadores según el envío, nunca según el cierre.
    if (envio.ok) informe.enviadas++
    else if (envio.reintentable) informe.reintentos++
    else informe.fallos++

    // Bloque C — cierre.
    try {
      await finalizarFila(
        supabase,
        reclamada.id,
        envio,
        ahora,
        config.retrasoBaseMs,
        config.maxIntentos,
        reclamada.intentos,
      )
    } catch (cierre) {
      if (envio.ok) {
        // El correo SÍ salió: no se cuenta como fallo y no se reescribe la
        // fila con un resultado que mintiera. `claim_until` liberará la fila.
        informe.motivos.push(
          `${reclamada.id}: ENVIO_ACEPTADO_CIERRE_FALLIDO: ${mensajeDe(cierre)}`,
        )
      } else {
        try {
          await finalizarFila(
            supabase,
            reclamada.id,
            { ok: false, reintentable: true, motivo: MOTIVO_EXCEPCION, statusCode: null },
            ahora,
            config.retrasoBaseMs,
            config.maxIntentos,
            reclamada.intentos,
          )
        } catch (liberacion) {
          informe.motivos.push(`No se pudo liberar ${reclamada.id}: ${mensajeDe(liberacion)}`)
        }
      }
    }
  }
}
