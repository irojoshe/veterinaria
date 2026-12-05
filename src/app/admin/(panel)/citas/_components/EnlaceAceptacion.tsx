'use client'

import { useActionState, useState } from 'react'
import Button from '@/components/ui/Button'
import { obtenerEnlaceAceptacion, type ActionResult } from '../actions'

interface Props {
  citaId: string
}

/**
 * Fase 4 — genera y muestra el enlace firmado que el cliente usa para
 * aceptar la propuesta. El enlace se construye en el servidor con
 * `CITA_ACEPTACION_SECRET`; aquí sólo se pide y se copia.
 */
export default function EnlaceAceptacion({ citaId }: Props) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(
    obtenerEnlaceAceptacion,
    null,
  )
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    if (!state?.url) return
    try {
      await navigator.clipboard.writeText(state.url)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-background p-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-13 font-semibold text-text-main">Aceptar en el cliente</p>
        <p className="text-12 text-text-muted">
          Envíale este enlace por WhatsApp. Sólo funciona mientras la cita siga
          reprogramada y con esa propuesta concreta.
        </p>
      </div>

      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input type="hidden" name="id" value={citaId} />
        <Button type="submit" variant="secondary" size="sm" loading={pending}>
          {state?.url ? 'Regenerar enlace' : 'Generar enlace de aceptación'}
        </Button>
        {state?.url && (
          <Button type="button" variant="outline" size="sm" onClick={copiar}>
            {copiado ? 'Copiado ✓' : 'Copiar'}
          </Button>
        )}
      </form>

      {state?.error && (
        <p className="text-12 text-status-cancelled">{state.error}</p>
      )}

      {state?.url && (
        <input
          readOnly
          value={state.url}
          aria-label="Enlace de aceptación"
          onFocus={(event) => event.currentTarget.select()}
          className="w-full rounded-md border border-border bg-bg-default px-3 py-2 text-12 text-text-muted"
        />
      )}
    </div>
  )
}
