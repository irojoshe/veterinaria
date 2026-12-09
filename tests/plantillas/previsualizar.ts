/**
 * Genera las seis previsualizaciones HTML y comprueba los requisitos de
 * la spec §11. NO envía nada ni toca Supabase: sólo renderiza con datos
 * ficticios de los fixtures.
 *
 * Uso: npm run preview:emails
 *   → .test-dist/previsualizaciones/<tipo>.html (abrir en el navegador)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CitaCorreo } from '../../src/lib/email/contract'
import { prepararCorreo } from '../../src/lib/email/preparar'
import { citaMapeada, filaNotificacion } from '../helpers/fixtures'

const TIPOS = [
  'solicitud_recibida',
  'aviso_admin',
  'confirmacion',
  'modificacion',
  'cancelacion',
  'recordatorio',
] as const

const EXTRAS: Record<string, Partial<CitaCorreo>> = {
  modificacion: { estado: 'reprogramada', fecha_propuesta: '2026-12-20', hora_propuesta: '10:30' },
}

const BADGES: Record<string, string> = {
  solicitud_recibida: 'SOLICITUD RECIBIDA',
  aviso_admin: 'NUEVA SOLICITUD',
  confirmacion: 'CITA CONFIRMADA',
  modificacion: 'CAMBIO PROPUESTO',
  cancelacion: 'CITA CANCELADA',
  recordatorio: 'RECORDATORIO',
}

/** Subcadena que debe aparecer en el CTA (null = sin botón de acción). */
const CTA_ESPERADO: Record<string, string | null> = {
  solicitud_recibida: null,
  aviso_admin: '/admin',
  confirmacion: '/contacto',
  modificacion: '/cita/aceptar',
  cancelacion: '/cita"',
  recordatorio: '/contacto',
}

function main(): void {
  const salida = join(__dirname, '..', '..', 'previsualizaciones')
  mkdirSync(salida, { recursive: true })
  let fallos = 0

  for (const tipo of TIPOS) {
    const fila = filaNotificacion({
      tipo,
      destinatario_email: 'preview@example.com',
      event_key: `preview-${tipo}`,
    })
    const cita = citaMapeada(EXTRAS[tipo] ?? {})
    const resultado = prepararCorreo(fila, cita)

    if (!resultado.ok) {
      console.error(`✗ ${tipo}: ${resultado.codigo} — ${resultado.mensaje}`)
      fallos++
      continue
    }

    const { asunto, texto, html } = resultado.valor
    const destino = join(salida, `${tipo}.html`)
    writeFileSync(destino, html, 'utf8')

    const cheques: [string, boolean][] = [
      ['doctype', html.startsWith('<!DOCTYPE html>')],
      ['badge', html.includes(BADGES[tipo])],
      ['foto-https', html.includes('https://ik.imagekit.io/') && html.includes('alt="Perro y gato')],
      ['sin-resend', !html.toLowerCase().includes('resend')],
      ['tam<100KB', Buffer.byteLength(html) < 100 * 1024],
      ['texto-plano', texto.includes('— Huella') && texto.length > 100],
      [
        'cta',
        CTA_ESPERADO[tipo] === null
          ? !html.includes('background-color:#205c50')
          : html.includes(`href="${'http'}`) && html.includes(CTA_ESPERADO[tipo] as string),
      ],
    ]
    const malos = cheques.filter(([, ok]) => !ok).map(([nombre]) => nombre)
    if (malos.length > 0) fallos++

    console.log(
      `${malos.length ? '✗' : '✓'} ${tipo}.html · ${Buffer.byteLength(html)} bytes · ${asunto}` +
        (malos.length ? ` · FALLOS: ${malos.join(', ')}` : ''),
    )
  }

  if (fallos > 0) {
    console.error(`\n${fallos} plantilla(s) con fallos de comprobación.`)
    process.exitCode = 1
    return
  }
  console.log(`\n6/6 comprobaciones OK · Previsualizaciones en: ${salida}`)
}

main()
