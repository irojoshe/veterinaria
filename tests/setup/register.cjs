'use strict'

// Redirige `require('server-only')` a un stub vacío: el paquete no existe
// como módulo real (sólo es una marca de Next a nivel de tipos). Se carga
// con `node --require ./tests/setup/register.cjs --test …`.
// También stubbea `next/headers` para poder importar módulos de servidor
// (p. ej. supabase/server) fuera de Next en los tests de integración.
const Module = require('module')
const fs = require('fs')
const path = require('path')

const STUB = path.join(__dirname, 'server-only-stub.cjs')
const NEXT_HEADERS_STUB = path.join(__dirname, 'next-headers-stub.cjs')
const original = Module._resolveFilename

Module._resolveFilename = function (request, ...resto) {
  if (request === 'server-only') return STUB
  if (request === 'next/headers') return NEXT_HEADERS_STUB
  // Alias `@/*` de tsconfig.test: resuelve al JS compilado en .test-dist.
  if (request.startsWith('@/')) {
    const base = path.join(__dirname, '..', '..', '.test-dist', 'src', request.slice(2))
    if (fs.existsSync(base + '.js')) return base + '.js'
    const indice = path.join(base, 'index.js')
    if (fs.existsSync(indice)) return indice
  }
  return original.call(this, request, ...resto)
}
