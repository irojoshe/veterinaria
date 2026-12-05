'use client'

import { useActionState, useState } from 'react'
import Button from '@/components/ui/Button'
import { cambiarEstadoCita, reprogramarCitaAction, type ActionResult } from '../actions'
import { TRANSICIONES_CITA, type EstadoDestinoCita } from '@/lib/validations/cita'
import type { EstadoCita } from '@/lib/types'

const INPUT =
  'h-9 px-3 rounded-md text-14 text-text-main bg-background-surface ' +
  'border border-border outline-none focus:ring-2 focus:ring-primary'

/** Texto del botón según la transición concreta (tabla de Fase 2). */
function etiquetaAccion(nuevo: EstadoCita): string {
  return nuevo === 'confirmada' ? 'Confirmar' : 'Cancelar'
}

interface Props { citaId: string; estadoActual: EstadoCita }

export default function AccionesEstado({ citaId, estadoActual }: Props) {
  const [editandoPropuesta, setEditandoPropuesta] = useState(false)

  const [estado, formEstado, isPending] = useActionState<ActionResult | null, FormData>(
    cambiarEstadoCita, null
  )
  const [propuesta, formReprogramar, isPendingReprogramar] =
    useActionState<ActionResult | null, FormData>(reprogramarCitaAction, null)

  const destinos = TRANSICIONES_CITA[estadoActual]
  const puedeReprogramar = destinos.includes('reprogramada')
  // `reprogramada -> confirmada` la ejecuta el cliente desde su enlace HMAC.
  const acciones = (estadoActual === 'reprogramada'
    ? (['cancelada'] as EstadoCita[])
    : destinos.filter((e) => e !== 'reprogramada')) as EstadoDestinoCita[]

  if (!puedeReprogramar && acciones.length === 0) {
    return (
      <p className="text-13 text-text-muted border-t border-border pt-3">
        Esta cita está en estado final y no puede modificarse.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3 pt-2 border-t border-border">
      <p className="text-13 text-text-muted">
        {estadoActual === 'reprogramada'
          ? 'La negociación de otro horario se hace por WhatsApp o teléfono.'
          : 'Confirma solo después de revisar la disponibilidad.'}
      </p>

      {estado && !estado.success && (
        <p role="alert" className="text-12 text-status-cancelled">{estado.error}</p>
      )}
      {estado?.success && (
        <p role="status" className="text-12 text-status-confirmed">
          Estado actualizado correctamente.
        </p>
      )}

      {acciones.length > 0 && (
        <div className="flex gap-3 flex-wrap">
          {acciones.map((nuevoEstado) => (
            <form key={nuevoEstado} action={formEstado}>
              <input type="hidden" name="id"     value={citaId} />
              <input type="hidden" name="estado" value={nuevoEstado} />
              <Button
                type="submit"
                size="sm"
                variant={nuevoEstado === 'cancelada' ? 'danger' : 'primary'}
                loading={isPending}
                disabled={isPending}
              >
                {etiquetaAccion(nuevoEstado)}
              </Button>
            </form>
          ))}
        </div>
      )}

      {puedeReprogramar && (
        <form action={formReprogramar} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={citaId} />

          {propuesta && !propuesta.success && (
            <p role="alert" className="text-12 text-status-cancelled">{propuesta.error}</p>
          )}
          {propuesta?.success && (
            <p role="status" className="text-12 text-status-confirmed">
              Propuesta guardada. La fecha original no cambia hasta que el cliente acepte.
            </p>
          )}

          {!editandoPropuesta ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setEditandoPropuesta(true)}
            >
              Reprogramar
            </Button>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-12 text-text-muted">
                Se guardará como propuesta; solo puede reprogramarse una vez.
              </p>
              <div className="flex gap-2 flex-wrap">
                <input
                  type="date"
                  name="fecha"
                  required
                  aria-label="Nueva fecha propuesta"
                  className={INPUT}
                />
                <input
                  type="time"
                  name="hora"
                  required
                  step={900}
                  aria-label="Nueva hora propuesta"
                  className={INPUT}
                />
              </div>
              <div className="flex gap-3">
                <Button
                  type="submit"
                  size="sm"
                  loading={isPendingReprogramar}
                  disabled={isPendingReprogramar}
                >
                  Guardar propuesta
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditandoPropuesta(false)}
                >
                  Descartar
                </Button>
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  )
}
