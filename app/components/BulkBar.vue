<template>
  <div class="page-column flex-shrink-0 border-t border-gray-200">
    <!-- Options for the chosen action -->
    <div v-if="panel && count" class="px-4 py-3 border-b border-gray-200">
      <div v-if="panel === 'date'" class="flex items-center gap-2">
        <button class="option" @click="moveTo(today())">Today</button>
        <button class="option" @click="moveTo(addDays(today(), 1))">Tomorrow</button>
        <button class="option" @click="apply({ scope: 'global', dueDate: undefined })">Inbox</button>
        <input
          type="date"
          aria-label="Other date"
          class="flex-1 min-w-0 px-3 py-2 bg-gray-100 rounded-lg text-base outline-none focus:ring-2 focus:ring-red-500"
          :min="today()"
          @change="handleDate"
        />
      </div>

      <div v-else-if="panel === 'color'" class="flex justify-between">
        <button
          v-for="(hex, name) in TODO_COLOR_HEX"
          :key="name"
          :aria-label="name"
          class="w-8 h-8 rounded-full transition-transform active:scale-90"
          :style="{ backgroundColor: hex }"
          @click="apply({ color: name })"
        />
      </div>

      <button
        v-else
        class="w-full py-3 bg-red-500 text-white font-medium rounded-xl active:bg-red-600"
        @click="removeSelected"
      >
        Delete {{ count }} {{ count === 1 ? 'todo' : 'todos' }}
      </button>
    </div>

    <p class="pt-2 text-center text-xs text-gray-500" aria-live="polite">{{ count }} selected</p>

    <div class="bottom-nav border-t-0">
      <button
        v-for="name in (['date', 'color', 'delete'] as const)"
        :key="name"
        class="action"
        :class="{ 'order-last': name === 'delete', underline: panel === name }"
        :disabled="!count"
        :aria-expanded="panel === name"
        @click="panel = panel === name ? null : name"
      >
        {{ name }}
      </button>
      <button class="action" :disabled="!count" @click="apply({ completed: true })">Done</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { UpdateTodoInput } from '#shared/types'
import { TODO_COLOR_HEX } from '#shared/types'
import { addDays, today } from '~/utils/db'

const { selectedIds, stop } = useSelection()
const { updateTodos, deleteTodos } = useTodos()
const route = useRoute()

const panel = ref<'date' | 'color' | 'delete' | null>(null)
const count = computed(() => selectedIds.value.size)

async function apply(changes: Omit<UpdateTodoInput, 'id'>) {
  await updateTodos([...selectedIds.value], changes)
  stop()
}

function moveTo(dueDate: string) {
  return apply({ scope: 'day', dueDate })
}

function handleDate(event: Event) {
  const { value, validity } = event.target as HTMLInputElement
  if (value && validity.valid) moveTo(value)
}

async function removeSelected() {
  await deleteTodos([...selectedIds.value])
  stop()
}

// The selection belongs to the page it was made on
watch(() => route.path, stop)
</script>

<style scoped>
.action {
  @apply px-4 py-2 text-red-500 font-medium capitalize disabled:opacity-40;
}

.option {
  @apply px-3 py-2 bg-gray-100 rounded-lg text-sm font-medium text-gray-700 active:bg-gray-200;
}
</style>
