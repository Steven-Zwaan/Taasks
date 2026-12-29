<template>
  <button
    @click="isSelecting ? stop() : start()"
    class="px-3 py-1 text-sm text-red-500 font-medium rounded-full hover:bg-gray-100"
  >
    {{ isSelecting ? 'Cancel' : 'Select' }}
  </button>
</template>

<script setup lang="ts">
const { isSelecting, start, stop } = useSelection()
</script>
