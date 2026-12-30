<template>
  <div ref="app" :style="visibleArea" class="h-[100dvh] bg-surface flex flex-col desktop:flex-row overflow-hidden">
    <!-- Sync Status Banner -->
    <SyncStatusBanner />

    <!-- Main Content -->
    <div class="flex-1 min-w-0 min-h-0 flex flex-col">
      <main class="flex-1 overflow-hidden">
        <slot />
      </main>
      <BulkBar v-if="isSelecting" />
    </div>

    <!-- On a phone the bulk actions take the place of the navigation -->
    <MainNav v-if="isDesktop || !isSelecting" v-show="isDesktop || !isKeyboardOpen" />

    <!-- PWA Install Prompt -->
    <PwaInstallPrompt />
  </div>
</template>

<script setup lang="ts">
import { today } from '~/utils/db'

// Process rollover on layout mount
const { doRollover } = useTodos()
const { initialize, syncImmediate } = useOfflineSync()
const { isAuthenticated } = useAuth()
const { restore } = useReminder()
const { isSelecting } = useSelection()
const isDesktop = useIsDesktop()
const app = ref<HTMLElement>()
const { isKeyboardOpen, visibleArea } = useKeyboard(app)

onMounted(async () => {
  if (isAuthenticated.value) {
    // Sync first, or todos finished on another device would roll over. A bad network can take
    // very long, then today's list is more important
    await Promise.race([initialize(), new Promise(resolve => setTimeout(resolve, 8000))])
    if (await doRollover()) syncImmediate()
    await restore().catch(error => console.error('Reminder not renewed:', error))
  }
})

// An installed app stays open for days: start over on a new day, but never while typing
const openedOn = today()
if (import.meta.client) {
  document.addEventListener('visibilitychange', () => {
    if (
      document.visibilityState === 'visible'
      && today() !== openedOn
      && document.activeElement?.tagName !== 'INPUT'
    ) {
      window.location.reload()
    }
  })
}
</script>
