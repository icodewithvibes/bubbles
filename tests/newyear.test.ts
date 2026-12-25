import test from 'node:test'
import assert from 'node:assert/strict'
import { canBlowUp, countdown, newYearIsHere, newYearTagline } from '../src/lib/newyear.ts'

test('Christmas survives until midnight on the 25th, local time', () => {
  assert.equal(canBlowUp(new Date(2026, 11, 24, 23, 59, 59)), false)
  assert.equal(newYearIsHere(new Date(2026, 11, 24, 23, 59, 59)), false)
  assert.equal(canBlowUp(new Date(2026, 11, 25, 0, 0, 0)), true)
  assert.equal(canBlowUp(new Date(2027, 0, 5)), true)
  assert.equal(canBlowUp(new Date(2027, 1, 1)), false)
})

test('the sign counts days, then the clock, then celebrates', () => {
  assert.equal(countdown(new Date(2026, 11, 25, 0, 1)).label, '7 DAYS')
  assert.equal(countdown(new Date(2026, 11, 25, 23, 59)).label, '7 DAYS')
  assert.equal(countdown(new Date(2026, 11, 30, 12)).label, '2 DAYS')
  const eve = countdown(new Date(2026, 11, 31, 23, 59, 50))
  assert.deepEqual([eve.year, eve.label, eve.left, eve.party], [2027, '00:00:10', 10, true])
  assert.equal(countdown(new Date(2026, 11, 31, 0, 0, 0)).label, '24:00:00')
  const day = countdown(new Date(2027, 0, 1, 0, 0, 0))
  assert.deepEqual([day.year, day.label, day.party], [2027, 'HAPPY NEW YEAR', true])
  assert.equal(newYearTagline(new Date(2026, 11, 25)), '7 days till 2027 🎆')
})
