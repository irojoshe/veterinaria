'use client'

import { useEffect, useState } from 'react'

/** Evento no estándar de Chromium (`beforeinstallprompt`). */
interface PromptInstalacion extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Ofrece la instalación de la PWA administrativa.
 *
 * - Chromium: botón con `beforeinstallprompt` (si el navegador lo emite).
 * - iPhone/iPad: instrucciones de «Añadir a la pantalla de inicio».
 * - Instalado: lo detecta por `display-mode: standalone`.
 * Este componente sólo se renderiza con la preferencia activada.
 */
export default function InstalarPwa() {
  const [prompt, setPrompt] = useState<PromptInstalacion | null>(null)
  const [instalado, setInstalado] = useState(false)
  const [esIOS, setEsIOS] = useState(false)

  useEffect(() => {
    const ua = navigator.userAgent
    setEsIOS(
      /iPhone|iPad|iPod/.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    )
    setInstalado(
      window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    )

    const alPrompt = (evento: Event) => {
      evento.preventDefault()
      setPrompt(evento as PromptInstalacion)
    }
    const alInstalar = () => {
      setInstalado(true)
      setPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', alPrompt)
    window.addEventListener('appinstalled', alInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', alPrompt)
      window.removeEventListener('appinstalled', alInstalar)
    }
  }, [])

  async function instalar(): Promise<void> {
    if (!prompt) return
    try {
      await prompt.prompt()
      await prompt.userChoice
    } catch {
      // El navegador ya consumió el evento: queda la vía del menú.
    } finally {
      setPrompt(null)
    }
  }

  if (instalado) {
    return (
      <p role="status" className="text-14 font-semibold text-primary border-t border-border pt-4">
        HuellaVet ya está instalado en este dispositivo.
      </p>
    )
  }

  if (esIOS) {
    return (
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <p className="text-14 font-semibold text-text-main">Instalar en iPhone o iPad</p>
        <ol className="flex flex-col gap-1 text-14 text-text-muted list-decimal list-inside">
          <li>Abre esta página en Safari.</li>
          <li>Toca el botón Compartir.</li>
          <li>Elige «Añadir a la pantalla de inicio».</li>
          <li>Toca «Añadir» para confirmar.</li>
        </ol>
      </div>
    )
  }

  if (prompt) {
    return (
      <div className="flex flex-col items-start gap-2 border-t border-border pt-4">
        <p className="text-14 font-semibold text-text-main">Instalar HuellaVet en este dispositivo</p>
        <button
          type="button"
          onClick={instalar}
          className="h-10 px-4 rounded-md text-14 font-semibold bg-primary
                     text-background-surface transition-colors hover:bg-primary-dark
                     focus-visible:outline-none focus-visible:ring-2
                     focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Instalar HuellaVet
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1 border-t border-border pt-4">
      <p className="text-14 font-semibold text-text-main">Instalar HuellaVet</p>
      <p className="text-14 text-text-muted">
        Tu navegador aún no ofrece la instalación automática. Usa su menú y elige
        «Instalar aplicación» o «Instalar HuellaVet».
      </p>
    </div>
  )
}
