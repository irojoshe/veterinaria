/**
 * Origen absoluto del sitio para los enlaces que se comparten con el cliente.
 *
 * Fase 6 — la única fuente autoritativa es `SITE_URL`. Se eliminó la confianza
 * en `x-forwarded-host`: un cliente directo puede falsificar ese encabezado y
 * así inducir a la clínica a copiar un enlace apuntando a otro dominio.
 *
 * Si `SITE_URL` falta o no es una URL absoluta válida se devuelve una cadena
 * vacía. NUNCA se adivina el dominio a partir de las cabeceras: el llamador
 * informa del error y no construye ningún enlace.
 */
export function origenDelSitio(): string {
  const bruto = process.env.SITE_URL?.trim()
  if (!bruto) return ''

  let url: URL
  try {
    url = new URL(bruto)
  } catch {
    return ''
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''

  const ruta = url.pathname.replace(/\/+$/, '')
  return `${url.origin}${ruta}`
}
