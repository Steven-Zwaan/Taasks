import assert from 'node:assert/strict'
import test from 'node:test'

test('addDays counts calendar days, also east of UTC and across clock changes', async () => {
  process.env.TZ = 'Europe/Amsterdam'
  const { addDays, getNextDay } = await import('../app/utils/db.ts')
  assert.equal(addDays('2026-12-29', 1), '2026-12-30')
  assert.equal(addDays('2026-03-28', 2), '2026-03-30')
  assert.equal(addDays('2026-01-01', -1), '2025-12-31')
  assert.equal(getNextDay('2026-02-28'), '2026-03-01')
})
