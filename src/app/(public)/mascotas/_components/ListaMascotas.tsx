'use client'

import { useRef, useState } from 'react'
import type { MascotaPublica } from '@/lib/types'
import PaginationControls from '@/components/ui/Pagination'
import MascotaCard from './MascotaCard'

/** Mascotas por página antes de mostrar paginación. */
const POR_PAGINA = 10

interface Props {
  mascotas: MascotaPublica[]
  whatsapp?: string | null
}

/**
 * Listado público de mascotas con paginación client-side.
 * Con 10 o menos registros no renderiza controles.
 */
export default function ListaMascotas({ mascotas, whatsapp }: Props) {
  const [pagina, setPagina] = useState(1)
  const listaRef = useRef<HTMLUListElement>(null)

  const paginas = Math.ceil(mascotas.length / POR_PAGINA)
  const inicio = (pagina - 1) * POR_PAGINA
  const visibles = mascotas.slice(inicio, inicio + POR_PAGINA)

  const cambiarPagina = (p: number) => {
    setPagina(p)
    // El header es sticky: scroll-mt deja espacio para no tapar la lista.
    listaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <ul
        ref={listaRef}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3
                   gap-6 md:gap-8 scroll-mt-32"
      >
        {visibles.map((mascota) => (
          <li key={mascota.id}>
            <MascotaCard mascota={mascota} whatsapp={whatsapp} />
          </li>
        ))}
      </ul>

      {paginas > 1 && (
        <div className="pt-2">
          <PaginationControls
            pagina={pagina}
            paginas={paginas}
            onChange={cambiarPagina}
            total={mascotas.length}
            pageSize={POR_PAGINA}
          />
        </div>
      )}
    </>
  )
}
