import type { ReminderRequest } from '#shared/types'

/**
 * Daily reminder on this device, sent by the server as a push notification
 */
export function useReminder() {
  const { vapidPublicKey } = useRuntimeConfig().public
  const { getAccessToken } = useAuth()

  async function getSubscription() {
    const registration = await navigator.serviceWorker?.getRegistration()
    return (await registration?.pushManager?.getSubscription()) ?? null
  }

  async function save(subscription: PushSubscription, time: string) {
    const token = await getAccessToken()
    if (!token) throw new Error('Sign in again to change the reminder.')

    await $fetch('/api/reminders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: {
        subscription: subscription.toJSON() as ReminderRequest['subscription'],
        time,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      } satisfies ReminderRequest,
    })
  }

  /** Throws with a message for the user when it does not work */
  async function turnOn(time: string) {
    // First, because browsers only ask right after a tap
    if (await Notification.requestPermission() !== 'granted') {
      throw new Error('Notifications are blocked. Allow them in the settings of this device.')
    }

    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration?.active) throw new Error('The app is still installing. Reopen it and try again.')

    // An old subscription may belong to other keys
    await turnOff()
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapidPublicKey,
    })
    try {
      await save(subscription, time)
    } catch (error) {
      await subscription.unsubscribe()
      throw error
    }
  }

  async function changeTime(time: string) {
    const subscription = await getSubscription()
    if (subscription) await save(subscription, time)
  }

  /** The server forgets this device when the push service reports it as gone */
  async function turnOff() {
    await (await getSubscription())?.unsubscribe()
  }

  return { isConfigured: !!vapidPublicKey, getSubscription, turnOn, turnOff, changeTime }
}
