import type { Metadata } from 'next'
import Link from 'next/link'
import { getResumenEstadisticas } from '@/lib/services/dashboard'
import { getNotificacionesConteos } from '@/lib/services/notificaciones'
import TarjetaEstado, { type TonoEstado } from './_components/TarjetaEstado'

export const metadata: Metadata = { title: 'Estados de operación' }

const ESTADOS_CITA: { key: string; label: string; tone: TonoEstado }[] = [
  { key: 'pendiente', label: 'Pendientes', tone: 'pending' },
  { key: 'reprogramada', label: 'Reprogramadas', tone: 'pending' },
  { key: 'confirmada', label: 'Confirmadas', tone: 'ok' },
  { key: 'atendida', label: 'Atendidas', tone: 'ok' },
  { key: 'cancelada', label: 'Canceladas', tone: 'neutral' },
]

export default async function OperacionPage() {
  const [resumen, notif] = await Promise.all([
    getResumenEstadisticas(),
    getNotificacionesConteos(),
  ])

  const errores = notif.por_estado['error'] ?? 0
  const pendientesCita = resumen.distribucion.pendiente
  const actualizado = new Date().toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  })

  return (
    <div className="px-4 py-6 md:px-9 md:py-9 flex flex-col gap-6 max-w-page">
      <div className="flex flex-col gap-1">
        <p className="text-13 text-text-muted">Administración / Estados de operación</p>
        <h1 className="text-32 font-semibold text-text-heading">Estados de operación</h1>
        <p className="text-15 text-text-muted">
          Vista general del sistema: notificaciones, citas y registros.
          Actualizado {actualizado}.
        </p>
      </div>

      {/* Notificaciones */}
      <section className="flex flex-col gap-3" aria-labelledby="op-notificaciones">
        <div className="flex items-center justify-between gap-2">
          <h2 id="op-notificaciones" className="text-18 font-semibold text-text-heading">
            Notificaciones
          </h2>
          <Link
            href="/admin/notificaciones"
            className="text-13 font-semibold text-primary hover:underline
                       focus-visible:outline-none focus-visible:ring-2
                       focus-visible:ring-primary rounded-sm"
          >
            Ver detalle →
          </Link>
        </div>
        {errores > 0 && (
          <p className="text-13 text-status-cancelled">
            {errores} mensaje{errores === 1 ? '' : 's'} con error — revísalos en Notificaciones.
          </p>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <TarjetaEstado label="Pendientes" value={notif.por_estado['pendiente'] ?? 0} tone="pending" />
          <TarjetaEstado label="Con error" value={errores} tone={errores > 0 ? 'error' : 'neutral'} />
          <TarjetaEstado label="Enviadas" value={notif.por_estado['enviada'] ?? 0} tone="ok" />
          <TarjetaEstado label="Total" value={notif.total} sub="registradas" />
        </div>
      </section>

      {/* Citas */}
      <section className="flex flex-col gap-3" aria-labelledby="op-citas">
        <div className="flex items-center justify-between gap-2">
          <h2 id="op-citas" className="text-18 font-semibold text-text-heading">
            Citas
          </h2>
          <Link
            href="/admin/citas"
            className="text-13 font-semibold text-primary hover:underline
                       focus-visible:outline-none focus-visible:ring-2
                       focus-visible:ring-primary rounded-sm"
          >
            Ver detalle →
          </Link>
        </div>
        {pendientesCita > 0 && (
          <p className="text-13 text-status-pending">
            {pendientesCita} solicitud{pendientesCita === 1 ? '' : 'es'} esperan revisión — ver citas.
          </p>
        )}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {ESTADOS_CITA.map((estado) => (
            <TarjetaEstado
              key={estado.key}
              label={estado.label}
              value={resumen.distribucion[estado.key as keyof typeof resumen.distribucion] ?? 0}
              tone={estado.tone}
            />
          ))}
        </div>
      </section>

      {/* Registros */}
      <section className="flex flex-col gap-3" aria-labelledby="op-registros">
        <h2 id="op-registros" className="text-18 font-semibold text-text-heading">
          Registros
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <TarjetaEstado label="Clientes" value={resumen.clientes_total} sub="registrados" />
          <TarjetaEstado
            label="Mascotas"
            value={resumen.mascotas_total}
            sub={`${resumen.mascotas_publicas} publicadas`}
          />
          <TarjetaEstado
            label="Servicios"
            value={resumen.servicios_total}
            sub={`${resumen.servicios_publicados} publicados`}
          />
        </div>
      </section>

      <p className="text-11 text-text-muted">
        Los conteos se leen de la base en el momento de cargar la página.
      </p>
    </div>
  )
}
