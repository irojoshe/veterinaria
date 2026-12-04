import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import {
  MENSAJE_ENLACE_INVALIDO,
  MENSAJE_INVALID_DATA,
  MENSAJE_OCUPADO,
  MENSAJE_SIN_PROPUESTA,
  MENSAJE_YA_ACEPTADA,
} from '@/lib/services/citas-aceptacion'
import { getNegocio } from '@/lib/services/negocio'
import { formatCitaDate, formatCitaTime } from '@/lib/types'
import { enlaceTelefono, enlaceWhatsApp, mensajeDeContacto } from './contacto'

const TEXTO_ERROR = 'No se pudo completar la operación. Inténtalo de nuevo en unos minutos.'

const TITULOS: Record<string, string> = {
  ok: 'Cita confirmada',
  invalido: 'Enlace no válido',
  invalida: 'Solicitud no válida',
  aceptada: 'Cita ya confirmada',
  sin_propuesta: 'Sin propuesta pendiente',
  ocupado: 'Horario no disponible',
  error: 'No se pudo completar',
}

const CUERPOS: Record<string, string> = {
  ok: 'Hemos movido la cita al horario propuesto. Ya está confirmada.',
  invalido: MENSAJE_ENLACE_INVALIDO,
  invalida: MENSAJE_INVALID_DATA,
  aceptada: MENSAJE_YA_ACEPTADA,
  sin_propuesta: MENSAJE_SIN_PROPUESTA,
  ocupado: MENSAJE_OCUPADO,
  error: TEXTO_ERROR,
}

/**
 * Datos reales del servidor. Sólo llegan aquí después de revalidar el HMAC
 * y confirmar que la cita está `confirmada` con la fecha y hora firmadas:
 * una URL fabricada nunca puede completar este objeto.
 */
export interface DatosResultado {
  fecha: string
  hora: string
  mascota: string
  ref: string
}

interface Props {
  codigo: string
  datos?: DatosResultado
}

/**
 * Pantalla de resultado.
 *
 * Sólo pinta texto fijo más los datos que el servidor ya verificó. No lee
 * ninguna cita: esa lectura, exclusivamente token-gated, vive en
 * `leerCitaResultado`.
 */
export default async function ResultadoAceptacion({ codigo, datos }: Props) {
  const esExito = codigo === 'ok' && Boolean(datos)
  const clave = TITULOS[codigo] ? codigo : 'error'
  const referencia = datos?.ref ?? ''

  const negocio = await getNegocio()
  const whatsapp = enlaceWhatsApp(
    negocio,
    mensajeDeContacto(referencia || 'nuestra clínica', datos?.mascota ?? ''),
  )
  const telefono = enlaceTelefono(negocio)

  return (
    <div className="max-w-2xl mx-auto w-full px-6 py-16 flex flex-col gap-8">
      <div className="flex justify-center">
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center ${
            esExito ? 'bg-accent-green-light' : 'bg-background'
          }`}
          aria-hidden="true"
        >
          <span className="text-32">{esExito ? '✓' : '!'}</span>
        </div>
      </div>

      <div className="flex flex-col gap-3 text-center">
        <h1 className="text-32 font-semibold text-text-heading">{TITULOS[clave]}</h1>
        <p className="text-18 text-text-muted">{CUERPOS[clave]}</p>
      </div>

      {esExito && datos && (
        <Card className="flex flex-col gap-3 text-center">
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-3">
            <DatoResultado label="Mascota" valor={datos.mascota} />
            <DatoResultado label="Fecha" valor={formatCitaDate(datos.fecha)} />
            <DatoResultado label="Hora" valor={formatCitaTime(datos.hora)} />
          </dl>
          <p className="text-12 text-text-muted uppercase tracking-wide">
            Referencia {datos.ref}
          </p>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        {whatsapp && (
          <Button asChild variant={esExito ? 'secondary' : 'primary'} fullWidth>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
              Contactar por WhatsApp
            </a>
          </Button>
        )}
        {telefono && (
          <Button asChild variant="outline" fullWidth>
            <a href={telefono} referrerPolicy="no-referrer">Llamar a la clínica</a>
          </Button>
        )}
      </div>

      <p className="text-12 text-text-muted text-center">
        Si crees que esto es un error, indícanos la referencia de la cita al contactar.
      </p>
    </div>
  )
}

function DatoResultado({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-12 text-text-muted">{label}</dt>
      <dd className="text-14 font-semibold text-text-main">{valor}</dd>
    </div>
  )
}
