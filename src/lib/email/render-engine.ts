import { createRequire } from 'node:module'

/**
 * Punto único de obtención de `renderToStaticMarkup`.
 *
 * Next Turbopack falla el build ante cualquier import estático de
 * `react-dom/server` alcanzable desde un route handler, y Edge Runtime no
 * puede resolverlo con `createRequire` (no hay `node_modules` en disco; el
 * paquete vive en el eszip vía import map). Por eso: el entrypoint de Edge
 * lo importa estáticamente y lo registra aquí en tiempo de carga;
 * Node/Next/tests caen al `createRequire` perezoso en la primera render.
 */
export type Renderizador = typeof import('react-dom/server').renderToStaticMarkup

let registrado: Renderizador | undefined

/** Edge: `index.ts` llama esto al cargar, antes de servir la primera petición. */
export function registrarRenderizador(fn: Renderizador): void {
  registrado = fn
}

/** Devuelve el renderizador activo; en Node sólo resuelve en la primera llamada. */
export function obtenerRenderizador(): Renderizador {
  if (registrado) return registrado
  const obligar = createRequire(`${process.cwd()}/package.json`)
  registrado = (obligar('react-dom/server') as typeof import('react-dom/server')).renderToStaticMarkup
  return registrado
}
