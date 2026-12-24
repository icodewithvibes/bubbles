import assert from 'node:assert/strict'
import test from 'node:test'
import { detectGestures, GestureGate, type Hand, type Pt } from '../src/lib/camfx/gestures.ts'
import { HoHoHoDetector } from '../src/lib/camfx/hohoho.ts'

// An upright hand drawn in "palm units" (wrist to middle knuckle = 1), y pointing down.
type Finger = 'up' | 'curl'
const FX = { index: -0.25, middle: 0, ring: 0.2, pinky: 0.38 }
function finger(x: number, s: Finger): Pt[] {
  return s === 'up'
    ? [{ x, y: -1 }, { x, y: -1.35 }, { x, y: -1.6 }, { x, y: -1.8 }]
    : [{ x, y: -1 }, { x, y: -1.2 }, { x, y: -1.0 }, { x, y: -0.8 }]
}
function hand(f: Record<keyof typeof FX, Finger>, thumb: Pt[], at = { x: 0.5, y: 0.8 }, scale = 0.1, overrides: Record<number, Pt> = {}): Hand {
  const pts: Pt[] = [{ x: 0, y: 0 }, { x: -0.35, y: -0.25 }, ...thumb, ...finger(FX.index, f.index), ...finger(FX.middle, f.middle), ...finger(FX.ring, f.ring), ...finger(FX.pinky, f.pinky)]
  for (const [i, p] of Object.entries(overrides)) pts[Number(i)] = p
  return pts.map((p) => ({ x: at.x + p.x * scale, y: at.y + p.y * scale }))
}
const thumbSide = [{ x: -0.55, y: -0.5 }, { x: -0.7, y: -0.75 }, { x: -0.8, y: -0.95 }]
const thumbUp = [{ x: -0.45, y: -0.6 }, { x: -0.45, y: -1.1 }, { x: -0.45, y: -1.6 }]
const thumbIn = [{ x: -0.3, y: -0.5 }, { x: -0.1, y: -0.7 }, { x: 0, y: -0.85 }]
const kinds = (hs: Hand[]) => detectGestures(hs).map((g) => g.kind)

test('one-hand secret gestures', () => {
  const up = hand({ index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' }, thumbUp)
  assert.deepEqual(kinds([up]), ['thumbsUp'])
  // Thumbs down: the same fist turned upside down.
  assert.deepEqual(kinds([up.map((p) => ({ x: p.x, y: 1.6 - p.y }))]), ['thumbsDown'])
  // Sideways fist (thumbs up the way people actually do it): fingers point across, thumb up.
  const sideways = hand({ index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' }, thumbUp).map((p) => ({ x: 0.5 + (p.y - 0.8), y: 0.8 - (p.x - 0.5) }))
  assert.notDeepEqual(kinds([sideways]), ['thumbsDown'])
  const peace = hand({ index: 'up', middle: 'up', ring: 'curl', pinky: 'curl' }, thumbIn, undefined, 0.1, { 8: { x: -0.5, y: -1.8 }, 12: { x: 0.2, y: -1.8 } })
  assert.deepEqual(kinds([peace]), ['peace'])
  assert.deepEqual(kinds([hand({ index: 'up', middle: 'curl', ring: 'curl', pinky: 'up' }, thumbIn)]), ['rock'])
  // Finger heart: index bent over to touch the thumb tip, up above the knuckles.
  const fingerHeart = hand({ index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' }, [{ x: -0.45, y: -0.6 }, { x: -0.55, y: -0.9 }, { x: -0.55, y: -1.1 }], undefined, 0.1, {
    6: { x: -0.35, y: -1.25 },
    7: { x: -0.45, y: -1.25 },
    8: { x: -0.5, y: -1.15 },
  })
  assert.deepEqual(kinds([fingerHeart]), ['fingerHeart'])
})

test('ordinary hands do nothing', () => {
  assert.deepEqual(kinds([hand({ index: 'up', middle: 'up', ring: 'up', pinky: 'up' }, thumbSide)]), []) // open palm
  assert.deepEqual(kinds([hand({ index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' }, thumbIn)]), []) // fist
  assert.deepEqual(kinds([hand({ index: 'up', middle: 'curl', ring: 'curl', pinky: 'curl' }, thumbIn)]), []) // pointing
  // OK sign: thumb and index pinched but the other three up.
  const ok = hand({ index: 'curl', middle: 'up', ring: 'up', pinky: 'up' }, [{ x: -0.45, y: -0.6 }, { x: -0.55, y: -0.9 }, { x: -0.55, y: -1.1 }], undefined, 0.1, { 8: { x: -0.5, y: -1.15 } })
  assert.deepEqual(kinds([ok]), [])
})

test('two hands making a heart', () => {
  const side = (dir: 1 | -1): Hand => {
    const at = (x: number, y: number) => ({ x: 0.5 + dir * x, y })
    const pts: Pt[] = Array.from({ length: 21 }, () => at(0.15, 0.7))
    pts[9] = at(0.15, 0.6)
    pts[5] = at(0.12, 0.55)
    pts[8] = at(0.005, 0.45)
    pts[4] = at(0.005, 0.62)
    return pts
  }
  const g = detectGestures([side(-1), side(1)])
  assert.equal(g.length, 1)
  assert.equal(g[0].kind, 'heart')
  assert.ok(Math.abs(g[0].x - 0.5) < 0.01 && g[0].y > 0.45 && g[0].y < 0.62)
  // Hands apart: no heart.
  const apart = side(1).map((p) => ({ ...p, x: p.x + 0.2 }))
  assert.deepEqual(kinds([side(-1), apart]), [])
})

test('a gesture fires once after holding, and again only after letting go', () => {
  const gate = new GestureGate(3)
  const g = { kind: 'peace' as const, x: 0.5, y: 0.5, size: 0.1 }
  assert.equal(gate.update([g]).started.length, 0)
  assert.equal(gate.update([g]).started.length, 0)
  assert.equal(gate.update([g]).started.length, 1)
  assert.equal(gate.update([g]).started.length, 0)
  assert.equal(gate.update([g]).held.length, 1)
  gate.update([])
  gate.update([g])
  gate.update([g])
  assert.equal(gate.update([g]).started.length, 1)
})

// ---- ho ho ho ----
function hear(pattern: { ms: number; loud: boolean; centroid?: number }[]) {
  const det = new HoHoHoDetector()
  let t = 0
  let hits = 0
  const run = (ms: number, rms: number, centroid: number) => {
    for (const end = t + ms; t < end; t += 20) if (det.push({ t, rms: rms * (0.9 + Math.random() * 0.2), centroid })) hits++
  }
  run(1000, 0.002, 3000)
  for (const p of pattern) run(p.ms, p.loud ? 0.1 : 0.002, p.loud ? (p.centroid ?? 600) : 3000)
  run(1000, 0.002, 3000)
  return hits
}
const ho = (centroid = 600) => ({ ms: 200, loud: true, centroid })
const gap = (ms = 160) => ({ ms, loud: false })

test('hears "ho ho ho"', () => {
  assert.equal(hear([ho(), gap(), ho(), gap(), ho()]), 1)
  // "Oh, ho ho ho": an extra sound in front still counts.
  assert.equal(hear([{ ms: 150, loud: true, centroid: 900 }, gap(400), ho(), gap(), ho(), gap(), ho()]), 1)
  // Quieter laptop mic
  assert.equal(hear([{ ms: 220, loud: true, centroid: 1500 }, gap(200), { ms: 180, loud: true, centroid: 1700 }, gap(240), { ms: 260, loud: true, centroid: 1400 }]), 1)
  // Slower, deeper Santa
  assert.equal(hear([{ ms: 380, loud: true, centroid: 450 }, gap(300), { ms: 380, loud: true, centroid: 450 }, gap(300), { ms: 420, loud: true, centroid: 450 }]), 1)
})

test('ignores things that are not "ho ho ho"', () => {
  assert.equal(hear([ho(), gap(), ho()]), 0) // only two
  assert.equal(hear([ho(2400), gap(), ho(2400), gap(), ho(2400)]), 0) // "ha ha ha" / claps: too bright
  assert.equal(hear(Array.from({ length: 14 }, (_, i) => (i % 2 ? gap() : ho())).concat([ho()])), 0) // just talking
  assert.equal(hear([{ ms: 1200, loud: true }, gap(), ho(), gap(), ho()]), 0) // a long sound isn't a "ho"
  assert.equal(hear([ho(), gap(60), ho(), gap(780), ho()]), 0) // uneven rhythm
})
