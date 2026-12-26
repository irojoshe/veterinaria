import assert from 'node:assert/strict'
import { describe, it, before, after } from 'node:test'

/**
 * Registro/eliminación de suscripciones en Cloudflare KV + endpoints
 * inválidos (404/500) y registros corruptos, con `fetch` stubbeado: cero red.
 */

const originalFetch = globalThis.fetch
const FLAGS = [
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_KV_NAMESPACE_ID',
  'CLOUDFLARE_API_TOKEN',
] as const

type Captura = { url: string; method: string; auth: string | null; body: string | null }

function stub(respuesta: (url: string) => Response): void {
  globalThis.fetch = (async (input: RequestInfo | URL) =>
    respuesta(String(input))) as typeof fetch
}

/** Stub que registra cada llamada; `responder` opcional da la respuesta. */
function stubCapturas(capturas: Captura[], responder?: () => Response): void {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturas.push({
      url: String(input),
      method: init?.method ?? 'GET',
      auth: new Headers(init?.headers).get('authorization'),
      body: typeof init?.body === 'string' ? init.body : null,
    })
    return responder ? responder() : new Response(null, { status: 200 })
  }) as typeof fetch
}

describe('Push — KV: altas, bajas, inválidas y registros corruptos', () => {
  const originales: Record<string, string | undefined> = {}

  before(() => {
    for (const clave of FLAGS) originales[clave] = process.env[clave]
    process.env.CLOUDFLARE_ACCOUNT_ID = 'cuenta-prueba'
    process.env.CLOUDFLARE_KV_NAMESPACE_ID = 'ns-prueba'
    process.env.CLOUDFLARE_API_TOKEN = 'token-prueba'
  })

  after(() => {
    globalThis.fetch = originalFetch
    for (const clave of FLAGS) {
      if (originales[clave] === undefined) delete process.env[clave]
      else process.env[clave] = originales[clave]
    }
  })

  it('kvGuardar: PUT con bearer, clave codificada y valor exacto', async () => {
    const capturas: Captura[] = []
    stubCapturas(capturas)
    const { kvGuardar } = await import('../../src/lib/push/kv')
    await kvGuardar('sub:admin:abc', '{"endpoint":"x"}')
    assert.equal(capturas.length, 1)
    const [captura] = capturas
    assert.equal(captura.method, 'PUT')
    assert.match(
      captura.url,
      /\/accounts\/cuenta-prueba\/storage\/kv\/namespaces\/ns-prueba\/values\/sub%3Aadmin%3Aabc$/,
    )
    assert.ok(captura.auth?.startsWith('Bearer '))
    assert.equal(captura.body, '{"endpoint":"x"}')
  })

  it('kvLeer: 404 devuelve null (clave ausente) y 500 lanza', async () => {
    stub(() => new Response(null, { status: 404 }))
    const { kvLeer } = await import('../../src/lib/push/kv')
    assert.equal(await kvLeer('sub:admin:ausente'), null)
    stub(() => new Response(null, { status: 500 }))
    await assert.rejects(() => kvLeer('sub:admin:x'), /KV leer: HTTP 500/)
  })

  it('kvBorrar: 404 no es error (ya no existe) y 500 lanza', async () => {
    stub(() => new Response(null, { status: 404 }))
    const { kvBorrar } = await import('../../src/lib/push/kv')
    await kvBorrar('sub:admin:x')
    stub(() => new Response(null, { status: 500 }))
    await assert.rejects(() => kvBorrar('sub:admin:x'), /KV borrar: HTTP 500/)
  })

  it('guardarSuscripcion persiste endpoint+keys+creada bajo la clave hash', async () => {
    const capturas: Captura[] = []
    stubCapturas(capturas)
    const { guardarSuscripcion } = await import('../../src/lib/push/suscripciones')
    const { claveSuscripcion } = await import('../../src/lib/push/claves')
    const endpoint = 'https://push.example/xyz'
    await guardarSuscripcion('admin-1', { endpoint, keys: { p256dh: 'p', auth: 'a' } })
    const [captura] = capturas
    assert.ok(captura.url.endsWith(encodeURIComponent(claveSuscripcion('admin-1', endpoint))))
    const registro = JSON.parse(captura.body ?? 'null') as {
      endpoint: string
      keys: { p256dh: string; auth: string }
      creada: string
    }
    assert.equal(registro.endpoint, endpoint)
    assert.equal(registro.keys.p256dh, 'p')
    assert.ok(registro.creada)
  })

  it('eliminarSuscripcion: DELETE exacto sobre la clave derivada del endpoint', async () => {
    const capturas: Captura[] = []
    stubCapturas(capturas)
    const { eliminarSuscripcion } = await import('../../src/lib/push/suscripciones')
    const { claveSuscripcion } = await import('../../src/lib/push/claves')
    const endpoint = 'https://push.example/xyz'
    await eliminarSuscripcion('admin-1', endpoint)
    const [captura] = capturas
    assert.equal(captura.method, 'DELETE')
    assert.ok(captura.url.endsWith(encodeURIComponent(claveSuscripcion('admin-1', endpoint))))
  })

  it('listarTodas omite registros corruptos y devuelve sólo los válidos', async () => {
    stub((url) => {
      if (url.includes('/keys?')) {
        return Response.json({
          result: [{ name: 'sub:admin:buena' }, { name: 'sub:admin:mala' }],
          result_info: {},
        })
      }
      if (url.includes('sub%3Aadmin%3Abuena')) {
        return new Response(
          JSON.stringify({
            endpoint: 'https://push.example/buena',
            keys: { p256dh: 'p', auth: 'a' },
            creada: '2026-01-01',
          }),
          { status: 200 },
        )
      }
      return new Response('esto no es json {{', { status: 200 })
    })
    const { listarTodas } = await import('../../src/lib/push/suscripciones')
    const lista = await listarTodas()
    assert.equal(lista.length, 1)
    assert.equal(lista[0].clave, 'sub:admin:buena')
    assert.equal(lista[0].suscripcion.endpoint, 'https://push.example/buena')
  })
})
