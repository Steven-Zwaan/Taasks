import assert from 'node:assert/strict'
import test from 'node:test'
import type { Todo } from '../shared/types/todo.ts'
import { compareTodos } from '../app/utils/db.ts'

const todo = (id: string, sortOrder: number, completedAt?: string) =>
  ({ id, sortOrder, completed: !!completedAt, completedAt }) as Todo

test('completed todos go to the bottom, most recently completed last', () => {
  const todos = [
    todo('done-late', 0, '2026-01-02T00:00:00.000Z'),
    todo('open-2', 4),
    todo('done-early', 3, '2026-01-01T00:00:00.000Z'),
    todo('open-1', 1),
  ]
  assert.deepEqual(
    todos.sort(compareTodos).map((t) => t.id),
    ['open-1', 'open-2', 'done-early', 'done-late'],
  )
})
