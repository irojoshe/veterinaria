import type { Metadata } from 'next'
import { getCitas } from '@/lib/services/citas'
import TablaCitas from './_components/TablaCitas'
import type { Cita } from '@/lib/types'

export const metadata: Metadata = { title: 'Citas' }

type Carga = { ok: true; citas: Cita[] } | { ok: false; error: string }

async function cargarCitas(): Promise<Carga> {
  try {
    return { ok: true, citas: await getCitas() }
  } catch (error) {
    console.error('[admin/citas] no se pudieron cargar:', error)
    return {
      ok: false,
      error: error instanceof Error
        ? error.message
        : 'Error inesperado al consultar la base de datos.',
    }
  }
}

export default async function CitasAdminPage() {
  const carga = await cargarCitas()

  if (!carga.ok) {
    return (
      <div className="px-4 py-6 md:px-9 md:py-9 flex flex-col gap-6 max-w-page">
        <div className="flex flex-col gap-1">
          <p className="text-13 text-text-muted">Administración / Citas</p>
          <h1 className="text-32 font-semibold text-text-heading">Citas</h1>
        </div>
        <div
          role="alert"
          className="flex flex-col items-center gap-3 py-16 px-4 text-center
                     bg-background-surface border border-border rounded-lg"
        >
          <p className="text-20 font-semibold text-text-main">
            No pudimos cargar las citas
          </p>
          <p className="text-14 text-text-muted">{carga.error}</p>
        </div>
      </div>
    )
  }

  const citas = carga.citas

  const pendientes = citas.filter((c) => c.estado === 'pendiente').length

  return (
    <div className="px-4 py-6 md:px-9 md:py-9 flex flex-col gap-6 max-w-page">
      {/* Encabezado */}
      <div className="flex flex-col gap-1">
        <p className="text-13 text-text-muted">Administración / Citas</p>
        <h1 className="text-32 font-semibold text-text-heading">Citas</h1>
        <p className="text-15 text-text-muted">
          Revisa solicitudes y gestiona las visitas de la clínica.
        </p>
      </div>

      {/* Resumen rápido */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="inline-flex items-center px-3 py-1.5 rounded-full
                         text-12 font-semibold bg-accent-green-light text-primary">
          {citas.length} citas
        </span>
        {pendientes > 0 && (
          <span className="inline-flex items-center px-3 py-1.5 rounded-full
                           text-12 font-semibold bg-status-pending-bg text-status-pending">
            {pendientes} pendientes
          </span>
        )}
      </div>

      {/* Tabla con filtros y modal — Client Component */}
      <TablaCitas citas={citas} />

      {/* Aviso */}
      <div className="flex items-start gap-3 p-4 rounded-lg
                      bg-accent-green-light">
        <span className="text-16 shrink-0" aria-hidden="true">✓</span>
        <div className="flex flex-col gap-1">
          <p className="text-13 font-semibold text-text-main">
            Una solicitud pendiente no es una cita confirmada
          </p>
          <p className="text-12 text-text-muted">
            Al cambiar estado, revisa el aviso al cliente antes de guardar.
            Puedes consultar los envíos desde el detalle de cada cita.
          </p>
        </div>
      </div>

    </div>
  )
}
