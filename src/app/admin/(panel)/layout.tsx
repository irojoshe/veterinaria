import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import AdminSidebar from '@/components/layout/AdminSidebar'
import AdminTopbar from '@/components/layout/AdminTopbar'
import { getSession } from '@/lib/auth/session'
import VerificarZona from './zona-horaria/verificar-zona'

export const metadata: Metadata = {
  title: {
    template: '%s · Admin · Huella Vet',
    default: 'Administración · Huella Vet',
  },
  robots: { index: false, follow: false },
  // PWA administrativa: el manifest se enlaza SÓLO desde el panel autenticado.
  manifest: '/huellavet-admin.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Huella Vet',
    statusBarStyle: 'default',
  },
}

// El panel lee la sesión con cookies: siempre se renderiza en servidor.
export const dynamic = 'force-dynamic'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()

  if (!session) {
    redirect('/admin/login')
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Comprobación de zona horaria: monta una vez por entrada al panel. */}
      <VerificarZona />

      <AdminSidebar />

      {/* Área de trabajo */}
      <div className="flex flex-col flex-1 min-w-0 min-h-0">
        <AdminTopbar />
        <main
          id="admin-main"
          className="flex-1 min-h-0 overflow-y-auto"
          aria-label="Contenido principal de administración"
        >
          {children}
        </main>

        {/* Connection status */}
        <footer className="px-4 md:px-9 py-2 border-t border-border bg-background-surface">
          <p className="text-11 text-text-muted">
            Huella Vet · Datos obtenidos de la base real
          </p>
        </footer>
      </div>
    </div>
  )
}
