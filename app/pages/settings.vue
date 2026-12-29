<template>
  <div class="h-full flex flex-col">
    <!-- Header -->
    <header class="page-column sticky top-0 bg-surface/95 backdrop-blur-sm border-b border-gray-200 z-20 pt-safe">
      <div class="flex items-center justify-between px-4 py-3">
        <h1 class="text-2xl font-bold">Settings</h1>
      </div>
    </header>

    <!-- Content -->
    <div class="page-column flex-1 overflow-y-auto scroll-smooth-ios overscroll-none">
      <!-- Account Section -->
      <div class="mt-6 px-4">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Account</h2>
        <div class="bg-surface rounded-xl overflow-hidden border border-gray-200">
          <div class="flex items-center gap-4 p-4">
            <img
              v-if="user?.picture"
              :src="user.picture"
              :alt="user.name"
              class="w-12 h-12 rounded-full"
            />
            <div v-else class="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
              <svg class="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="font-medium truncate">{{ user?.name ?? 'User' }}</p>
              <p class="text-sm text-gray-500 truncate">{{ user?.email }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Appearance Section -->
      <div class="mt-6 px-4">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Appearance</h2>
        <div class="flex gap-1 p-1 bg-gray-100 rounded-xl">
          <button
            v-for="(label, value) in { auto: 'System', light: 'Light', dark: 'Dark' }"
            :key="value"
            :aria-pressed="theme === value"
            class="flex-1 py-2 rounded-lg text-sm font-medium"
            :class="theme === value ? 'bg-surface shadow text-gray-900' : 'text-gray-500'"
            @click="theme = value"
          >
            {{ label }}
          </button>
        </div>
      </div>

      <!-- Admin Section (admin only) -->
      <div v-if="isAdmin" class="mt-6 px-4">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Administration</h2>
        <div class="bg-surface rounded-xl overflow-hidden border border-gray-200">
          <NuxtLink to="/admin" class="w-full flex items-center justify-between p-4">
            <div>
              <p class="text-red-500 font-medium">Admin Panel</p>
              <p class="text-sm text-gray-500">Notifications, diagnostics & tools</p>
            </div>
            <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </NuxtLink>
        </div>
      </div>

      <!-- Notifications Section -->
      <div v-if="reminder.isConfigured" class="mt-6 px-4">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Notifications</h2>
        <div class="bg-surface rounded-xl overflow-hidden border border-gray-200 divide-y divide-gray-200">
          <!-- Enable notifications -->
          <div class="flex items-center justify-between p-4">
            <div>
              <p class="font-medium">Daily Reminder</p>
              <p class="text-sm text-gray-500">A notification when there are open todos for today</p>
            </div>
            <button
              role="switch"
              aria-label="Daily Reminder"
              :aria-checked="notificationsEnabled"
              :disabled="!isPushSupported || savingReminder"
              @click="toggleNotifications"
              class="relative flex-shrink-0 w-12 h-7 rounded-full transition-colors disabled:opacity-50"
              :class="notificationsEnabled ? 'bg-green-500' : 'bg-gray-300'"
            >
              <span
                class="absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform"
                :class="notificationsEnabled ? 'left-5' : 'left-0.5'"
              />
            </button>
          </div>

          <!-- Reminder time -->
          <div v-if="notificationsEnabled" class="flex items-center justify-between p-4">
            <div>
              <p class="font-medium">Reminder Time</p>
              <p class="text-sm text-gray-500">It can arrive a little later</p>
            </div>
            <!-- Whole hours, because the server checks once per hour -->
            <select
              :value="reminderTime"
              aria-label="Reminder Time"
              :disabled="savingReminder"
              class="text-red-500 font-medium bg-surface"
              @change="saveReminderTime"
            >
              <option v-for="hour in 24" :key="hour">{{ String(hour - 1).padStart(2, '0') }}:00</option>
            </select>
          </div>

          <p v-if="reminderError" class="p-4 bg-red-50 text-sm text-red-800" role="alert">{{ reminderError }}</p>

          <!-- Push permission status -->
          <div v-if="!isPushSupported" class="p-4 bg-yellow-50">
            <p class="text-sm text-yellow-800">
              <strong>Note:</strong> Push notifications require the app to be installed on your home screen.
            </p>
          </div>
        </div>
      </div>

      <!-- Sync Section -->
      <div class="mt-6 px-4">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Sync</h2>
        <div class="bg-surface rounded-xl overflow-hidden border border-gray-200 divide-y divide-gray-200">
          <!-- Sync status -->
          <div class="flex items-center justify-between p-4">
            <div>
              <p class="font-medium">Sync Status</p>
              <p class="text-sm text-gray-500">
                <template v-if="syncState === 'idle'">Everything is synced</template>
                <template v-else-if="syncState === 'syncing'">Syncing...</template>
                <template v-else-if="syncState === 'offline'">Offline - changes saved locally</template>
                <template v-else-if="syncState === 'error'">Sync error - retrying automatically</template>
                <template v-else-if="syncState === 'pending'">Changes pending sync</template>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <span
                class="w-3 h-3 rounded-full"
                :class="{
                  'bg-green-500': syncState === 'idle',
                  'bg-blue-500 animate-pulse': syncState === 'syncing' || syncState === 'pending',
                  'bg-gray-400': syncState === 'offline',
                  'bg-red-500': syncState === 'error',
                }"
              />
            </div>
          </div>

          <!-- Pending changes -->
          <div v-if="pendingCount > 0" class="flex items-center justify-between p-4">
            <div>
              <p class="font-medium">Pending Changes</p>
              <p class="text-sm text-gray-500">{{ pendingCount }} changes waiting to sync</p>
            </div>
          </div>

          <!-- Last synced -->
          <div v-if="lastSyncAt" class="flex items-center justify-between p-4">
            <div>
              <p class="font-medium">Last Synced</p>
              <p class="text-sm text-gray-500">{{ formatLastSync(lastSyncAt) }}</p>
            </div>
          </div>

          <!-- Force sync -->
          <button
            @click="handleFullSync"
            :disabled="syncState === 'syncing' || !isOnline"
            class="w-full flex items-center justify-between p-4 text-left disabled:opacity-50"
          >
            <span class="text-red-500 font-medium">Force Full Sync</span>
            <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Danger Zone -->
      <div class="mt-6 px-4 mb-8">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Account</h2>
        <div class="bg-surface rounded-xl overflow-hidden border border-gray-200">
          <button
            @click="handleLogout"
            class="w-full flex items-center justify-between p-4 text-left"
          >
            <span class="text-red-500 font-medium">Sign Out</span>
            <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { db } from '~/utils/db'

const ADMIN_USER_ID = 'google-oauth2|108099838475512595328'

definePageMeta({
  layout: 'default',
  middleware: ['auth'],
})

const { user, logout } = useAuth()
const { clearLocalTodos } = useTodos()
const theme = useTheme()
const { syncState, pendingCount, lastSyncAt, isOnline, syncImmediate, updatePendingCount } = useOfflineSync()

const isAdmin = computed(() => user.value?.id === ADMIN_USER_ID)

const notificationsEnabled = ref(false)
const reminderTime = ref('09:00')
const reminder = useReminder()
const savingReminder = ref(false)
const reminderError = ref('')

const isPushSupported = computed(() => {
  if (typeof window === 'undefined') return false
  return 'Notification' in window && 'PushManager' in window
})

const isStandalone = computed(() => {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
})

// Load settings on mount
onMounted(async () => {
  if (user.value?.id) {
    const settings = await db.settings.get(user.value.id)
    if (settings) {
      // Earlier versions allowed any minute
      const time = `${settings.dailyReminderTime.slice(0, 2)}:00`
      reminderTime.value = time
      // The browser can end a subscription, and older versions only saved the setting
      notificationsEnabled.value = settings.dailyReminderEnabled && !!(await reminder.getSubscription())
      if (notificationsEnabled.value && time !== settings.dailyReminderTime) {
        await saveReminder(() => reminder.changeTime(time), true, time)
      }
    }
  }
})

// Only remember what the server accepted, or the screen would promise a reminder that never comes
async function saveReminder(change: () => Promise<void>, enabled: boolean, time: string) {
  savingReminder.value = true
  reminderError.value = ''
  try {
    await change()
    notificationsEnabled.value = enabled
    reminderTime.value = time
    await saveSettings()
  } catch (error) {
    console.error('Reminder not saved:', error)
    // Request errors are too technical to show
    reminderError.value = error instanceof Error && error.name === 'Error'
      ? error.message
      : 'The reminder could not be saved. Check your connection and try again.'
  } finally {
    savingReminder.value = false
  }
}

function toggleNotifications() {
  const time = reminderTime.value
  return notificationsEnabled.value
    ? saveReminder(reminder.turnOff, false, time)
    : saveReminder(() => reminder.turnOn(time), true, time)
}

async function saveReminderTime(event: Event) {
  const select = event.target as HTMLSelectElement
  const time = select.value
  await saveReminder(() => reminder.changeTime(time), true, time)
  // Back to the saved time if it was refused
  select.value = reminderTime.value
}

async function saveSettings() {
  if (!user.value?.id) return

  const existing = await db.settings.get(user.value.id)
  const settings = {
    userId: user.value.id,
    dailyReminderEnabled: notificationsEnabled.value,
    dailyReminderTime: reminderTime.value,
    lastSyncAt: existing?.lastSyncAt,
  }

  if (existing) {
    await db.settings.update(user.value.id, settings)
  } else {
    await db.settings.add(settings)
  }
}

function formatLastSync(timestamp: string): string {
  const date = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} minutes ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} hours ago`
  return date.toLocaleDateString()
}

async function handleFullSync() {
  await syncImmediate(true)
}

async function handleLogout() {
  // Signing out clears this device, so send what is left first
  await syncImmediate()
  await updatePendingCount()
  if (pendingCount.value > 0 && !confirm(`${pendingCount.value} changes are not synced yet and will be lost. Sign out anyway?`)) return

  // The next user of this device must not get these reminders
  await reminder.turnOff()
  await clearLocalTodos()
  await logout()
}
</script>
