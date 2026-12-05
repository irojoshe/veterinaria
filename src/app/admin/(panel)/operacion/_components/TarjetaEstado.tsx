import { cn } from '@/lib/utils/cn'

export type TonoEstado = 'neutral' | 'pending' | 'error' | 'ok'

interface TarjetaEstadoProps {
  label: string
  value: number | string
  sub?: string
  /** Tono del valor: neutral, pendiente (ámbar), error (rojo), ok (verde). */
  tone?: TonoEstado
}

const TONO_VALOR: Record<TonoEstado, string> = {
  neutral: 'text-text-main',
  pending: 'text-status-pending',
  error: 'text-status-cancelled',
  ok: 'text-status-confirmed',
}

/** Tarjeta numérica de un indicador con color semántico. */
export default function TarjetaEstado({
  label,
  value,
  sub,
  tone = 'neutral',
}: TarjetaEstadoProps) {
  return (
    <div className="flex flex-col gap-1.5 bg-background-surface border border-border
                    rounded-lg p-4 md:p-5">
      <p className="text-12 text-text-muted">{label}</p>
      <p className={cn('text-32 font-semibold leading-none', TONO_VALOR[tone])}>
        {value}
      </p>
      {sub && <p className="text-11 text-text-muted">{sub}</p>}
    </div>
  )
}
