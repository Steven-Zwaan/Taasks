<template>
  <div ref="row" class="relative overflow-hidden touch-pan-y" :class="{ 'pointer-events-none': removing }">
    <!-- Delete action, uncovered by swiping left -->
    <button
      ref="deleteButton"
      type="button"
      class="absolute inset-y-0 right-0 flex items-center overflow-hidden bg-todo-red text-white"
      :class="[
        isFullSwipe ? 'justify-start' : 'justify-center',
        { 'transition-[width] duration-200': dragOffset === null },
      ]"
      :style="{ width: `${-offset}px` }"
      :inert="!isOpen"
      @click="remove"
    >
      <span class="px-4">Delete</span>
    </button>

    <div
      class="app-list-item group"
      :class="{
        'opacity-50': todo.completed,
        'transition-transform duration-200': dragOffset === null,
        '!bg-blue-50': isSelected,
      }"
      :style="{ transform: `translateX(${offset}px)` }"
      :role="isSelecting ? 'checkbox' : undefined"
      :aria-checked="isSelecting ? isSelected : undefined"
      @pointerdown="longPressed = false"
      @click="handleTap"
    >
      <!-- Color indicator -->
      <div
        class="color-indicator h-10"
        :style="{ backgroundColor: colorHex }"
      />

      <!-- Selection circle, in place of the checkbox -->
      <div
        v-if="isSelecting"
        class="todo-checkbox mr-3"
        :class="isSelected ? 'bg-todo-blue border-todo-blue' : 'border-gray-300'"
      >
        <svg v-if="isSelected" class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <button
        v-else
        type="button"
        :aria-label="todo.completed ? 'Mark as not done' : 'Mark as done'"
        class="todo-checkbox mr-3"
        :class="{ completed: todo.completed }"
        :style="!todo.completed ? { borderColor: colorHex } : {}"
        @click.stop="handleCheck"
      >
        <svg
          v-if="todo.completed"
          class="w-4 h-4 text-white"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="3"
            d="M5 13l4 4L19 7"
          />
        </svg>
      </button>

      <!-- Content -->
      <div class="flex-1 min-w-0">
        <p
          class="text-base truncate"
          :class="{ 'line-through text-gray-400': todo.completed }"
        >
          {{ todo.title }}
        </p>
        <p v-if="showDate && todo.dueDate" class="text-xs text-gray-400 mt-0.5">
          {{ formatDate(todo.dueDate) }}
        </p>
      </div>

      <!-- Edit trigger (three-dot menu opens edit form) -->
      <button
        v-if="!isSelecting"
        @click.stop="handleEdit"
        aria-label="Edit"
        class="ml-2 p-1 group-hover:opacity-100 transition-opacity"
      >
        <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
        </svg>
      </button>
    </div>
  </div>
</template>

<script lang="ts">
// Shared by all rows: like iOS, only one row can be swiped open at a time
const openTodoId = ref<string | null>(null)
</script>

<script setup lang="ts">
import { onLongPress, useEventListener, useSwipe } from '@vueuse/core'
import type { Todo } from '#shared/types'
import { TODO_COLOR_HEX } from '#shared/types'
import { formatDate } from '~/utils/db'

const props = defineProps<{
  todo: Todo
  showDate?: boolean
}>()

const emit = defineEmits<{
  edit: [todo: Todo]
}>()

const { toggleTodo, deleteTodo } = useTodos()

const colorHex = computed(() => TODO_COLOR_HEX[props.todo.color])

const { isSelecting, selectedIds, start: startSelecting, toggle: toggleSelected } = useSelection()
const isSelected = computed(() => isSelecting.value && selectedIds.value.has(props.todo.id))
const longPressed = ref(false)
const isDesktop = useIsDesktop()

async function handleTap() {
  // The release after a long press can also count as a tap
  if (longPressed.value) return
  if (isSelecting.value) {
    toggleSelected([props.todo.id])
  } else if (isDesktop.value) {
    handleEdit()
  } else {
    await toggleTodo(props.todo.id)
  }
}

async function handleCheck() {
  if (!longPressed.value) await toggleTodo(props.todo.id)
}

function handleEdit() {
  emit('edit', props.todo)
}

const DELETE_WIDTH = 80

const row = ref<HTMLElement>()
const deleteButton = ref<HTMLElement>()
const dragOffset = ref<number | null>(null)
const removing = ref(false)
const isOpen = computed(() => openTodoId.value === props.todo.id)

const rowWidth = () => row.value?.offsetWidth ?? 0
const offset = computed(() => {
  if (removing.value) return -rowWidth()
  return dragOffset.value ?? (isOpen.value ? -DELETE_WIDTH : 0)
})
// Past the halfway point, releasing deletes without a tap on the button
const isFullSwipe = computed(() => offset.value < 0 && -offset.value > rowWidth() / 2)

let startOffset = 0
let isHorizontal: boolean | null = null

const { lengthX, direction } = useSwipe(row, {
  threshold: 10,
  onSwipeStart() {
    startOffset = offset.value
    isHorizontal = null
  },
  onSwipe() {
    // The first direction decides, so scrolling the list never drags a row along
    isHorizontal ??= direction.value === 'left' || direction.value === 'right'
    if (!isHorizontal || isSelecting.value) return
    if (!isOpen.value) openTodoId.value = null
    dragOffset.value = Math.min(0, startOffset - lengthX.value)
  },
  onSwipeEnd(event) {
    if (dragOffset.value === null) return
    // A gesture interrupted by the system must never delete
    if (isFullSwipe.value && event.type === 'touchend') {
      remove()
    } else {
      openTodoId.value = -dragOffset.value > DELETE_WIDTH / 2 ? props.todo.id : null
    }
    dragOffset.value = null
  },
})

// Long press starts select mode with this todo
onLongPress(row, () => {
  if (isSelecting.value || openTodoId.value) return
  longPressed.value = true
  startSelecting([props.todo.id])
})

// While open, a tap anywhere but Delete only closes the row, and so does scrolling
const openTarget = () => (isOpen.value ? document : null)
useEventListener(openTarget, 'scroll', () => { openTodoId.value = null }, { capture: true })
useEventListener(openTarget, 'click', (event) => {
  if (deleteButton.value?.contains(event.target as Node)) return
  event.stopPropagation()
  event.preventDefault()
  openTodoId.value = null
}, { capture: true })

async function remove() {
  const height = row.value!.offsetHeight
  removing.value = true
  openTodoId.value = null
  // Slide out first, then close the gap
  await row.value!.animate(
    [{ height: `${height}px` }, { height: '0px' }],
    { delay: 200, duration: 200, easing: 'ease', fill: 'both' },
  ).finished
  await deleteTodo(props.todo.id)
}
</script>
