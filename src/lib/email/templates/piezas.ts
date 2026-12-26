import { createElement as h } from 'react'
import { Button, Section } from '@react-email/components'
import { MARCA } from './layout.ts'

/**
 * Piezas de contenido de los correos: tarjeta de datos de la cita y
 * botón CTA. React Email sólo como presentación; sin Resend.
 */

/**
 * Tarjeta tabular de la cita (spec §5): fondo blanco, borde 1px verde,
 * esquinas redondeadas como mejora progresiva, etiquetas a la izquierda
 * y valores destacados a la derecha. Omite campos vacíos o sin valor.
 */
export function TablaDatos(props: { datos: [string, string][] }) {
  const filas = props.datos.filter(
    ([etiqueta, valor]) => etiqueta.trim() !== '' && valor.trim() !== '' && valor.trim() !== '—',
  )
  if (filas.length === 0) return null

  return h(
    'table',
    {
      role: 'presentation',
      width: '100%',
      style: { width: '100%', borderCollapse: 'separate', borderSpacing: 0, margin: '18px 0 4px' },
    },
    h(
      'tbody',
      null,
      h(
        'tr',
        null,
        h(
          'td',
          {
            style: {
              border: `1px solid ${MARCA.verde}`,
              borderRadius: 8,
              backgroundColor: MARCA.blanco,
              padding: '8px 18px',
            },
          },
          h(
            'table',
            { role: 'presentation', width: '100%', style: { width: '100%', borderCollapse: 'collapse' } },
            h(
              'tbody',
              null,
              filas.map(([etiqueta, valor], i) =>
                h(
                  'tr',
                  { key: i },
                  h(
                    'td',
                    {
                      style: {
                        padding: '6px 0',
                        color: MARCA.secundario,
                        fontSize: 14,
                        lineHeight: '20px',
                        verticalAlign: 'top',
                      },
                    },
                    etiqueta,
                  ),
                  h(
                    'td',
                    {
                      style: {
                        padding: '6px 0',
                        color: MARCA.titulo,
                        fontSize: 16,
                        lineHeight: '22px',
                        fontWeight: 600,
                        textAlign: 'right',
                      },
                    },
                    valor,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  )
}

/**
 * Botón CTA centrado (spec §6): verde de marca, píldora 24px, 16/700,
 * altura mínima 48px por el interlineado, máximo ~320px. El componente
 * Button ya genera el fallback de Outlook (`mso-padding-alt`).
 */
export function BotonCta(props: { etiqueta: string; url: string }) {
  return h(
    Section,
    { style: { margin: '24px 0 8px', textAlign: 'center' } },
    h(
      Button,
      {
        href: props.url,
        style: {
          backgroundColor: MARCA.verde,
          color: MARCA.blanco,
          padding: '14px 24px',
          borderRadius: 24,
          fontSize: 16,
          fontWeight: 700,
          lineHeight: '20px',
          textDecoration: 'none',
          display: 'inline-block',
          maxWidth: 320,
        },
      },
      props.etiqueta,
    ),
  )
}
