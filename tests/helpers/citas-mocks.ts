import path from 'node:path'

/**
 * Infra compartida para tests de integración de `crearSolicitudCita`.
 * Stubbea fetch (Supabase) y el módulo de aviso Push (espía).
 * Usa un objeto holder para evitar problemas de live-bindings en CJS.
 */

const raiz = process.cwd()

export const mocks = {
  pushCalls: [] as string[],
  rpcMock: ((_url: string, _init?: RequestInit) => null) as (
    url: string,
    init?: RequestInit,
  ) => Response | null,
}

let originalFetch: typeof globalThis.fetch
let originalFlag: string | undefined
let originalServiceKey: string | undefined
let originalUrl: string | undefined

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function rutaAvisoCompilada(): string {
  const js = path.join(raiz, '.test-dist', 'src', 'lib', 'push', 'aviso.js')
  try {
    require('node:fs').accessSync(js)
    return js
  } catch {
    return path.join(raiz, 'src', 'lib', 'push', 'aviso.ts')
  }
}

export function instalarMocks(): void {
  originalFetch = globalThis.fetch
  originalFlag = process.env.PUSH_SEND_ENABLED
  originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL

  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-dummy'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
  process.env.PUSH_SEND_ENABLED = 'false'

  const ruta = rutaAvisoCompilada()
  mocks.pushCalls = []
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const original = require(ruta) as Record<string, unknown>
  require.cache[ruta] = {
    id: ruta,
    filename: ruta,
    loaded: true,
    exports: {
      ...original,
      enviarAvisoNuevaSolicitud: async (citaId: string) => {
        mocks.pushCalls.push(citaId)
        return { modo: 'simulado', enviados: 0, borrados: 0, fallos: 0 }
      },
    },
  } as NodeModule

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    const desdeRpc = mocks.rpcMock(url, init)
    if (desdeRpc) return desdeRpc
    if (url.includes('/rest/v1/citas') && (!init?.method || init.method === 'GET')) {
      return json([])
    }
    if (url.includes('cloudflare') || url.includes('/kv/')) {
      throw new Error('KV no debe consultarse con PUSH_SEND_ENABLED=false')
    }
    throw new Error(`fetch inesperado en test: ${url}`)
  }) as typeof globalThis.fetch
}

export function restaurarMocks(): void {
  globalThis.fetch = originalFetch
  if (originalFlag === undefined) delete process.env.PUSH_SEND_ENABLED
  else process.env.PUSH_SEND_ENABLED = originalFlag
  if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY
  else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl
}

export function reiniciar(): void {
  mocks.pushCalls = []
  mocks.rpcMock = () => null
}

export async function importarSolicitud() {
  return import('../../src/lib/services/citas-solicitud')
}

export const INPUT_BASE = {
  submissionKey: 'sk-test-1',
  servicioSlug: 'consulta-general',
  propietarioNombre: 'Ana Test',
  propietarioTelefono: '+541100000000',
  propietarioEmail: 'ana@example.com',
  mascotaNombre: 'Firulais',
  mascotaEspecie: 'perro',
  fecha: '2026-12-20',
  hora: '10:00',
  motivo: 'Control anual',
}
