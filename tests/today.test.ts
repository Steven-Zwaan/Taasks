import assert from 'node:assert/strict'
import test from 'node:test'

test('today is the local date, also just after midnight', async (t) => {
  process.env.TZ = 'Europe/Amsterdam'
  const { today } = await import('../app/utils/db.ts')
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T00:30:00+01:00') })
  assert.equal(today(), '2026-12-30')
})
