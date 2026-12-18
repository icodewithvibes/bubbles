import test from 'node:test'
import assert from 'node:assert/strict'
import { snowpack } from '../src/components/backgrounds/snowpack.ts'

test('drifts build, stay below the last message and survive resize', () => {
  const snow = snowpack(1366, 750)
  const start = snow.heap.slice()
  snow.land(0, 1)
  snow.land(snow.heap.length - 1, 1)
  assert.ok(snow.heap[0] > start[0] && snow.heap[1] > start[1])
  for (let i = 0; i < 1200; i++) snow.settle(1 / 60)
  assert.ok(snow.heap.every((n, i) => n > start[i]))
  snow.settle(3600)
  for (let i = 0; i < snow.heap.length; i++) snow.land(i, 200)
  assert.ok(Math.max(...snow.heap) <= 11)
  const mobile = snowpack(390, 480, snow.heap)
  assert.ok(mobile.heap.every(n => n > 4 && n <= 11))
  assert.ok(snowpack(320, 120, mobile.heap).heap.every(n => n <= 6))
})
