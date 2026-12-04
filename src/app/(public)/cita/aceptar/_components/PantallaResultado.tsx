import { TOKEN_ACEPTACION_REGEX } from '@/lib/auth/aceptacion-token'
import { leerCitaResultado } from '@/lib/services/citas-resultado'
import { getCitaReference } from '@/lib/types'
import { UUID_CITA_REGEX } from '@/lib/validations/cita'
import ResultadoAceptacion, { type DatosResultado } from './ResultadoAceptacion'

export interface ParamsResultado {
  id: string
  t: string
  fp: string
  hp: string
}

/**
 * Fase 6 — pantalla de resultado del Post/Redirect/Get.
 *
 * `r !== 'ok'` sólo pinta texto fijo: cero consultas.
 * `r === 'ok'` exige UUID + token + propuesta firmada y revalida el HMAC
 * ANTES de tocar la base; la cita se lee únicamente con el token ya
 * verificado y sólo se pinta el éxito si está `confirmada` y su fecha y hora
 * definitivas coinciden con la propuesta firmada.
 *
 * Sin todos los parámetros no hay ninguna lectura ni ningún éxito: una URL
 * fabricada (`?r=ok&ref=ABCDEF12`) se resuelve como `invalido`.
 */
export async function pintarResultado(r: string, p: ParamsResultado) {
  if (r !== 'ok') return <ResultadoAceptacion codigo={r} />

  const token = p.t.trim().toLowerCase()
  if (!UUID_CITA_REGEX.test(p.id) || !TOKEN_ACEPTACION_REGEX.test(token)) {
    return <ResultadoAceptacion codigo="invalido" />
  }
  if (!p.fp || !p.hp) return <ResultadoAceptacion codigo="invalido" />

  const resultado = await leerCitaResultado(p.id, token, p.fp, p.hp)
  if (!resultado.ok) return <ResultadoAceptacion codigo={resultado.codigo} />

  const datos: DatosResultado = {
    fecha: resultado.cita.fecha,
    hora: resultado.cita.hora,
    mascota: resultado.cita.mascota_nombre,
    ref: getCitaReference(p.id),
  }
  return <ResultadoAceptacion codigo="ok" datos={datos} />
}
