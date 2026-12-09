'use strict'

// Redirige `require('server-only')` a un stub vacío: el paquete no existe
// como módulo real (sólo es una marca de Next a nivel de tipos). Se carga
// con `node --require ./tests/setup/register.cjs --test …`.
const Module = require('module')
const path = require('path')

const STUB = path.join(__dirname, 'server-only-stub.cjs')
const original = Module._resolveFilename

Module._resolveFilename = function (request, ...resto) {
  if (request === 'server-only') return STUB
  return original.call(this, request, ...resto)
}
