import { useEventListener } from '@vueuse/core'

/**
 * Single key shortcuts, off while typing or with a dialog open
 */
export function useShortcuts(shortcuts: Record<string, () => void>) {
  useEventListener('keydown', (event) => {
    const action = shortcuts[event.key]
    if (!action || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
    if ((event.target as HTMLElement).closest('input, textarea') || document.querySelector('.modal-sheet')) return

    // Or the key itself would end up in the field that gets focus
    event.preventDefault()
    action()
  })
}
