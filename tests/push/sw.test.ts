import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const raiz = process.cwd()

test('sw.js: handlers de push y notificationclick, sin fetch ni caché', () => {
  const sw = readFileSync(path.join(raiz, 'public', 'sw.js'), 'utf8')
  assert.match(sw, /addEventListener\(\s*['"]push['"]/)
  assert.match(sw, /addEventListener\(\s*['"]notificationclick['"]/)
  assert.doesNotMatch(sw, /addEventListener\(\s*['"]fetch['"]/)
  assert.doesNotMatch(sw, /\bcaches\b/)
})

test('existe un único registro de Service Worker y está en el hook admin', () => {
  const salida = execSync(
    "grep -rl 'serviceWorker.register' src --include='*.ts' --include='*.tsx' || true",
    { encoding: 'utf8', cwd: raiz },
  )
  const lineas = salida.split('\n').filter(Boolean)
  assert.equal(lineas.length, 1, `registros encontrados: ${lineas.join(', ') || 'ninguno'}`)
  assert.match(lineas[0].replace(/\\/g, '/'), /useNotificacionesPush\.ts$/)
})

test('el hook registra /sw.js con scope /admin', () => {
  const hook = readFileSync(
    path.join(
      raiz,
      'src',
      'app',
      'admin',
      '(panel)',
      'ajustes',
      '_components',
      'useNotificacionesPush.ts',
    ),
    'utf8',
  )
  assert.match(
    hook,
    /register\(\s*['"]\/sw\.js['"]\s*,\s*\{\s*scope:\s*['"]\/admin['"]\s*\}\s*\)/,
  )
})
