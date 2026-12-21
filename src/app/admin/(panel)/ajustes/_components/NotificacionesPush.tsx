'use client'

import { useNotificacionesPush, type EstadoPush } from './useNotificacionesPush'

const TEXTOS: Record<EstadoPush, string> = {
  cargando: 'Cargando estado…',
  'sin-soporte': 'Este navegador no soporta notificaciones Push.',
  denegado:
    'Las notificaciones están bloqueadas para este sitio. Habilitá los permisos del navegador para activarlas.',
  inactiva: 'Sin notificaciones en este dispositivo.',
  activa: 'Notificaciones activas en este dispositivo.',
  error: 'No se pudo leer el estado de las notificaciones.',
}

/**
 * Sección «Notificaciones Push» de `/admin/ajustes`: estado por dispositivo
 * con activar/desactivar. La lógica vive en `useNotificacionesPush`.
 */
export default function NotificacionesPush() {
  const { estado, mensaje, ocupado, esIOS, instalado, activar, desactivar } =
    useNotificacionesPush()

  if (estado === 'cargando') {
    return <p role="status" className="text-14 text-text-muted">{TEXTOS.cargando}</p>
  }

  const requiereInstalacion = esIOS && !instalado && estado !== 'activa'

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <p
        role="status"
        className={
          estado === 'activa'
            ? 'text-14 font-semibold text-primary'
            : 'text-14 font-semibold text-text-main'
        }
      >
        {TEXTOS[estado]}
      </p>

      {mensaje && (
        <p role="alert" className="text-14 text-status-cancelled">{mensaje}</p>
      )}

      {requiereInstalacion && (
        <div className="flex flex-col gap-1">
          <p className="text-14 font-semibold text-text-main">Instalar HuellaVet primero</p>
          <ol className="flex flex-col gap-1 text-14 text-text-muted list-decimal list-inside">
            <li>Abre esta página en Safari.</li>
            <li>Toca el botón Compartir.</li>
            <li>Elige «Añadir a la pantalla de inicio».</li>
            <li>Toca «Añadir» para confirmar y volvé a intentar.</li>
          </ol>
        </div>
      )}

      {estado === 'activa' && (
        <button
          type="button"
          onClick={desactivar}
          disabled={ocupado}
          className="h-10 px-4 rounded-md text-14 font-semibold border border-border
                     text-text-main bg-background transition-colors hover:bg-background-surface
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                     focus-visible:ring-offset-2 disabled:opacity-50"
        >
          Desactivar en este dispositivo
        </button>
      )}

      {(estado === 'inactiva' || estado === 'error') && !requiereInstalacion && (
        <button
          type="button"
          onClick={activar}
          disabled={ocupado}
          className="h-10 px-4 rounded-md text-14 font-semibold bg-primary
                     text-background-surface transition-colors hover:bg-primary-dark
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                     focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {ocupado ? 'Activando…' : 'Activar en este dispositivo'}
        </button>
      )}
    </div>
  )
}
