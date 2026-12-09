import { createElement as h, type ReactNode } from 'react'
import { Body, Container, Head, Html, Img, Preview, Section, Text } from '@react-email/components'

/**
 * Layout común de los seis correos (React Email, capa de presentación
 * únicamente). Tokens exactos de la identidad HuellaVet: `pasta.figcraft`
 * confirmado en `src/styles/globals.css`. Sin JSX a propósito: la cadena
 * runtime (worker, tests) se empaqueta con esbuild sin transformación.
 *
 * Procedencia de la fotografía (ver odd/tasks/emails-diseno-profesional.md):
 * Pexels — "Dog and Cat Walking Outdoors in Romania" de Septimiu Lupea,
 * licencia Pexels (uso comercial libre), original 3403x2202, recortada a
 * 1200x500 y alojada en el ImageKit del proyecto.
 */

const MARCA = {
  cabecera: '#173f38',
  titulo: '#243f39',
  secundario: '#64736b',
  verde: '#205c50',
  pagina: '#f7f5ef',
  blanco: '#ffffff',
  borde: '#dde4dc',
  claro: '#c5d4c8',
} as const

const FUENTE = "'DM Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

/** Foto horizontal compartida por los seis tipos (ImageKit del proyecto). */
const FOTO_HERO = 'https://ik.imagekit.io/dwtmydk88/emails/huellavet-hero-1200x500.jpg'
const ALT_HERO = 'Perro y gato caminando juntos en un prado soleado'

const PIE_MENSAJE =
  'Gracias por confiar en Huella Vet. Cuidamos de quienes forman parte de tu familia.'

interface Identidad {
  etiqueta: string
  fondo: string
  texto: string
}

/** Badge por tipo: etiqueta y paleta de estados (spec §7). */
export const IDENTIDADES: Record<string, Identidad> = {
  solicitud_recibida: { etiqueta: 'SOLICITUD RECIBIDA', fondo: '#faf0da', texto: '#8d5d17' },
  aviso_admin: { etiqueta: 'NUEVA SOLICITUD', fondo: '#eaf1f5', texto: '#416575' },
  confirmacion: { etiqueta: 'CITA CONFIRMADA', fondo: '#e9f0e8', texto: '#205c50' },
  modificacion: { etiqueta: 'CAMBIO PROPUESTO', fondo: '#eaf1f5', texto: '#416575' },
  cancelacion: { etiqueta: 'CITA CANCELADA', fondo: '#f9ebe7', texto: '#a34539' },
  recordatorio: { etiqueta: 'RECORDATORIO', fondo: '#faf0da', texto: '#8d5d17' },
}

function sitioActual(): { url: string; etiqueta: string } | null {
  const url = (process.env.SITE_URL ?? '').trim().replace(/\/+$/, '')
  if (!url) return null
  try {
    return { url, etiqueta: new URL(url).hostname.replace(/^www\./, '') }
  } catch {
    return null
  }
}

/** Cabecera + foto + badge + contenido + pie de marca (spec §3). */
export function LayoutEmail(props: { tipo: string; preheader: string; children?: ReactNode }) {
  const identidad = IDENTIDADES[props.tipo] ?? {
    etiqueta: props.tipo,
    fondo: MARCA.pagina,
    texto: MARCA.secundario,
  }
  const sitio = sitioActual()

  return h(
    Html,
    { lang: 'es' },
    h(
      Head,
      null,
      h('style', null, '@media only screen and (max-width:480px){.contenido{padding:20px !important}}'),
    ),
    h(Preview, null, props.preheader),
    h(
      Body,
      { style: { margin: 0, backgroundColor: MARCA.pagina, fontFamily: FUENTE } },
      h(
        Container,
        { style: { maxWidth: 600, margin: '0 auto', backgroundColor: MARCA.blanco } },
        h(
          Section,
          { style: { backgroundColor: MARCA.cabecera, padding: '26px 32px 22px' } },
          h(
            Text,
            { style: { margin: 0, color: MARCA.blanco, fontSize: 30, lineHeight: '36px', fontWeight: 700 } },
            'Huella Vet',
          ),
          h(
            Text,
            { style: { margin: '4px 0 0', color: MARCA.claro, fontSize: 13, lineHeight: '20px' } },
            'Clínica veterinaria cercana',
          ),
        ),
        h(
          Section,
          null,
          h(Img, {
            src: FOTO_HERO,
            alt: ALT_HERO,
            width: 1200,
            height: 500,
            style: { display: 'block', width: '100%', maxWidth: 600, height: 'auto', border: 0 },
          }),
        ),
        h(
          Section,
          { className: 'contenido', style: { padding: '24px 32px 24px' } },
          h(
            Text,
            {
              style: {
                display: 'inline-block',
                margin: 0,
                padding: '5px 12px',
                borderRadius: 999,
                backgroundColor: identidad.fondo,
                color: identidad.texto,
                fontSize: 12,
                lineHeight: '16px',
                fontWeight: 600,
              },
            },
            identidad.etiqueta,
          ),
          h('div', { style: { height: 16 } }, ''),
          props.children,
        ),
        h(
          Section,
          {
            style: {
              backgroundColor: MARCA.pagina,
              borderTop: `1px solid ${MARCA.borde}`,
              padding: '20px 32px 24px',
            },
          },
          h(Text, { style: { margin: 0, color: MARCA.secundario, fontSize: 13, lineHeight: '20px' } }, PIE_MENSAJE),
          h(
            Text,
            { style: { margin: '10px 0 0', color: MARCA.secundario, fontSize: 13, lineHeight: '20px' } },
            'Huella Vet',
            sitio ? ' · ' : null,
            sitio ? h('a', { href: sitio.url, style: { color: MARCA.verde, textDecoration: 'underline' } }, sitio.etiqueta) : null,
          ),
        ),
      ),
    ),
  )
}

export { MARCA, FUENTE }
