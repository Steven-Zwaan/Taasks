<template>
  <form
    ref="form"
    class="app-list-item"
    :class="{ 'opacity-50': isSelecting }"
    :inert="isSelecting"
    @submit.prevent="handleEnter"
    @focusout="handleLeave"
  >
    <label class="flex items-center flex-1 min-w-0">
      <div class="color-indicator h-10" :style="{ backgroundColor: TODO_COLOR_HEX[color] }" />
      <div class="todo-checkbox mr-3 border-dashed border-gray-300" />
      <input
        ref="input"
        v-model="title"
        type="text"
        placeholder="New todo"
        aria-label="New todo"
        enterkeyhint="next"
        autocomplete="off"
        class="flex-1 min-w-0 scroll-m-12 bg-transparent text-base outline-none"
        @paste="handlePaste"
      />
    </label>

    <!-- Invisible date input over a short label; the native one is too wide -->
    <div
      v-if="pickDate"
      class="relative ml-2 px-2 py-1 rounded-lg bg-gray-100 text-sm text-red-500 focus-within:ring-2 focus-within:ring-red-500"
    >
      {{ shortDate }}
      <input
        type="date"
        aria-label="Date"
        class="absolute inset-0 w-full h-full opacity-0"
        :value="dueDate"
        :min="today()"
        @click="($event.target as HTMLInputElement).showPicker?.()"
        @change="handleDate"
      />
    </div>
  </form>
</template>

<script setup lang="ts">
import type { TodoScope } from '#shared/types'
import { TODO_COLOR_HEX } from '#shared/types'
import { today } from '~/utils/db'

const props = defineProps<{
  scope: TodoScope
  dueDate?: string
  /** Show a date button; the parent moves this row when it changes */
  pickDate?: boolean
  /** Number of rows in the list, to stay in view when it changes */
  rowCount: number
}>()

const emit = defineEmits<{
  move: [date: string, draft: string]
}>()

const { createTodos } = useTodos()
const { isSelecting } = useSelection()
const color = useLastColor()

const form = ref<HTMLFormElement>()
const input = ref<HTMLInputElement>()
const title = ref('')

const shortDate = computed(() =>
  new Date(props.dueDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
)

async function save(titles: string[]) {
  await createTodos(
    titles.map(title => ({
      title,
      scope: props.scope,
      dueDate: props.dueDate,
      color: color.value,
    })),
  )
}

async function saveTitle() {
  const text = title.value.trim()
  if (!text) return
  // Clear before saving, so the next todo can be typed right away
  title.value = ''
  try {
    await save([text])
  } catch (error) {
    // Give the text back rather than losing it
    title.value ||= text
    throw error
  }
}

function handleEnter() {
  if (title.value.trim()) {
    saveTitle()
  } else {
    input.value?.blur()
  }
}

function handleLeave(event: FocusEvent) {
  // Going to the date button is not leaving: the text belongs to the date picked there
  if (form.value?.contains(event.relatedTarget as Node | null)) return
  saveTitle()
}

function handleDate(event: Event) {
  const { value, validity } = event.target as HTMLInputElement
  if (!value || !validity.valid) return
  // Hand the text over, so it is not saved on the old date when this row goes away
  const draft = title.value
  title.value = ''
  emit('move', value, draft)
}

// A pasted list becomes one todo per line
async function handlePaste(event: ClipboardEvent) {
  const pasted = event.clipboardData?.getData('text') ?? ''
  if (!/[\r\n]/.test(pasted.trim())) return

  event.preventDefault()
  const { value, selectionStart, selectionEnd } = event.target as HTMLInputElement
  const text = value.slice(0, selectionStart ?? 0) + pasted + value.slice(selectionEnd ?? 0)
  await save(text.split(/[\r\n]+/).map(line => line.trim()).filter(Boolean))
  title.value = ''
}

watch(() => props.rowCount, () => {
  if (document.activeElement === input.value) {
    input.value?.scrollIntoView({ block: 'nearest' })
  }
}, { flush: 'post' })

// Not every browser reports losing focus when the row is removed
onBeforeUnmount(saveTitle)

defineExpose({
  // Must run within the tap handler, or iOS does not open the keyboard
  focus(draft = '') {
    if (draft) title.value = draft
    input.value?.focus()
  },
})
</script>
