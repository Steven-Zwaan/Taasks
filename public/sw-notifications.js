// Loaded by the generated service worker: tapping a notification opens the app
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(([client]) => (client ? client.focus() : self.clients.openWindow('/'))),
  )
})
