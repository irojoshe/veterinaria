import Modal from '@/components/ui/Modal'
import Badge from '@/components/ui/Badge'
import AccionesEstado from './AccionesEstado'
import EnlaceAceptacion from './EnlaceAceptacion'
import { formatCitaDate, formatCitaTime, getCitaReference } from '@/lib/types'
import type { Cita, EstadoCita } from '@/lib/types'

const ESTADO_VARIANT: Record<EstadoCita, 'pending'|'confirmed'|'attended'|'cancelled'|'neutral'> = {
  pendiente:    'pending',
  reprogramada: 'neutral',
  confirmada:   'confirmed',
  atendida:     'attended',
  cancelada:    'cancelled',
}

interface Props { cita: Cita | null; onClose: () => void }

export default function DetalleCitaModal({ cita, onClose }: Props) {
  if (!cita) return null

  const referencia = getCitaReference(cita.id)

  return (
    <Modal
      open={Boolean(cita)}
      onClose={onClose}
      title={`Solicitud ${referencia}`}
      description={`${cita.propietario_nombre} · ${cita.mascota_nombre} · Recibida el ${formatFecha(cita.created_at)}`}
      size="md"
      className="w-[calc(100vw-2rem)] max-w-lg [&>div:last-child]:p-4 sm:[&>div:last-child]:p-6"
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <span className="text-13 text-text-muted">Estado actual:</span>
          <Badge variant={ESTADO_VARIANT[cita.estado]}>
            {capitalizar(cita.estado)}
          </Badge>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          <DataRow label="Mascota"     value={cita.mascota_nombre} />
          <DataRow label="Servicio"    value={cita.servicios?.nombre ?? '—'} />
          <DataRow label="Fecha / hora" value={`${formatCitaDate(cita.fecha)} · ${formatCitaTime(cita.hora)}`} />
          <DataRow label="Propietario" value={cita.propietario_nombre} />
          <DataRow label="Teléfono"    value={cita.propietario_telefono} />
          <DataRow label="Email"       value={cita.propietario_email} />
          {cita.fecha_propuesta && cita.hora_propuesta && (
            <div className="sm:col-span-2 flex flex-col gap-0.5">
              <dt className="text-12 text-text-muted">Nueva propuesta (pendiente de aceptación)</dt>
              <dd className="text-13 font-semibold text-text-main">
                {formatCitaDate(cita.fecha_propuesta)} · {formatCitaTime(cita.hora_propuesta)}
              </dd>
            </div>
          )}
        </dl>

        <div className="flex flex-col gap-1">
          <dt className="text-12 text-text-muted">Motivo</dt>
          <dd className="text-14 text-text-main bg-background rounded-md px-3 py-2.5">
            {cita.motivo}
          </dd>
        </div>

        <AccionesEstado citaId={cita.id} estadoActual={cita.estado} />

        {cita.estado === 'reprogramada' && cita.fecha_propuesta && cita.hora_propuesta && (
          <EnlaceAceptacion citaId={cita.id} />
        )}
      </div>
    </Modal>
  )
}

function DataRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-12 text-text-muted">{label}</dt>
      <dd className="text-13 font-semibold text-text-main break-words">{value}</dd>
    </div>
  )
}

function formatFecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-ES', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

function capitalizar(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
