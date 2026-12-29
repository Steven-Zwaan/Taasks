<template>
  <!-- Tab bar on phones, sidebar on desktop -->
  <nav class="bottom-nav desktop:order-first desktop:w-56 desktop:flex-col desktop:items-stretch desktop:justify-start desktop:gap-1 desktop:border-t-0 desktop:border-r desktop:bg-gray-50 desktop:p-3">
    <p class="hidden desktop:flex items-center gap-2 px-3 pt-2 pb-4 text-lg font-bold">
      <img src="/pwa-192x192.png" alt="" class="w-7 h-7" />
      Taasks
    </p>

    <NuxtLink
      v-for="link in links"
      :key="link.to"
      :to="link.to"
      class="bottom-nav-item"
      :class="{ active: route.path === link.to, 'desktop:mt-auto': link.to === '/settings' }"
    >
      <svg class="w-6 h-6 desktop:w-5 desktop:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" :d="link.icon" />
      </svg>
      <span>{{ link.label }}</span>
      <span v-if="link.count" class="hidden desktop:block ml-auto text-xs text-gray-500">{{ link.count }}</span>
    </NuxtLink>
  </nav>
</template>

<script setup lang="ts">
import { useObservable } from '@vueuse/rxjs'
import type { Todo } from '#shared/types'
import { today } from '~/utils/db'

const route = useRoute()
const { createTodosQuery, createGlobalTodosQuery } = useTodos()

const todayTodos = useObservable(createTodosQuery(today()), { initialValue: [] })
const inboxTodos = useObservable(createGlobalTodosQuery(), { initialValue: [] })
const countOpen = (todos: Todo[]) => todos.filter(todo => !todo.completed).length

const links = computed(() => [
  {
    to: '/',
    label: 'Today',
    count: countOpen(todayTodos.value),
    icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  },
  {
    to: '/calendar',
    label: 'Calendars',
    icon: 'M4 6h16M4 10h16M4 14h16M4 18h16',
  },
  {
    to: '/global',
    label: 'Inbox',
    count: countOpen(inboxTodos.value),
    icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
  },
])
</script>
