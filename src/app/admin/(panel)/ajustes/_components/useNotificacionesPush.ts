import { useCallback, useEffect, useState } from 'react'
import { eliminarSuscripcionPush, guardarSuscripcionPush } from '../actions-push'
import { estadoPushDesde, type EstadoPush } from './estado-push'

export type { EstadoPush } from './estado-push'

export interface ControlPush {
  estado: EstadoPush
  mensaje: string | null
  ocupado: boolean
  esIOS: boolean
  instalado: boolean
  activar: () => Promise<void>
  desactivar: () => Promise<void>
}

function urlBase64AUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const limpia = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const binario = window.atob(limpia)
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return bytes
}

/**
 * Estado y acciones de la suscripción Push por dispositivo.
 *
 * Registra el service worker (`/sw.js`, scope `/admin`), se suscribe con las
 * claves VAPID y guarda la suscripción en Cloudflare KV vía server action.
 * Desactivar hace unsubscribe + borrado en KV. Nunca lanza: los fallos quedan
 * en `mensaje`/`estado` para que la UI los muestre.
 */
export function useNotificacionesPush(): ControlPush {
  const [estado, setEstado] = useState<EstadoPush>('cargando')
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [esIOS, setEsIOS] = useState(false)
  const [instalado, setInstalado] = useState(false)

  const leerEstado = useCallback(async () => {
    const soportado = 'Notification' in window && 'serviceWorker' in navigator
    const permiso = soportado ? Notification.permission : 'default'
    if (!soportado || permiso === 'denied') {
      setEstado(estadoPushDesde(soportado, permiso, false))
      return
    }
    try {
      const registro = await navigator.serviceWorker.getRegistration()
      const suscripcion = await registro?.pushManager.getSubscription()
      setEstado(estadoPushDesde(true, permiso, !!suscripcion))
    } catch {
      setEstado('error')
    }
  }, [])

  useEffect(() => {
    const ua = navigator.userAgent
    setEsIOS(
      /iPhone|iPad|iPod/.test(ua) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    )
    setInstalado(
      window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    )
    void leerEstado()
  }, [leerEstado])

  async function activar(): Promise<void> {
    setOcupado(true)
    setMensaje(null)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') {
        setEstado('denegado')
        return
      }
      const registro = await navigator.serviceWorker.register('/sw.js', { scope: '/admin' })
      await navigator.serviceWorker.ready
      const publica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      if (!publica) {
        setMensaje('Falta la clave pública de notificaciones en el servidor.')
        setEstado('error')
        return
      }
      const suscripcion = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64AUint8Array(publica),
      })
      const resultado = await guardarSuscripcionPush(suscripcion.toJSON())
      if (!resultado.ok) {
        await suscripcion.unsubscribe().catch(() => false)
        setMensaje(resultado.error ?? 'No se pudo guardar la suscripción.')
        setEstado('error')
        return
      }
      setEstado('activa')
    } catch {
      setMensaje('No se pudo activar las notificaciones en este dispositivo.')
      setEstado('error')
    } finally {
      setOcupado(false)
    }
  }

  async function desactivar(): Promise<void> {
    setOcupado(true)
    setMensaje(null)
    try {
      const registro = await navigator.serviceWorker.getRegistration()
      const suscripcion = await registro?.pushManager.getSubscription()
      if (suscripcion) {
        const endpoint = suscripcion.endpoint
        await suscripcion.unsubscribe().catch(() => false)
        const resultado = await eliminarSuscripcionPush({ endpoint })
        if (!resultado.ok) {
          setMensaje(resultado.error ?? 'No se pudo eliminar la suscripción del servidor.')
        }
      }
      setEstado('inactiva')
    } catch {
      setMensaje('No se pudo desactivar las notificaciones.')
      setEstado('error')
    } finally {
      setOcupado(false)
    }
  }

  return { estado, mensaje, ocupado, esIOS, instalado, activar, desactivar }
}
