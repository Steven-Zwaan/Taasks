import assert from 'node:assert/strict'
import test from 'node:test'
import { nextReminder } from '../server/utils/nextReminder.ts'

test('a reminder comes at the next time the local clock shows it', () => {
  for (const [time, timezone, after, expected] of [
    // Later today, already past, and precisely now
    ['09:00', 'Europe/Amsterdam', '2026-12-29T07:00:00Z', '2026-12-29T08:00:00.000Z'],
    ['09:00', 'Europe/Amsterdam', '2026-12-29T08:30:00Z', '2026-12-30T08:00:00.000Z'],
    ['09:00', 'Europe/Amsterdam', '2026-12-29T08:00:00Z', '2026-12-30T08:00:00.000Z'],
    // The local date differs from the UTC date
    ['00:15', 'Europe/Amsterdam', '2026-12-29T23:05:00Z', '2026-12-29T23:15:00.000Z'],
    ['23:58', 'Europe/Amsterdam', '2026-12-29T23:05:00Z', '2026-12-30T22:58:00.000Z'],
    ['08:00', 'America/New_York', '2026-12-30T02:00:00Z', '2026-12-30T13:00:00.000Z'],
    ['07:30', 'Pacific/Auckland', '2026-12-29T12:00:00Z', '2026-12-29T18:30:00.000Z'],
    // Clocks forward on 28 March 2027 and back on 31 October 2027
    ['09:00', 'Europe/Amsterdam', '2027-03-27T09:00:00Z', '2027-03-28T07:00:00.000Z'],
    ['09:00', 'Europe/Amsterdam', '2027-10-30T08:00:00Z', '2027-10-31T08:00:00.000Z'],
    ['01:30', 'Europe/Amsterdam', '2027-03-27T09:00:00Z', '2027-03-28T00:30:00.000Z'],
  ] as const) {
    assert.equal(nextReminder(time, timezone, new Date(after)), expected, `${time} ${timezone} after ${after}`)
  }
})

test('a time that is skipped when the clocks change still comes that day', () => {
  const next = nextReminder('02:30', 'Europe/Amsterdam', new Date('2027-03-27T09:00:00Z'))
  assert.equal(next.slice(0, 10), '2027-03-28')
})
