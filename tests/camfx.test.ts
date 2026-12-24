import assert from 'node:assert/strict'
import test from 'node:test'
import { FaceMoves } from '../src/lib/camfx/faceMoves.ts'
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
const kinds = (hs: Hand[]) => detectGestures(hs.map((pts) => ({ pts }))).map((g) => g.kind)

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
  // Finger heart: index nearly straight, its tip crossed by the thumb, well above the folded three.
  const fingerHeart = hand({ index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' }, [{ x: -0.5, y: -0.7 }, { x: -0.55, y: -1.1 }, { x: -0.45, y: -1.55 }], undefined, 0.1, {
    6: { x: -0.4, y: -1.25 },
    7: { x: -0.5, y: -1.45 },
    8: { x: -0.55, y: -1.65 },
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
    pts[0] = at(0.22, 0.75)
    pts[9] = at(0.15, 0.6)
    pts[5] = at(0.12, 0.55)
    pts[8] = at(0.005, 0.45)
    pts[4] = at(0.005, 0.62)
    return pts
  }
  const g = detectGestures([{ pts: side(-1) }, { pts: side(1) }])
  assert.equal(g.length, 1)
  assert.equal(g[0].kind, 'heart')
  assert.ok(Math.abs(g[0].x - 0.5) < 0.01 && g[0].y > 0.45 && g[0].y < 0.62)
  // Hands apart: no heart.
  const apart = side(1).map((p) => ({ ...p, x: p.x + 0.3 }))
  assert.deepEqual(kinds([side(-1), apart]), [])
})

test('a gesture fires once, survives a missed frame, and fires again after letting go', () => {
  const gate = new GestureGate()
  const g = { kind: 'peace' as const, x: 0.5, y: 0.5, size: 0.1 }
  assert.equal(gate.update([g], 0).started.length, 0)
  assert.equal(gate.update([], 100).started.length, 0) // a dropped frame doesn't restart the count
  assert.equal(gate.update([g], 200).started.length, 1)
  assert.equal(gate.update([], 300).held.length, 1) // still held through a dropout
  assert.equal(gate.update([g], 400).started.length, 0)
  for (let t = 500; t < 900; t += 100) gate.update([], t)
  assert.equal(gate.update([], 900).held.length, 0) // let go
  gate.update([g], 1000)
  assert.equal(gate.update([g], 1200).started.length, 1)
})

test('a slow computer still triggers moves', () => {
  const gate = new GestureGate()
  for (let t = 0; t < 8000; t += 1000) gate.update([], t)
  assert.equal(gate.update([{ kind: 'peace', x: 0.5, y: 0.5, size: 0.1 }], 8000).started.length, 1)
})

test("trusts the trained model's label when it is sure", () => {
  const open = hand({ index: 'up', middle: 'up', ring: 'up', pinky: 'up' }, thumbSide)
  const say = (label: string, conf: number) => detectGestures([{ pts: open, label, conf }]).map((g) => g.kind)
  assert.deepEqual(say('Thumb_Down', 0.8), ['thumbsDown'])
  assert.deepEqual(say('Thumb_Down', 0.3), [])
  assert.deepEqual(say('Open_Palm', 0.9), [])
})

test('one hand seen twice is not a heart', () => {
  // From a real recording: a peace sign the tracker briefly reported twice, slightly apart.
  const peace = hand({ index: 'up', middle: 'up', ring: 'curl', pinky: 'curl' }, thumbIn, undefined, 0.1, { 8: { x: -0.5, y: -1.8 }, 12: { x: 0.2, y: -1.8 } })
  const ghost = peace.map((p) => ({ x: p.x + 0.03, y: p.y + 0.02 }))
  assert.deepEqual(kinds([peace, ghost]), ['peace'])
})

// ---- winks and kisses (a face 0.4 wide, mouth at 0.5, 0.65) ----
function face(o: { eyeA?: number; eyeB?: number; pucker?: number; jaw?: number; blinkL?: number; blinkR?: number } = {}) {
  const { eyeA = 0.36, eyeB = 0.36, pucker = 0.05, jaw = 0.02, blinkL = 0.1, blinkR = 0.1 } = o
  const pts: Pt[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }))
  const set = (i: number, x: number, y: number) => (pts[i] = { x, y })
  set(234, 0.3, 0.5), set(454, 0.7, 0.5), set(1, 0.5, 0.55), set(13, 0.5, 0.65), set(14, 0.5, 0.65)
  const half = pucker > 0.6 ? 0.055 : 0.07
  set(61, 0.5 - half, 0.65), set(291, 0.5 + half, 0.65)
  set(33, 0.35, 0.4), set(133, 0.45, 0.4), set(159, 0.4, 0.4 - eyeA * 0.05), set(145, 0.4, 0.4 + eyeA * 0.05)
  set(263, 0.65, 0.4), set(362, 0.55, 0.4), set(386, 0.6, 0.4 - eyeB * 0.05), set(374, 0.6, 0.4 + eyeB * 0.05)
  return { pts, pucker, jaw, blinkL, blinkR }
}
/** Feeds a face ten times a second and says what fired. */
function watch(m: FaceMoves, from: number, ms: number, f: ReturnType<typeof face>, hands: Hand[] = []) {
  let winks = 0
  let kiss = false
  for (let t = from; t < from + ms; t += 100) {
    const r = m.update(f, 1, hands, t)
    if (r.wink) winks++
    kiss ||= r.kissing
  }
  return { winks, kiss }
}

test('winks fire once; blinks and narrowed eyes do not', () => {
  const m = new FaceMoves()
  watch(m, 0, 3000, face())
  assert.equal(watch(m, 3000, 400, face({ eyeB: 0.05, eyeA: 0.28, blinkL: 0.75, blinkR: 0.2 })).winks, 1)
  watch(m, 3400, 2000, face())
  assert.equal(watch(m, 5400, 300, face({ eyeA: 0.04, eyeB: 0.04, blinkL: 0.9, blinkR: 0.9 })).winks, 0)
  assert.equal(watch(m, 5700, 600, face({ eyeA: 0.2, eyeB: 0.14, blinkL: 0.6, blinkR: 0.35 })).winks, 0)
})

test('a squinty wink counts, a lopsided blink does not', () => {
  // Eye openings and blink scores from a real recording.
  const m = new FaceMoves()
  watch(m, 0, 3000, face({ eyeA: 0.22, eyeB: 0.2, blinkL: 0.5, blinkR: 0.4 }))
  assert.equal(watch(m, 3000, 400, face({ eyeA: 0.23, eyeB: 0.12, blinkL: 0.68, blinkR: 0.2 })).winks, 1)
  watch(m, 3400, 2000, face({ eyeA: 0.22, eyeB: 0.2, blinkL: 0.5, blinkR: 0.4 }))
  assert.equal(watch(m, 5400, 300, face({ eyeA: 0.13, eyeB: 0.07, blinkL: 0.82, blinkR: 0.35 })).winks, 0)
})

test('kisses: a blown one and a peck count, resting lips never do', () => {
  // Someone whose relaxed lips already read as puckered.
  const resting = new FaceMoves()
  assert.equal(watch(resting, 0, 8000, face({ pucker: 0.92 })).kiss, false)
  // Flat hand over the lips, then away.
  const palm = Array.from({ length: 21 }, (_, i) => ({ x: 0.5, y: i === 0 ? 1 : i < 5 ? 0.95 : 0.88 - ((i - 5) % 4) * 0.075 }))
  assert.equal(watch(resting, 8000, 600, face({ pucker: 0.92 }), [palm]).kiss, false)
  assert.equal(watch(resting, 8600, 500, face({ pucker: 0.92 })).kiss, true)
  const peck = new FaceMoves()
  assert.equal(watch(peck, 0, 3000, face()).kiss, false)
  assert.equal(watch(peck, 3000, 600, face({ pucker: 0.96 })).kiss, true)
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

test('a fast "hohoho" that never goes quiet counts; run-together talking does not', () => {
  // [ms, loudness, tone] swells with dips between them, shaped like a real recording.
  const say = (parts: [number, number, number][]) => {
    const d = new HoHoHoDetector()
    let t = 0
    let hit = false
    const feed = (rms: number, centroid: number) => { hit = d.push({ t: (t += 20), rms, centroid }) || hit }
    for (let i = 0; i < 25; i++) feed(0.001, 900)
    for (const [ms, peak, tone] of parts) for (let k = 0; k < ms; k += 20) feed(peak * (0.25 + 0.75 * Math.sin((Math.PI * (k + 10)) / ms)), tone)
    for (let i = 0; i < 25; i++) feed(0.001, 900)
    return hit
  }
  assert.equal(say([[180, 0.6, 430], [180, 0.52, 360], [380, 0.39, 395]]), true)
  assert.equal(say([[260, 0.1, 500], [280, 0.11, 510], [260, 0.12, 890]]), false)
  assert.equal(say([[260, 0.1, 710], [260, 0.13, 625], [240, 0.15, 630]]), false)
})
