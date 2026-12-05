'use client'

import { usePathname } from 'next/navigation'

/**
 * Transición visual de entrada al cambiar de página (vista pública).
 *
 * El `key` fuerza el remount en cada cambio de ruta, lo que reejecuta la
 * animación CSS `fade-up` sobre el contenido nuevo. Es solo CSS: no añade
 * peticiones de red ni toca la caché de RSC ni el prefetch de Next.
 *
 * Sin soporte de `prefers-reduced-motion` no anima (`motion-safe:`).
 * Nota: React 19.3+ habilitaría la API nativa de View Transitions
 * (`<ViewTransition>`); con React 18 esta es la vía ligera equivalente.
 */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div
      key={pathname}
      className="flex-1 flex flex-col motion-safe:animate-fade-up"
    >
      {children}
    </div>
  )
}
