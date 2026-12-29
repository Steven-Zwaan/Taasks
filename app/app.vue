<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <PwaUpdatePrompt />
</template>

<script setup lang="ts">
// Global app setup
useHead({
  htmlAttrs: {
    lang: 'en',
  },
})
</script>

