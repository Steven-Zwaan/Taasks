const isSelecting = ref(false)
const selectedIds = ref(new Set<string>())

/**
 * Select mode for bulk edits, shared by the lists and the action bar
 */
export function useSelection() {
  function start(ids: string[] = []) {
    selectedIds.value = new Set(ids)
    isSelecting.value = true
  }

  function stop() {
    isSelecting.value = false
    selectedIds.value.clear()
  }

  /** Select all given todos, or deselect them if they all were selected */
  function toggle(ids: string[]) {
    const selected = selectedIds.value
    const allSelected = ids.every(id => selected.has(id))
    for (const id of ids) {
      if (allSelected) selected.delete(id)
      else selected.add(id)
    }
  }

  return { isSelecting, selectedIds, start, stop, toggle }
}
