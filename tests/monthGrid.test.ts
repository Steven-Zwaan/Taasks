import assert from 'node:assert/strict'
import test from 'node:test'
import { monthGrid } from '../app/utils/db.ts'

test('a month is shown as whole weeks from Monday to Sunday', () => {
  for (const [month, first, last, count] of [
    ['2026-12', '2026-11-30', '2027-01-03', 35],
    ['2027-02', '2027-02-01', '2027-02-28', 28],
    ['2026-08', '2026-07-27', '2026-09-06', 42],
    ['2026-03', '2026-02-23', '2026-04-05', 42],
  ] as const) {
    const days = monthGrid(month)
    assert.deepEqual([days[0], days.at(-1), days.length, new Set(days).size], [first, last, count, count])
  }
})
