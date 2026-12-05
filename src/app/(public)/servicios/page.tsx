import type { Metadata } from 'next'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import { getServiciosPublicos } from '@/lib/services/servicios'
import CatalogoServicios from './_components/CatalogoServicios'

export const metadata: Metadata = {
  title: 'Servicios',
  description:
    'Consulta general, vacunación, medicina preventiva y más. Solicita tu cita sin registro.',
}

export default async function ServiciosPage() {
  const servicios = await getServiciosPublicos()

  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="max-w-content mx-auto w-full px-6 md:px-20 pt-10 md:pt-16 pb-8 md:pb-10
                          flex flex-col gap-4">
        <span className="text-12 font-bold tracking-wide uppercase text-primary">
          Nuestros servicios
        </span>
        <h1 className="text-32 md:text-52 font-semibold text-text-heading leading-tight max-w-2xl">
          El cuidado que necesita,{' '}
          <br className="hidden md:inline" />
          en cada momento.
        </h1>
        <p className="text-18 text-text-muted max-w-xl leading-relaxed">
          Conoce nuestra propuesta de atención y solicita una visita sin crear una cuenta.
        </p>
      </section>

      {/* Filtros + grid (componente cliente con filtro por duración) */}
      <section
        className="max-w-content mx-auto w-full px-6 md:px-20 pb-16"
        aria-label="Catálogo de servicios"
      >
        <CatalogoServicios servicios={servicios} />
      </section>

      {/* Aviso + ayuda */}
      <section className="max-w-content mx-auto w-full px-6 md:px-20 pb-10 flex flex-col gap-6">
        <Card className="bg-accent-green-light border-none">
          <div className="flex items-start gap-3">
            <span className="text-20 leading-none shrink-0" aria-hidden="true">✓</span>
            <div className="flex flex-col gap-1">
              <p className="text-14 font-semibold text-text-main">
                Cada mascota necesita una atención diferente
              </p>
              <p className="text-13 text-text-muted">
                Los precios y la duración son orientativos. La clínica te informará si
                la valoración requiere otros cuidados, antes de realizarlos.
              </p>
            </div>
          </div>
        </Card>

        {/* CTA ayuda */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 md:gap-6
                        bg-background-surface border border-border rounded-xl px-6 py-7 md:px-8 md:py-8">
          <div className="flex flex-col gap-2 text-center md:text-left">
            <h2 className="text-25 md:text-32 font-semibold text-text-heading">
              ¿No sabes qué servicio elegir?
            </h2>
            <p className="text-15 text-text-muted">
              Cuéntanos qué le ocurre y te orientamos antes de tu visita.
            </p>
          </div>
          <Button asChild variant="secondary" size="lg" fullWidth className="md:w-auto">
            <a
              href="https://wa.me/34900123456"
              target="_blank"
              rel="noopener noreferrer"
            >
              Consultar por WhatsApp
            </a>
          </Button>
        </div>
      </section>
    </div>
  )
}
