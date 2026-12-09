import type { Negocio } from '@/lib/types'

/**
 * Dos tarjetas blancas con los datos de la clínica:
 * 1) contacto (teléfono, email, dirección, WhatsApp)
 * 2) horario
 * Se usa en /contacto y /privacidad.
 */
export default function ContactoCards({ negocio }: { negocio: Negocio }) {
  return (
    <div className="flex flex-col gap-6">
      {/* Tarjeta 1: contacto */}
      <div className="rounded-card border border-border bg-background-surface p-6">
        <dl className="flex flex-col gap-4">
          <Dato
            label="Teléfono"
            value={negocio.telefono}
            href={`tel:${negocio.telefono.replace(/\s/g, '')}`}
          />
          <Dato
            label="Email"
            value={negocio.email}
            href={`mailto:${negocio.email}`}
          />
          <Dato label="Dirección" value={negocio.direccion} />
          {negocio.whatsapp && (
            <Dato
              label="WhatsApp"
              value={negocio.whatsapp}
              href={`https://wa.me/${negocio.whatsapp.replace(/\D/g, '')}`}
              external
            />
          )}
        </dl>
      </div>

      {/* Tarjeta 2: horario */}
      <div className="rounded-card border border-border bg-background-surface p-6">
        <dl className="flex flex-col gap-4">
          <Dato label="Horario" value={negocio.horario} />
        </dl>
      </div>
    </div>
  )
}

function Dato({
  label,
  value,
  href,
  external,
}: {
  label: string
  value: string
  href?: string
  external?: boolean
}) {
  return (
    <div className="grid grid-cols-2 gap-5">
      <dt className="text-13 text-text-secondary">{label}</dt>
      <dd className="text-13 font-semibold text-text-main">
        {href ? (
          <a
            href={href}
            {...(external
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : {})}
            className="hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded-sm"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}
