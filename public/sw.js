/* Service worker del panel HuellaVet (registrado con scope /admin).
   Sólo notificaciones Push: NO tiene handler de fetch, así que no
   intercepta ni cachea nada de la app. */

self.addEventListener('push', (event) => {
  // Payload genérico del servidor: título, cuerpo e ida a /admin/citas.
  // Cualquier cosa ilegible cae en el mensaje por defecto.
  let datos = {
    titulo: 'HuellaVet',
    cuerpo: 'Nueva actividad en el panel.',
    url: '/admin/citas',
  }
  try {
    if (event.data) {
      const entrado = event.data.json()
      if (entrado && typeof entrado === 'object') datos = { ...datos, ...entrado }
    }
  } catch {
    // Payload ilegible: se conserva el mensaje genérico.
  }
  event.waitUntil(
    self.registration.showNotification(datos.titulo, {
      body: datos.cuerpo,
      tag: 'huellavet-aviso',
      data: { url: datos.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/admin/citas'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
      for (const cliente of lista) {
        if ('focus' in cliente) return cliente.focus()
      }
      return self.clients.openWindow(url)
    }),
  )
})
