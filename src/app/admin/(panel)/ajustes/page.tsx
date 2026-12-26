import type { Metadata } from 'next'
import { getPreferenciaPwa } from './actions'
import InterruptorPwa from './_components/InterruptorPwa'
import NotificacionesPush from './_components/NotificacionesPush'

export const metadata: Metadata = { title: 'Ajustes' }

export default async function AjustesPage() {
  const lectura = await getPreferenciaPwa()

  return (
    <div className="px-4 py-6 md:px-9 md:py-9 flex flex-col gap-6 max-w-page">
      {/* Encabezado */}
      <div className="flex flex-col gap-1">
        <p className="text-13 text-text-muted">Administración / Ajustes</p>
        <h1 className="text-32 font-semibold text-text-heading">Ajustes</h1>
      </div>

      {!lectura.ok && (
        <div
          role="alert"
          className="flex flex-col items-center gap-3 py-16 px-4 text-center
                     bg-background-surface border border-border rounded-lg"
        >
          <p className="text-20 font-semibold text-text-main">No pudimos cargar los ajustes</p>
          <p className="text-14 text-status-cancelled">{lectura.error}</p>
        </div>
      )}

      {lectura.ok && (
        <section
          className="flex flex-col gap-5 bg-background-surface border border-border
                     rounded-lg p-5 md:p-6 max-w-2xl"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-h5 text-text-heading">Instalación de HuellaVet</h2>
            <p className="text-15 text-text-muted">
              Esta opción estará disponible en los dispositivos donde accedas al panel.
            </p>
          </div>

          <InterruptorPwa inicial={lectura.preferencia.pwa_admin_habilitada} />

          <p className="text-12 text-text-muted border-t border-border pt-4">
            El interruptor no instala la aplicación por sí solo: la instalación siempre
            requiere tu confirmación. No puede desinstalar una PWA ya instalada ni
            bloquear las opciones nativas del navegador.
          </p>
        </section>
      )}

      {/* Push: independiente del interruptor de instalación y de la
          preferencia PWA: se activa por dispositivo. */}
      <section
        className="flex flex-col gap-5 bg-background-surface border border-border
                   rounded-lg p-5 md:p-6 max-w-2xl"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-h5 text-text-heading">Notificaciones Push</h2>
          <p className="text-15 text-text-muted">
            Avisos en este dispositivo cuando se registra una nueva solicitud de cita.
            Se activa por dispositivo y es independiente de la instalación.
          </p>
        </div>

        <NotificacionesPush />

        <p className="text-12 text-text-muted border-t border-border pt-4">
          En iPhone la activación requiere que la app esté instalada en la pantalla
          de inicio. Cada dispositivo se activa por separado.
        </p>
      </section>
    </div>
  )
}
