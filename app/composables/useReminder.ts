import type { ReminderRequest } from '#shared/types'
import { db, saveSettings } from '~/utils/db'

let restoring: Promise<void> | undefined

/**
 * Daily reminder on this device, sent by the server as a push notification
 */
export function useReminder() {
  const { vapidPublicKey } = useRuntimeConfig().public
  const { getAccessToken, user } = useAuth()

  async function getSubscription() {
    const registration = await navigator.serviceWorker?.getRegistration()
    return (await registration?.pushManager?.getSubscription()) ?? null
  }

  async function request(method: 'POST' | 'DELETE', body: object) {
    const token = await getAccessToken()
    if (!token) throw new Error('No connection, or you need to sign in again. The reminder was not changed.')

    await $fetch('/api/reminders', {
      method,
      headers: { Authorization: `Bearer ${token}` },
      body,
    })
  }

  // Only remember what the server accepted, or the screen would promise a reminder that never comes
  async function save(subscription: PushSubscription, time: string) {
    const userId = user.value!.id
    await request('POST', {
      subscription: subscription.toJSON() as ReminderRequest['subscription'],
      time,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      replaces: (await db.settings.get(userId))?.reminderEndpoint,
    } satisfies ReminderRequest)
    await saveSettings(userId, {
      dailyReminderEnabled: true,
      dailyReminderTime: time,
      reminderEndpoint: subscription.endpoint,
    })
  }

  async function subscribe(time: string) {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration?.active) throw new Error('The app is still installing. Reopen it and try again.')

    // An old subscription may belong to other keys
    await (await getSubscription())?.unsubscribe()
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

  /** Throws with a message for the user when it does not work */
  async function turnOn(time: string) {
    // First, because browsers only ask right after a tap
    if (await Notification.requestPermission() !== 'granted') {
      throw new Error('Notifications are blocked. Allow them in the settings of this device.')
    }
    await subscribe(time)
  }

  async function changeTime(time: string) {
    const subscription = await getSubscription()
    await (subscription ? save(subscription, time) : subscribe(time))
  }

  /** Stop the reminders without changing the setting, so they come back after signing in */
  async function pause() {
    const userId = user.value!.id
    const endpoint = (await db.settings.get(userId))?.reminderEndpoint
    const subscription = await getSubscription()
    await subscription?.unsubscribe()
    if (!endpoint) return

    await request('DELETE', { endpoint }).catch((error) => {
      // After unsubscribing the push service reports this device as gone, that is enough
      if (!subscription) throw error
    })
    await saveSettings(userId, { reminderEndpoint: undefined })
  }

  async function turnOff() {
    await pause()
    await saveSettings(user.value!.id, { dailyReminderEnabled: false })
  }

  /**
   * Subscribe again when the browser lost the subscription. iPhones do that regularly,
   * sometimes while the old one still works: https://bugs.webkit.org/show_bug.cgi?id=273063
   */
  function restore() {
    // The settings page and the layout can ask for this at the same time
    return (restoring ??= (async () => {
      const settings = user.value && await db.settings.get(user.value.id)
      if (!vapidPublicKey || !settings?.dailyReminderEnabled) return
      if (!('Notification' in window) || Notification.permission !== 'granted') return

      const subscription = await getSubscription()
      if (!subscription) {
        await subscribe(settings.dailyReminderTime)
      } else if (subscription.endpoint !== settings.reminderEndpoint) {
        await save(subscription, settings.dailyReminderTime)
      }
    })().finally(() => { restoring = undefined }))
  }

  return { isConfigured: !!vapidPublicKey, turnOn, turnOff, pause, changeTime, restore }
}
