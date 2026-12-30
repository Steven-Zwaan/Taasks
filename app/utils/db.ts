import Dexie, { type EntityTable } from 'dexie'
import type { Todo, AppSettings } from '#shared/types'

/**
 * TodoDatabase - Dexie database for offline-first todo storage
 */
class TodoDatabase extends Dexie {
  todos!: EntityTable<Todo, 'id'>
  settings!: EntityTable<AppSettings, 'userId'>

  constructor() {
    super('TodoAppDatabase')

    this.version(1).stores({
      // Todos indexed by id, with secondary indexes for queries
      todos: 'id, userId, scope, dueDate, completed, syncStatus, [userId+scope], [userId+dueDate], [userId+scope+dueDate], sortOrder, updatedAt',
      // Sync queue for pending operations
      syncQueue: 'id, todoId, type, timestamp, retryCount',
      // User settings
      settings: 'userId',
    })

    // The sync status of each todo tells what still has to be sent, so the queue is gone.
    // Rolled over todos were never sent and got a random id on each device: give them the
    // shared id that rollover uses now, or they would show up twice.
    this.version(2).stores({ syncQueue: null }).upgrade(async (tx) => {
      const todos = tx.table<Todo, string>('todos')
      const byId = new Map((await todos.toArray()).map(todo => [todo.id, todo]))
      for (const todo of byId.values()) {
        // Any edit raised the version and did get sent
        if (!todo.rolloverFromId || !todo.dueDate || todo.version !== 1 || todo.syncStatus !== 'pending') continue
        let root = todo.rolloverFromId
        while (byId.get(root)?.rolloverFromId) root = byId.get(root)!.rolloverFromId!
        await todos.delete(todo.id)
        await todos.put({ ...todo, id: rolloverId(root, todo.dueDate), rolloverFromId: root })
      }
    })
  }
}

// Singleton database instance
export const db = new TodoDatabase()

/**
 * Change some settings of a user on this device, the others stay as they are
 */
export async function saveSettings(userId: string, changes: Partial<AppSettings>): Promise<void> {
  // The transaction keeps the sync and the settings page from undoing each other
  await db.transaction('rw', db.settings, async () => {
    const saved = await db.settings.get(userId)
    await db.settings.put({ dailyReminderEnabled: false, dailyReminderTime: '09:00', ...saved, ...changes, userId })
  })
}

/**
 * Generate a UUID v4
 */
export function generateId(): string {
  return crypto.randomUUID()
}

/**
 * Id of a rolled over todo, the same on every device
 */
export function rolloverId(originalId: string, dueDate: string): string {
  return `${originalId}_${dueDate}`
}

/**
 * All days of a month, filled up to whole weeks from Monday to Sunday
 */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`
  const days = [addDays(first, -((new Date(first).getUTCDay() + 6) % 7))]
  while (days.length % 7 || addDays(days.at(-1)!, 1).startsWith(month)) {
    days.push(addDays(days.at(-1)!, 1))
  }
  return days
}

/**
 * List order: open todos by sortOrder, then completed ones with the latest at the very bottom
 */
export function compareTodos(a: Todo, b: Todo): number {
  return (
    Number(a.completed) - Number(b.completed) ||
    (a.completed ? (a.completedAt ?? '').localeCompare(b.completedAt ?? '') : 0) ||
    a.sortOrder - b.sortOrder
  )
}

/**
 * Get current ISO timestamp
 */
export function now(): string {
  return new Date().toISOString()
}

/**
 * Get today's date as YYYY-MM-DD
 */
export function today(): string {
  // Local date; the Swedish notation is YYYY-MM-DD
  return new Date().toLocaleDateString('sv-SE')
}

/**
 * Format date for display
 */
export function formatDate(dateString: string): string {
  const date = new Date(dateString + 'T00:00:00')
  const todayDate = new Date()
  todayDate.setHours(0, 0, 0, 0)
  
  const diff = Math.floor((date.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24))
  
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).toUpperCase()
}

/**
 * Get the next day's date string
 */
export function getNextDay(dateString: string): string {
  return addDays(dateString, 1)
}

/**
 * Get a date offset by N days
 */
export function addDays(dateString: string, days: number): string {
  // In UTC throughout: local midnight would shift a day when converted back
  const date = new Date(dateString)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().split('T')[0]!
}

/**
 * Generate all date strings between start and end (inclusive)
 */
export function generateDateRange(start: string, end: string): string[] {
  const dates: string[] = []
  let current = start
  while (current <= end) {
    dates.push(current)
    current = getNextDay(current)
  }
  return dates
}

/**
 * Check if a date is in the past
 */
export function isPastDate(dateString: string): boolean {
  const date = new Date(dateString + 'T23:59:59')
  return date < new Date()
}

/**
 * Check if a date is today or in the future
 */
export function isTodayOrFuture(dateString: string): boolean {
  return dateString >= today()
}
