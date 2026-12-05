'use client'

import { useMemo, useState } from 'react'
import type { ServicioPublico } from '@/lib/types'
import ServicioCard from './ServicioCard'

/** Umbral del filtro por duración (minutos). Columna real `duracion_minutos`. */
const UMBRAL_MINUTOS = 30

type Filtro = 'todos' | 'cortas' | 'largas'

const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'todos', label: 'Todos los servicios' },
  { id: 'cortas', label: `Hasta ${UMBRAL_MINUTOS} min` },
  { id: 'largas', label: `Más de ${UMBRAL_MINUTOS} min` },
]

function filtrar(servicios: ServicioPublico[], filtro: Filtro): ServicioPublico[] {
  if (filtro === 'cortas') {
    return servicios.filter((s) => s.duracion_minutos <= UMBRAL_MINUTOS)
  }
  if (filtro === 'largas') {
    return servicios.filter((s) => s.duracion_minutos > UMBRAL_MINUTOS)
  }
  return servicios
}

/**
 * Catálogo de servicios con filtros por duración (columna real de la BD),
 * conteos reales, estado activo y animación de entrada del grid.
 */
export default function CatalogoServicios({ servicios }: { servicios: ServicioPublico[] }) {
  const [filtro, setFiltro] = useState<Filtro>('todos')

  const visibles = useMemo(() => filtrar(servicios, filtro), [servicios, filtro])

  const conteos = useMemo(
    () => ({
      todos: servicios.length,
      cortas: filtrar(servicios, 'cortas').length,
      largas: filtrar(servicios, 'largas').length,
    }),
    [servicios],
  )

  return (
    <>
      <div
        className="flex items-center gap-3 flex-wrap"
        role="group"
        aria-label="Filtrar servicios por duración"
      >
        {FILTROS.map((opcion) => {
          const activo = filtro === opcion.id
          return (
            <button
              key={opcion.id}
              type="button"
              aria-pressed={activo}
              onClick={() => setFiltro(opcion.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full
                          text-12 font-semibold transition-colors duration-150
                          cursor-pointer focus-visible:outline-none
                          focus-visible:ring-2 focus-visible:ring-primary ${
                            activo
                              ? 'bg-accent-green-light text-primary'
                              : 'bg-background text-text-muted border border-border hover:border-primary hover:text-primary'
                          }`}
            >
              {opcion.label}
              <span className="opacity-70">· {conteos[opcion.id]}</span>
            </button>
          )
        })}
        <span className="ml-auto text-14 text-text-muted">Precios orientativos · EUR</span>
      </div>

      <div
        key={filtro}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6
                   motion-safe:animate-fade-up"
        aria-live="polite"
      >
        {visibles.length === 0 ? (
          <p className="col-span-full text-15 text-text-muted py-8 text-center">
            No hay servicios con esa duración. Prueba con otro filtro.
          </p>
        ) : (
          visibles.map((s) => <ServicioCard key={s.id} servicio={s} />)
        )}
      </div>
    </>
  )
}
