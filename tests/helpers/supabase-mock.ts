import type { SupabaseClient } from '../../src/lib/supabase/node'
import type { NotificacionFila } from '../../src/lib/email/contract'

/**
 * Mock encadenable de Supabase para el worker de notificaciones.
 *
 * Registra cada consulta (`registros`) y cada UPDATE (`updates`) para que
 * las pruebas puedan afirmar "cero escrituras en simulación" o "el cierre
 * de emergencia se intentó una sola vez". Sólo implementa las cadenas que
 * el módulo email usa realmente.
 */

interface Paso {
  metodo: string
  args: unknown[]
}

export interface Registro {
  tabla: string
  pasos: Paso[]
}

export interface OpcionesMock {
  /** Fila cruda devuelta por la lectura de `citas` (sin mapear: lo hace C1). */
  cita?: Record<string, unknown> | null
  /** Si es true, la lectura de la cita falla con error. */
  fallarLecturaCita?: boolean
  pendientes?: NotificacionFila[]
  agotadas?: NotificacionFila[]
  /** Si devuelve true para un payload de UPDATE, ese UPDATE falla. */
  fallarUpdate?: (payload: Record<string, unknown>) => boolean
}

export interface SupabaseMock {
  client: SupabaseClient
  registros: Registro[]
  updates: Record<string, unknown>[]
}

type Respuesta = { data: unknown; error: { message: string } | null }

function esClaim(pasos: Paso[]): boolean {
  return pasos.some((p) => p.metodo === 'update' && 'intentos' in (p.args[0] as object))
}

function idDe(pasos: Paso[]): string {
  const paso = pasos.find((p) => p.metodo === 'eq' && p.args[0] === 'id')
  return String(paso?.args[1])
}

export function crearSupabaseMock(opciones: OpcionesMock = {}): SupabaseMock {
  const registros: Registro[] = []
  const updates: Record<string, unknown>[] = []

  function resolver(tabla: string, pasos: Paso[]): Respuesta {
    if (tabla === 'citas') {
      if (opciones.fallarLecturaCita) return { data: null, error: { message: 'error de red simulado' } }
      return { data: opciones.cita ?? null, error: null }
    }

    const update = pasos.find((p) => p.metodo === 'update')
    if (update) {
      const payload = update.args[0] as Record<string, unknown>
      updates.push(payload)
      if (opciones.fallarUpdate?.(payload)) {
        return { data: null, error: { message: 'fallo simulado de cierre' } }
      }

      const unitario = pasos.some((p) => p.metodo === 'maybeSingle')
      if (!unitario) {
        // Cierre por lista (`cerrarAgotadas`): devuelve los ids actualizados.
        const inPaso = pasos.find((p) => p.metodo === 'in')
        const ids = (inPaso?.args[1] as string[]) ?? []
        return { data: ids.map((id) => ({ id })), error: null }
      }

      if (esClaim(pasos)) {
        const id = idDe(pasos)
        const base = [...(opciones.pendientes ?? []), ...(opciones.agotadas ?? [])].find(
          (fila) => fila.id === id,
        )
        // `null` = otro worker ganó el reclamo.
        if (!base) return { data: null, error: null }
        return { data: { ...base, ...payload }, error: null }
      }

      return {
        data: { id: idDe(pasos), estado: (payload.estado as string) ?? 'pendiente' },
        error: null,
      }
    }

    // SELECT sobre `notificaciones`: `listarAgotadas` filtra por `intentos`.
    const esAgotadas = pasos.some((p) => p.metodo === 'gte' && p.args[0] === 'intentos')
    const base = esAgotadas ? (opciones.agotadas ?? []) : (opciones.pendientes ?? [])
    // Modo evento: respeta `.in('id', …)` como haría PostgREST.
    const filtroIds = pasos.find((p) => p.metodo === 'in' && p.args[0] === 'id')
    if (filtroIds) {
      const ids = filtroIds.args[1] as string[]
      return { data: base.filter((fila) => ids.includes(fila.id)), error: null }
    }
    return { data: base, error: null }
  }

  class Consulta {
    pasos: Paso[] = []

    constructor(private readonly tabla: string) {}

    private paso(metodo: string, args: unknown[]): this {
      this.pasos.push({ metodo, args })
      return this
    }

    select(...args: unknown[]): this {
      return this.paso('select', args)
    }

    update(...args: unknown[]): this {
      return this.paso('update', args)
    }

    eq(...args: unknown[]): this {
      return this.paso('eq', args)
    }

    lt(...args: unknown[]): this {
      return this.paso('lt', args)
    }

    gte(...args: unknown[]): this {
      return this.paso('gte', args)
    }

    in(...args: unknown[]): this {
      return this.paso('in', args)
    }

    or(...args: unknown[]): this {
      return this.paso('or', args)
    }

    order(...args: unknown[]): this {
      return this.paso('order', args)
    }

    limit(...args: unknown[]): this {
      return this.paso('limit', args)
    }

    maybeSingle(): Promise<Respuesta> {
      this.pasos.push({ metodo: 'maybeSingle', args: [] })
      registros.push({ tabla: this.tabla, pasos: this.pasos })
      return Promise.resolve(resolver(this.tabla, this.pasos))
    }

    then<T>(
      onOk?: (valor: Respuesta) => T | PromiseLike<T>,
      onFail?: (razon: unknown) => T | PromiseLike<T>,
    ): Promise<T> {
      registros.push({ tabla: this.tabla, pasos: this.pasos })
      return Promise.resolve(resolver(this.tabla, this.pasos)).then(onOk, onFail)
    }
  }

  const client = {
    from(tabla: string) {
      return new Consulta(tabla)
    },
  } as unknown as SupabaseClient

  return { client, registros, updates }
}
