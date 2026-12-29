<template>
  <div class="h-[100dvh] bg-white flex flex-col overflow-hidden">
    <!-- Sync Status Banner -->
    <SyncStatusBanner />

    <!-- Main Content -->
    <main class="flex-1 overflow-hidden">
      <slot />
    </main>

    <!-- Bottom Navigation, replaced by the bulk actions in select mode -->
    <BulkBar v-if="isSelecting" />
    <BottomNav v-else />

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
const { isSelecting } = useSelection()

onMounted(async () => {
  if (isAuthenticated.value) {
    // Sync first, or todos finished on another device would roll over
    await initialize()
    if (await doRollover()) syncImmediate()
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
