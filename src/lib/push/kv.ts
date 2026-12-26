/**
 * Acceso a Cloudflare KV por la REST API v4 (sin SDK: una dependencia
 * menos y control total de errores). Las funciones devuelven null/true para
 * los casos esperados (clave ausente) y LANZAN ante fallos inesperados: el
 * llamador decide. Ningún mensaje incluye el token de la API.
 */

interface ConfigKv {
  cuenta: string
  namespace: string
  token: string
}

function configKv(): ConfigKv {
  const cuenta = process.env.CLOUDFLARE_ACCOUNT_ID
  const namespace = process.env.CLOUDFLARE_KV_NAMESPACE_ID
  const token = process.env.CLOUDFLARE_API_TOKEN
  if (!cuenta || !namespace || !token) {
    throw new Error(
      'Faltan variables de Cloudflare KV (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_KV_NAMESPACE_ID, CLOUDFLARE_API_TOKEN).',
    )
  }
  return { cuenta, namespace, token }
}

async function pedir(ruta: string, init?: RequestInit): Promise<Response> {
  const { cuenta, namespace, token } = configKv()
  const url = `https://api.cloudflare.com/client/v4/accounts/${cuenta}/storage/kv/namespaces/${namespace}/${ruta}`
  return await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body !== undefined ? { 'Content-Type': 'text/plain' } : {}),
      ...init?.headers,
    },
  })
}

/** Escribe (o sobrescribe) el valor de una clave. Lanza si KV rechaza. */
export async function kvGuardar(clave: string, valor: string): Promise<void> {
  const res = await pedir(`values/${encodeURIComponent(clave)}`, {
    method: 'PUT',
    body: valor,
  })
  if (!res.ok) throw new Error(`KV guardar: HTTP ${res.status}`)
}

/** Lee una clave; null si no existe. Lanza ante cualquier otro fallo. */
export async function kvLeer(clave: string): Promise<string | null> {
  const res = await pedir(`values/${encodeURIComponent(clave)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`KV leer: HTTP ${res.status}`)
  return await res.text()
}

/**
 * Borra una clave. Que no exista (404) no es error: el objetivo —que no
 * quede— ya se cumplió.
 */
export async function kvBorrar(clave: string): Promise<void> {
  const res = await pedir(`values/${encodeURIComponent(clave)}`, { method: 'DELETE' })
  if (res.ok || res.status === 404) return
  throw new Error(`KV borrar: HTTP ${res.status}`)
}

/** Lista nombres de clave bajo un prefijo (máx. 5 páginas de 1000). */
export async function kvListar(prefijo: string): Promise<string[]> {
  const nombres: string[] = []
  let cursor: string | undefined
  for (let pagina = 0; pagina < 5; pagina++) {
    const params = new URLSearchParams({ prefix: prefijo, per_page: '1000' })
    if (cursor) params.set('cursor', cursor)
    const res = await pedir(`keys?${params.toString()}`)
    if (!res.ok) throw new Error(`KV listar: HTTP ${res.status}`)
    const cuerpo = (await res.json()) as {
      result?: { name: string }[]
      result_info?: { cursor?: string }
    }
    for (const fila of cuerpo.result ?? []) nombres.push(fila.name)
    cursor = cuerpo.result_info?.cursor
    if (!cursor) break
  }
  return nombres
}
