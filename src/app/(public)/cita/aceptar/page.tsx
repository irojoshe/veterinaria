import type { Metadata } from 'next'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import { TOKEN_ACEPTACION_REGEX } from '@/lib/auth/aceptacion-token'
import { getNegocio } from '@/lib/services/negocio'
import { leerCitaAceptacion } from '@/lib/services/citas-aceptacion'
import { horarioPropuestoOcupado } from '@/lib/services/citas-aceptacion-confirmar'
import { formatCitaDate, formatCitaTime, getCitaReference } from '@/lib/types'
import { UUID_CITA_REGEX } from '@/lib/validations/cita'
import { aceptarPropuesta } from '../actions'
import { enlaceTelefono, enlaceWhatsApp, mensajeDeContacto } from './_components/contacto'
import { pintarResultado } from './_components/PantallaResultado'
import ResultadoAceptacion from './_components/ResultadoAceptacion'

export const metadata: Metadata = {
  title: 'Aceptar propuesta de cita',
  robots: { index: false, follow: false },
}

/**
 * La URL lleva un token HMAC: jamás debe guardarse en caché ni viajar en la
 * cabecera `Referer`. `Referrer-Policy: no-referrer` y `Cache-Control:
 * no-store` se aplican en `src/proxy.ts` para esta ruta.
 */
export const dynamic = 'force-dynamic'

interface Busqueda {
  id?: string
  t?: string
  r?: string
  fp?: string
  hp?: string
}

interface Props {
  searchParams: Promise<Busqueda>
}

/**
 * GET de consulta: aquí nunca se modifica la cita. La única mutación es
 * `aceptarPropuesta`, un botón explícito en un form de server action.
 *
 * Fase 6 — con `r` en la URL se delega en `pintarResultado`, que revalida el
 * HMAC antes de leer nada. Una URL fabricada (`?r=ok&ref=…`) nunca muestra
 * éxito ni recupera datos personales.
 */
export default async function AceptarPropuestaPage({ searchParams }: Props) {
  const { id = '', t = '', r = '', fp = '', hp = '' } = await searchParams

  if (r) return await pintarResultado(r, { id, t, fp, hp })

  const token = t.trim().toLowerCase()
  if (!UUID_CITA_REGEX.test(id) || !TOKEN_ACEPTACION_REGEX.test(token)) {
    return <ResultadoAceptacion codigo="invalido" />
  }

  const lectura = await leerCitaAceptacion(id, token)
  if (!lectura.ok) return <ResultadoAceptacion codigo={lectura.codigo} />

  const cita = lectura.cita
  const [ocupado, negocio] = await Promise.all([
    horarioPropuestoOcupado(cita),
    getNegocio(),
  ])

  const referencia = getCitaReference(cita.id)
  const whatsapp = enlaceWhatsApp(negocio, mensajeDeContacto(referencia, cita.mascota_nombre))
  const telefono = enlaceTelefono(negocio)
  const propuesta = `${formatCitaDate(cita.fecha_propuesta!)} · ${formatCitaTime(cita.hora_propuesta!)}`

  return (
    <div className="max-w-2xl mx-auto w-full px-6 py-16 flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <span className="text-12 font-bold tracking-wide uppercase text-primary">
          Propuesta de reprogramación
        </span>
        <h1 className="text-32 font-semibold text-text-heading">
          Hola, {cita.propietario_nombre.trim().split(' ')[0]}.
        </h1>
        <p className="text-18 text-text-muted">
          Te proponemos mover la cita de {cita.mascota_nombre} a este nuevo horario.
          Tú decides si la confirmamos.
        </p>
        <div><Badge variant="neutral">Referencia {referencia}</Badge></div>
      </div>

      <Card className="flex flex-col gap-4">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          <Dato label="Horario actual" value={`${formatCitaDate(cita.fecha)} · ${formatCitaTime(cita.hora)}`} />
          <Dato label="Nueva propuesta" value={propuesta} />
          <Dato label="Duración" value={`${cita.duracion_minutos_snapshot ?? 30} min`} />
          <Dato label="Servicio" value={cita.servicio_nombre ?? '—'} />
        </dl>
      </Card>

      {ocupado ? (
        <Card className="bg-bg-warning border-none flex gap-3">
          <span className="text-18 shrink-0" aria-hidden="true">⚠</span>
          <div className="flex flex-col gap-1">
            <p className="text-14 font-semibold text-text-main">Ese horario ya no está libre</p>
            <p className="text-13 text-text-muted">
              No se ha confirmado nada. Escríbenos por WhatsApp o llámanos y
              buscamos juntos otro hueco.
            </p>
          </div>
        </Card>
      ) : (
        <form action={aceptarPropuesta} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={cita.id} />
          <input type="hidden" name="t" value={token} />
          <Button type="submit" fullWidth>
            Aceptar esta propuesta
          </Button>
          <p className="text-12 text-text-muted text-center">
            Al aceptar, la cita pasa a confirmada con el horario propuesto.
          </p>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        {whatsapp && (
          <Button asChild variant="secondary" fullWidth>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
              Prefiero otro horario
            </a>
          </Button>
        )}
        {telefono && (
          <Button asChild variant="secondary" fullWidth>
            <a href={telefono} referrerPolicy="no-referrer">Llamar a la clínica</a>
          </Button>
        )}
      </div>
    </div>
  )
}

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-12 text-text-muted">{label}</dt>
      <dd className="text-14 font-semibold text-text-main">{value}</dd>
    </div>
  )
}
