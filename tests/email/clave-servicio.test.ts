import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { createSupabaseNodeClient } from '../../src/lib/supabase/node'

const original = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  nuevo: process.env.HUELLAVET_SERVICE_ROLE_KEY,
  antiguo: process.env.SUPABASE_SERVICE_ROLE_KEY,
}

function restaurar(nombre: string, valor: string | undefined): void {
  if (valor === undefined) delete process.env[nombre]
  else process.env[nombre] = valor
}

/** `supabaseKey` es `protected` en supabase-js; lo leemos igual para el assert. */
function claveExpuesta(cliente: ReturnType<typeof createSupabaseNodeClient>): string {
  return (cliente as unknown as { supabaseKey: string }).supabaseKey
}

afterEach(() => {
  restaurar('NEXT_PUBLIC_SUPABASE_URL', original.url)
  restaurar('HUELLAVET_SERVICE_ROLE_KEY', original.nuevo)
  restaurar('SUPABASE_SERVICE_ROLE_KEY', original.antiguo)
})

describe('Clave de servicio: HUELLAVET_SERVICE_ROLE_KEY (prefijo SUPABASE_ reservado en Edge)', () => {
  it('funciona sólo con el nombre nuevo', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proyecto.supabase.co'
    process.env.HUELLAVET_SERVICE_ROLE_KEY = 'clave-nueva'
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const cliente = createSupabaseNodeClient()
    assert.equal(claveExpuesta(cliente), 'clave-nueva')
  })

  it('mantiene SUPABASE_SERVICE_ROLE_KEY como respaldo (Netlify y local)', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proyecto.supabase.co'
    delete process.env.HUELLAVET_SERVICE_ROLE_KEY
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'clave-antigua'
    const cliente = createSupabaseNodeClient()
    assert.equal(claveExpuesta(cliente), 'clave-antigua')
  })

  it('con las dos definidas, manda la nueva', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proyecto.supabase.co'
    process.env.HUELLAVET_SERVICE_ROLE_KEY = 'clave-nueva'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'clave-antigua'
    const cliente = createSupabaseNodeClient()
    assert.equal(claveExpuesta(cliente), 'clave-nueva')
  })

  it('sin ninguna, el error menciona el nombre nuevo', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proyecto.supabase.co'
    delete process.env.HUELLAVET_SERVICE_ROLE_KEY
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    assert.throws(() => createSupabaseNodeClient(), /HUELLAVET_SERVICE_ROLE_KEY/)
  })
})
