<template>
  <CalendarMonth v-if="isWide" />
  <CalendarAgenda v-else />
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'default',
  middleware: ['auth'],
})

const isWide = useIsWide()
</script>
