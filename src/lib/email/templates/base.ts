import { createElement as h } from 'react'
import { createRequire } from 'node:module'
import type { BorradorCorreo } from '../contract'
import { LayoutEmail } from './layout'
import { BotonCta, TablaDatos } from './piezas'

/**
 * `react-dom/server` está prohibido como import estático en la capa RSC de
 * Next (los route handlers viven ahí): el compilador lo rechaza en build.
 * Se carga en tiempo de ejecución con `createRequire`, fuera del grafo de
 * imports, para conservar el render SÍNCRONO sin tocar el pipeline
 * preparar/dispatcher ni las pruebas. `process.cwd()` es la raíz del
 * proyecto en dev, build, Vercel, Netlify y `npm test`.
 */
const obligar = createRequire(`${process.cwd()}/package.json`)
const { renderToStaticMarkup } = obligar('react-dom/server') as typeof import('react-dom/server')

export interface EsquemaCorreo {
  /** Tipo de notificación: fija el badge de identificación visual. */
  tipo: string
  asunto: string
  /** Saludo personalizado cuando el destinatario lo permite (spec §3.7). */
  saludo?: string
  titulo: string
  parrafos: string[]
  datos?: [string, string][]
  cta?: { etiqueta: string; url: string }
  nota?: string
}

function textoPlano(esquema: EsquemaCorreo): string {
  const partes: string[] = []
  if (esquema.saludo) partes.push(esquema.saludo)
  partes.push(esquema.titulo, esquema.parrafos.join('\n\n'))
  const datos = (esquema.datos ?? [])
    .filter(([, valor]) => valor.trim() !== '' && valor.trim() !== '—')
    .map(([etiqueta, valor]) => `${etiqueta}: ${valor}`)
    .join('\n')
  if (datos) partes.push(datos)
  if (esquema.cta) partes.push(`${esquema.cta.etiqueta}: ${esquema.cta.url}`)
  if (esquema.nota) partes.push(esquema.nota)
  partes.push('— Huella')
  return partes.join('\n\n')
}

/**
 * HTML + texto plano con React Email como única capa de presentación.
 * Síncrono con `renderToStaticMarkup`: los componentes son estáticos y no
 * suspenden, así no se altera el pipeline preparar/dispatcher ni las
 * pruebas. Tipografía exacta de la spec §2 (saludo/título 28-34-700,
 * cuerpo 16-24, nota 13-20).
 */
export function renderizar(esquema: EsquemaCorreo): BorradorCorreo {
  const preheader = (esquema.parrafos[0] ?? esquema.titulo).slice(0, 140)
  const html =
    '<!DOCTYPE html>' +
    renderToStaticMarkup(
      h(
        LayoutEmail,
        { tipo: esquema.tipo, preheader },
        esquema.saludo
          ? h(
              'p',
              { style: { margin: '0 0 4px', fontSize: 28, lineHeight: '34px', fontWeight: 700, color: '#243f39' } },
              esquema.saludo,
            )
          : null,
        h(
          'h1',
          { style: { margin: '0 0 14px', fontSize: 28, lineHeight: '34px', fontWeight: 700, color: '#243f39' } },
          esquema.titulo,
        ),
        ...esquema.parrafos.map((parrafo, i) =>
          h(
            'p',
            { key: i, style: { margin: '0 0 12px', fontSize: 16, lineHeight: '24px', color: '#243f39' } },
            parrafo,
          ),
        ),
        esquema.datos?.length ? h(TablaDatos, { datos: esquema.datos }) : null,
        esquema.cta ? h(BotonCta, { etiqueta: esquema.cta.etiqueta, url: esquema.cta.url }) : null,
        esquema.nota
          ? h('p', { style: { margin: '16px 0 0', fontSize: 13, lineHeight: '20px', color: '#64736b' } }, esquema.nota)
          : null,
      ),
    )
  return { asunto: esquema.asunto, texto: textoPlano(esquema), html }
}
