'use client'

import { useEffect } from 'react'
import { comprobarZonaHoraria, guardarZonaHoraria } from './actions'

/**
 * Al montar (entrada al panel; el layout sobrevive a las navegaciones
 * internas, así que esto ocurre una sola vez por carga completa):
 *
 *   1. pregunta en servidor si la fecha guardada en PostgreSQL venció;
 *   2. sólo entonces detecta la zona del dispositivo con `Intl` y la envía.
 *
 * Sin GPS, permisos, timers, polling, recursión ni localStorage.
 */
export default function VerificarZona() {
  useEffect(() => {
    let vivo = true

    void (async () => {
      const estado = await comprobarZonaHoraria()
      if (!vivo || !estado.ok || !estado.necesita) return

      const zona = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (!vivo || !zona) return

      await guardarZonaHoraria(zona)
    })()

    return () => {
      vivo = false
    }
  }, [])

  return null
}
