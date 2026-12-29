import { useLocalStorage } from '@vueuse/core'
import type { TodoColor } from '#shared/types'

/**
 * Color last chosen in the form, used for quickly added todos
 */
export function useLastColor() {
  return useLocalStorage<TodoColor>('lastTodoColor', 'blue', { initOnMounted: true })
}
