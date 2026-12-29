// Loaded by the generated service worker

// The daily reminder, see server/utils/reminders.ts
self.addEventListener('push', (event) => {
  const { title, body } = event.data.json()
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/badge-96x96.png',
      tag: 'daily-reminder',
    }),
  )
})

// Tapping a notification opens the app
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(([client]) => (client ? client.focus() : self.clients.openWindow('/'))),
  )
})
