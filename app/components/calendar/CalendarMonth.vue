<template>
  <div class="h-full flex">
    <!-- Month -->
    <section class="flex-1 min-w-0 flex flex-col">
      <header class="flex items-center gap-1 px-4 py-3">
        <h1 class="text-2xl font-bold mr-auto">{{ monthLabel }}</h1>
        <input
          ref="searchInput"
          v-model="searchQuery"
          type="search"
          placeholder="Search this month"
          title="Search (/)"
          class="input-ios !w-48 !py-1.5 !text-sm mr-2"
          @keydown.esc="searchQuery = ''; searchInput?.blur()"
        />
        <button class="nav-button" aria-label="Previous month" @click="showMonth(-1)">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <button class="nav-button" @click="select(todayStr)">Today</button>
        <button class="nav-button" aria-label="Next month" @click="showMonth(1)">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </header>

      <div class="grid grid-cols-7 border-b border-gray-200 text-xs font-semibold text-gray-500">
        <span v-for="date in days.slice(0, 7)" :key="date" class="px-2 py-1">{{ format(date, { weekday: 'short' }) }}</span>
      </div>

      <div class="flex-1 min-h-0 grid grid-cols-7 auto-rows-fr">
        <div
          v-for="date in days"
          :key="date"
          class="min-w-0 overflow-hidden border-b border-r border-gray-200 p-1 cursor-pointer"
          :class="{
            'bg-red-50': date === selected,
            'ring-2 ring-inset ring-red-500': date === dropDate,
          }"
          :data-date="date"
          @click="select(date)"
          @dragover="handleDragOver($event, date)"
          @dragleave="dropDate = null"
          @drop.prevent="handleDrop(date)"
        >
          <button
            class="w-6 h-6 mb-0.5 rounded-full text-xs font-medium"
            :class="date === todayStr ? 'bg-red-500 text-white' : date.startsWith(month) ? 'text-gray-900' : 'text-gray-500'"
            :aria-label="format(date, { weekday: 'long', month: 'long', day: 'numeric' })"
            :aria-pressed="date === selected"
          >
            {{ Number(date.slice(8)) }}
          </button>

          <!-- Not a button element: Firefox can not drag those -->
          <div
            v-for="todo in visibleTodos(date)"
            :key="todo.id"
            role="button"
            tabindex="0"
            draggable="true"
            class="flex items-center gap-1.5 px-1 rounded text-xs leading-5 hover:bg-gray-200"
            :class="{
              'opacity-50 line-through': todo.completed,
              '!bg-blue-50': isSelecting && selectedIds.has(todo.id),
            }"
            @click.stop="handleChip(todo)"
            @keydown.enter.stop="handleChip(todo)"
            @dragstart="handleDragStart($event, todo)"
            @dragend="dragged = null; dropDate = null"
          >
            <span class="w-2 h-2 rounded-full flex-shrink-0" :style="{ backgroundColor: TODO_COLOR_HEX[todo.color] }" />
            <span class="truncate">{{ todo.title }}</span>
          </div>
          <p v-if="hiddenCount(date)" class="px-1 text-xs leading-5 text-gray-500">+{{ hiddenCount(date) }} more</p>
        </div>
      </div>
    </section>

    <!-- Selected day -->
    <aside class="w-80 flex-shrink-0 flex flex-col border-l border-gray-200">
      <header class="flex items-center justify-between px-4 py-3 border-b border-gray-200">
        <div>
          <h2 class="text-lg font-bold" :class="{ 'text-red-500': selected === todayStr }">
            {{ selected === todayStr ? 'Today' : format(selected, { weekday: 'long' }) }}
          </h2>
          <p class="text-sm text-gray-500">{{ format(selected, { month: 'long', day: 'numeric' }) }}</p>
        </div>
        <div class="flex items-center">
          <SelectButton />
          <button v-if="!isSelecting" class="nav-button" title="New todo (N)" aria-label="New todo" @click="add">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
      </header>

      <div class="flex-1 overflow-y-auto overscroll-none">
        <TodoItem
          v-for="todo in selectedTodos.filter(todo => !todo.completed)"
          :key="todo.id"
          :todo="todo"
          @edit="editingTodo = $event"
        />
        <!-- A new todo in the past would roll over right away. Keyed, so typed text stays on its own day -->
        <TodoQuickAdd
          v-if="selected >= todayStr"
          ref="quickAdd"
          :key="selected"
          scope="day"
          :due-date="selected"
          :row-count="selectedTodos.length"
          @focusin="searchQuery = ''"
        />
        <TodoItem
          v-for="todo in selectedTodos.filter(todo => todo.completed)"
          :key="todo.id"
          :todo="todo"
          @edit="editingTodo = $event"
        />
        <p v-if="selected < todayStr && !selectedTodos.length" class="p-4 text-sm text-gray-400">No todos on this day</p>
      </div>
    </aside>

    <TodoForm :is-open="!!editingTodo" :editing-todo="editingTodo" @close="editingTodo = null" />
  </div>
</template>

<script setup lang="ts">
import { from, useObservable } from '@vueuse/rxjs'
import { switchMap } from 'rxjs'
import type { Todo } from '#shared/types'
import { TODO_COLOR_HEX } from '#shared/types'
import { addDays, monthGrid, today } from '~/utils/db'

const MAX_CHIPS = 3

const { createDateRangeTodosQuery, updateTodo } = useTodos()
const { isSelecting, selectedIds, toggle: toggleSelected } = useSelection()

const todayStr = today()
const selected = ref(todayStr)
const month = ref(todayStr.slice(0, 7))
const searchQuery = ref('')
const searchInput = ref<HTMLInputElement>()
const quickAdd = ref<{ focus: () => void }>()
const editingTodo = ref<Todo | null>(null)

const days = computed(() => monthGrid(month.value))
const monthLabel = computed(() => format(`${month.value}-01`, { month: 'long', year: 'numeric' }))

const firstDay = computed(() => days.value[0]!)
const lastDay = computed(() => days.value.at(-1)!)
const todosByDate = useObservable(
  from(firstDay, { immediate: true }).pipe(switchMap(() => createDateRangeTodosQuery(firstDay, lastDay))),
  { initialValue: new Map<string, Todo[]>() },
)

function todosOn(date: string) {
  const query = searchQuery.value.trim().toLowerCase()
  return (todosByDate.value.get(date) ?? []).filter(todo => todo.title.toLowerCase().includes(query))
}

const selectedTodos = computed(() => todosOn(selected.value))

// The "+n more" line takes the place of the last chip
function hiddenCount(date: string) {
  const count = todosOn(date).length
  return count > MAX_CHIPS ? count - MAX_CHIPS + 1 : 0
}

function visibleTodos(date: string) {
  return todosOn(date).slice(0, hiddenCount(date) ? MAX_CHIPS - 1 : MAX_CHIPS)
}

function format(date: string, options: Intl.DateTimeFormatOptions) {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', options)
}

function select(date: string) {
  selected.value = date
  month.value = date.slice(0, 7)
}

function showMonth(offset: number) {
  // The 15th plus or minus 30 days is always in the next or previous month
  const next = addDays(`${month.value}-15`, offset * 30).slice(0, 7)
  select(todayStr.startsWith(next) ? todayStr : `${next}-01`)
}

async function add() {
  if (selected.value < todayStr) select(todayStr)
  await nextTick()
  quickAdd.value?.focus()
}

function handleChip(todo: Todo) {
  if (isSelecting.value) {
    toggleSelected([todo.id])
  } else {
    select(todo.dueDate!)
    editingTodo.value = todo
  }
}

// Drag a todo to another day; not to the past, it would roll over right back
const dragged = ref<Todo | null>(null)
const dropDate = ref<string | null>(null)

function handleDragStart(event: DragEvent, todo: Todo) {
  dragged.value = todo
  // Firefox only starts a drag that carries data
  event.dataTransfer?.setData('text/plain', todo.title)
}

function handleDragOver(event: DragEvent, date: string) {
  if (!dragged.value || date < todayStr || date === dragged.value.dueDate) return
  event.preventDefault()
  dropDate.value = date
}

async function handleDrop(date: string) {
  const todo = dragged.value
  dragged.value = null
  dropDate.value = null
  if (todo) await updateTodo({ id: todo.id, dueDate: date })
}

useShortcuts({ 'n': add, '/': () => searchInput.value?.focus() })
</script>

<style scoped>
.nav-button {
  @apply px-2 py-1 text-sm text-red-500 font-medium rounded-full hover:bg-gray-100;
}
</style>
