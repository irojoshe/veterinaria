import type { SupabaseClient } from '../supabase/node.ts'
import type { NotificacionFila } from './contract.ts'
import type { InformeProceso } from './dispatcher.ts'
import { cargarCita } from './lectura.ts'
import { prepararCorreo } from './preparar.ts'

/**
 * Modo simulación: se leen las filas pendientes y se renderizan los
 * borradores para inspección. CERO escrituras — ni UPDATE, ni INSERT, ni
 * llamada al proveedor. Es el único camino que se ejecuta mientras
 * `EMAIL_SEND_ENABLED` no sea `true`.
 */
export async function simularLote(
  supabase: SupabaseClient,
  pendientes: NotificacionFila[],
  informe: InformeProceso,
): Promise<void> {
  informe.motivos.push(
    'EMAIL_SEND_ENABLED no es "true": modo simulación, sin envíos y sin escrituras.',
  )

  for (const fila of pendientes) {
    try {
      const cita = await cargarCita(supabase, fila.cita_id)
      if (!cita) {
        informe.motivos.push(`${fila.id}: no existe la cita ${fila.cita_id}.`)
        continue
      }

      const preparado = prepararCorreo(fila, cita)
      if (!preparado.ok) {
        informe.motivos.push(`${fila.id} [${preparado.codigo}]: ${preparado.mensaje}`)
        continue
      }

      informe.borradores.push({
        id: fila.id,
        tipo: fila.tipo,
        para: preparado.valor.para,
        asunto: preparado.valor.asunto,
      })
    } catch (error) {
      informe.motivos.push(`${fila.id}: ${(error instanceof Error ? error.message : String(error))}`)
    }
  }
}
