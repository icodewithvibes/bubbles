import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FRAME_MS, LAPSE_FPS, LAPSE_LIMIT_MS, lapseSize, nextPlaybackRate } from '../src/lib/videoTiming.ts'

test('8× capture uses three frames per second and fits a minute of output at the limit', () => {
  assert.equal(8000 / FRAME_MS, LAPSE_FPS)
  assert.equal(LAPSE_LIMIT_MS / FRAME_MS / LAPSE_FPS, 60)
})

test('time-lapse keeps portrait and landscape frames, rejects placeholders and avoids upscaling', () => {
  assert.deepEqual(lapseSize(1920, 1080), { width: 1280, height: 720 })
  assert.deepEqual(lapseSize(1080, 1920), { width: 720, height: 1280 })
  assert.deepEqual(lapseSize(640, 480), { width: 640, height: 480 })
  assert.throws(() => lapseSize(2, 2))
})

test('the same button returns to normal speed and accepts native player speed changes', () => {
  assert.deepEqual([1, 4, 8, 1.5].map(nextPlaybackRate), [4, 8, 1, 4])
})
