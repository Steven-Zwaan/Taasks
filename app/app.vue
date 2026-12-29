<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <PwaUpdatePrompt />
</template>

<script setup lang="ts">
const theme = useTheme()

// Global app setup
useHead({
  meta: [
    { name: 'theme-color', content: () => theme.state.value === 'dark' ? '#1c1c1e' : '#ffffff' },
  ],
  htmlAttrs: {
    lang: 'en',
  },
})
</script>

