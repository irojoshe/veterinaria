import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Diagnóstico de Secrets Scanning para Netlify.
 *
 * Ejecutar DENTRO del entorno de build de Netlify (después de `next build`,
 * antes de que Secrets Scanning escanee los artefactos).
 *
 * Lee los valores de las variables secretas desde process.env (sin imprimirlos),
 * genera sus codificaciones (texto plano, Base64, URL encoding) y escanea
 * los artefactos de salida buscando coincidencias.
 *
 * Salida: nombre de variable, ruta de archivo, cantidad de coincidencias.
 * Nunca imprime el valor del secreto.
 */

const SECRET_VAR_NAMES = [
  'RESEND_API_KEY',
  'CITA_ACEPTACION_SECRET',
  'SUPABASE_SERVICE_ROLE_KEY',
  'IMAGEKIT_PRIVATE_KEY',
]

const SCAN_DIRS = ['.next', 'netlify']
const EXTENSIONS = ['.js', '.mjs', '.json', '.ts', '.map', '.html', '.txt']

function urlEncode(value) {
  return encodeURIComponent(value)
}

function base64Encode(value) {
  return Buffer.from(value, 'utf8').toString('base64')
}

function scanFile(filePath, patterns) {
  let content
  try {
    content = readFileSync(filePath, 'utf8')
  } catch {
    return []
  }

  const results = []
  for (const { name, value } of patterns) {
    let count = 0
    let index = 0
    while ((index = content.indexOf(value, index)) !== -1) {
      count++
      index += value.length
    }
    if (count > 0) {
      results.push({ name, count })
    }
  }
  return results
}

function walkDir(dir, fileList) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return
  }
  for (const entry of entries) {
    const fullPath = join(dir, entry)
    try {
      const stat = statSync(fullPath)
      if (stat.isDirectory()) {
        walkDir(fullPath, fileList)
      } else if (stat.isFile() && EXTENSIONS.includes(fullPath.split('.').pop())) {
        fileList.push(fullPath)
      }
    } catch {
      // ignorar archivos inaccesibles
    }
  }
}

function main() {
  // 1. Recopilar valores secretos del entorno (SIN imprimirlos)
  const secretPatterns = []
  for (const varName of SECRET_VAR_NAMES) {
    const value = process.env[varName]
    if (value && value.trim() !== '') {
      const clean = value.trim()
      secretPatterns.push({ name: varName, value: clean })
      secretPatterns.push({ name: varName + ' (base64)', value: base64Encode(clean) })
      secretPatterns.push({ name: varName + ' (url-encoded)', value: urlEncode(clean) })
    }
  }

  if (secretPatterns.length === 0) {
    console.log('No se encontraron variables secretas definidas en el entorno.')
    process.exit(0)
  }

  // 2. Recopilar archivos a escanear
  const files = []
  for (const dir of SCAN_DIRS) {
    walkDir(dir, files)
  }

  // 3. Escanear cada archivo
  let totalMatches = 0
  for (const file of files) {
    const matches = scanFile(file, secretPatterns)
    for (const { name, count } of matches) {
      console.log(name + ' | ' + file + ' | ' + count)
      totalMatches += count
    }
  }

  // 4. Resumen
  if (totalMatches === 0) {
    console.log('\nResultado: CERO coincidencias de secretos en artefactos.')
    process.exit(0)
  } else {
    console.log('\nResultado: ' + totalMatches + ' coincidencia(s) de secreto(s) encontrada(s) en artefactos.')
    process.exit(1)
  }
}

main()
