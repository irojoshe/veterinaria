'use client'

import { useState } from 'react'
import { clsx } from 'clsx'
import { guardarPreferenciaPwa } from '../actions'
import InstalarPwa from './InstalarPwa'

interface Props {
  inicial: boolean
}

/**
 * Interruptor de la preferencia PWA del panel.
 *
 * Sólo muestra valores ya persistidos: si el guardado falla, la interfaz
 * conserva el último valor guardado y muestra el error. Mientras guarda,
 * bloquea envíos repetidos.
 */
export default function InterruptorPwa({ inicial }: Props) {
  const [valor, setValor] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function alternar(): Promise<void> {
    if (guardando) return
    const objetivo = !valor
    setGuardando(true)
    setError(null)
    try {
      const res = await guardarPreferenciaPwa(objetivo)
      if (res.ok) {
        setValor(res.valor)
      } else {
        setError(res.error ?? 'No se pudo guardar la preferencia.')
      }
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 max-w-md">
        <span className="text-14 font-semibold text-text-main">
          Permitir la instalación de HuellaVet
        </span>

        <div className="flex items-center gap-2.5">
          {guardando && (
            <span role="status" className="text-12 text-text-muted">
              Guardando…
            </span>
          )}
          <span className="text-12 font-semibold text-text-muted" aria-hidden="true">
            {valor ? 'Activado' : 'Desactivado'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={valor}
            aria-label="Permitir la instalación de HuellaVet"
            onClick={alternar}
            disabled={guardando}
            className={clsx(
              'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full',
              'border transition-colors focus-visible:outline-none',
              'focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              valor ? 'border-transparent bg-primary' : 'border-border bg-background',
              guardando && 'opacity-60 cursor-wait'
            )}
          >
            <span
              className={clsx(
                'inline-block h-4 w-4 rounded-full bg-background-surface shadow-sm',
                'transition-transform',
                valor ? 'translate-x-6' : 'translate-x-1'
              )}
            />
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-12 text-status-cancelled">
          {error}
        </p>
      )}

      {valor && <InstalarPwa />}
    </div>
  )
}
