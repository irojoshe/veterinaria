import type { BorradorCorreo } from '../contract'

/**
 * Renderizado de los seis correos. HTML plano con estilos en línea: nada de
 * recursos externos, que los clientes de correo bloquean. El texto plano es
 * la versión de referencia; el HTML sólo la amplía.
 */

export interface EsquemaCorreo {
  asunto: string
  titulo: string
  parrafos: string[]
  datos?: [string, string][]
  cta?: { etiqueta: string; url: string }
  nota?: string
}

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function filasHtml(datos: [string, string][]): string {
  const items = datos
    .map(
      ([etiqueta, valor]) =>
        `<tr><td style="padding:6px 0;color:#6b7280;font-size:14px;">${escaparHtml(etiqueta)}</td>` +
        `<td style="padding:6px 0;color:#111827;font-size:14px;font-weight:600;text-align:right;">${escaparHtml(valor)}</td></tr>`,
    )
    .join('')

  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:16px 0;">${items}</table>`
}

function botonHtml(cta: { etiqueta: string; url: string }): string {
  return (
    `<p style="margin:24px 0;"><a href="${escaparHtml(cta.url)}" ` +
    `style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;` +
    `padding:12px 20px;border-radius:8px;font-weight:600;font-size:15px;">${escaparHtml(cta.etiqueta)}</a></p>`
  )
}

export function renderizar(esquema: EsquemaCorreo): BorradorCorreo {
  const parrafosTexto = esquema.parrafos.join('\n\n')

  const datosTexto = (esquema.datos ?? [])
    .map(([etiqueta, valor]) => `${etiqueta}: ${valor}`)
    .join('\n')

  const partes = [esquema.titulo, parrafosTexto]
  if (datosTexto) partes.push(datosTexto)
  if (esquema.cta) partes.push(`${esquema.cta.etiqueta}: ${esquema.cta.url}`)
  if (esquema.nota) partes.push(esquema.nota)
  partes.push('— Huella')

  const htmlParrafos = esquema.parrafos
    .map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#374151;">${escaparHtml(p)}</p>`)
    .join('')

  const html = [
    '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;">',
    `<h1 style="font-size:22px;margin:0 0 16px;color:#111827;">${escaparHtml(esquema.titulo)}</h1>`,
    htmlParrafos,
    esquema.datos?.length ? filasHtml(esquema.datos) : '',
    esquema.cta ? botonHtml(esquema.cta) : '',
    esquema.nota
      ? `<p style="margin:16px 0 0;font-size:13px;color:#6b7280;">${escaparHtml(esquema.nota)}</p>`
      : '',
    '<p style="margin:24px 0 0;font-size:13px;color:#6b7280;">— Huella</p>',
    '</div>',
  ].join('')

  return { asunto: esquema.asunto, texto: partes.join('\n\n'), html }
}
