<template>
  <div class="h-full flex flex-col">
    <!-- Header -->
    <header class="page-column sticky top-0 bg-surface/95 backdrop-blur-sm border-b border-gray-200 z-20 pt-safe">
      <div class="flex items-center justify-between px-4 py-3">
        <div>
          <h1 class="text-2xl font-bold text-red-500">Today</h1>
          <p class="text-sm text-gray-500">{{ formattedDate }}</p>
        </div>
        <div class="flex items-center gap-2">
          <SelectButton />
          <button @click="showSearch = !showSearch; searchQuery = ''" title="Search (/)" aria-label="Search" class="p-2 rounded-full hover:bg-gray-100">
            <svg class="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
          <button v-if="!isSelecting" @click="quickAdd?.focus()" title="New todo (N)" aria-label="New todo" class="p-2 rounded-full hover:bg-gray-100">
            <svg class="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Search bar -->
      <div v-if="showSearch" class="px-4 pb-3">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search todos..."
          class="input-ios"
          @vue:mounted="({ el }: VNode) => el?.focus()"
          @keydown.esc="showSearch = false; searchQuery = ''"
        />
      </div>
    </header>

    <!-- Content -->
    <div class="page-column flex-1 overflow-y-auto scroll-smooth-ios overscroll-none">
      <TodoItem
        v-for="todo in openTodos"
        :key="todo.id"
        :todo="todo"
        @edit="openEditForm"
      />
      <!-- Adding ends a search, or the new todo could be filtered out -->
      <TodoQuickAdd
        ref="quickAdd"
        scope="day"
        :due-date="today"
        :row-count="openTodos.length"
        @focusin="searchQuery = ''"
      />
      <TodoItem
        v-for="todo in completedTodos"
        :key="todo.id"
        :todo="todo"
        @edit="openEditForm"
      />

      <!-- Empty state -->
      <div v-if="filteredTodos.length === 0" class="mt-40">
        <EmptyState />
      </div>
    </div>

    <!-- Edit Form -->
    <TodoForm
      :is-open="showForm"
      :editing-todo="editingTodo"
      @close="closeForm"
    />
  </div>
</template>

<script setup lang="ts">
import { useObservable } from '@vueuse/rxjs'
import type { VNode } from 'vue'
import type { Todo } from '#shared/types'
import { today as getToday } from '~/utils/db'

definePageMeta({
  layout: 'default',
  middleware: ['auth'],
})

const { createTodosQuery } = useTodos()

const today = getToday()
const { isSelecting } = useSelection()

const showSearch = ref(false)
const searchQuery = ref('')
const showForm = ref(false)
const editingTodo = ref<Todo | null>(null)
const quickAdd = ref<{ focus: () => void }>()

// Formatted date display
const formattedDate = computed(() => {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
})

// Live query for today's todos
const todosObservable = createTodosQuery(today)
const todos = useObservable(todosObservable, { initialValue: [] })

// Filtered todos based on search
const filteredTodos = computed(() => {
  if (!searchQuery.value.trim()) return todos.value
  
  const query = searchQuery.value.toLowerCase()
  return todos.value.filter(todo => 
    todo.title.toLowerCase().includes(query)
  )
})

// Quick add sits between the open and the completed todos
const openTodos = computed(() => filteredTodos.value.filter(todo => !todo.completed))
const completedTodos = computed(() => filteredTodos.value.filter(todo => todo.completed))

useShortcuts({ 'n': () => quickAdd.value?.focus(), '/': () => { showSearch.value = true } })

function openEditForm(todo: Todo) {
  editingTodo.value = todo
  showForm.value = true
}

function closeForm() {
  showForm.value = false
  editingTodo.value = null
}
</script>
