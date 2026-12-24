// Secret camera gestures, worked out from hand landmarks (21 points per hand,
// x/y from 0 to 1 across the camera image, as MediaPipe gives them).
// Nothing in the camera hints at these: you just have to know them.
//
//   two hands make a heart     -> a big heart pops up right there
//   finger heart (thumb+index) -> a little heart above your fingers
//   peace sign                 -> sparkles at your fingertips
//   thumbs up                  -> confetti
//   thumbs down                -> a little rain cloud over your hand
//   rock on (index + pinky)    -> lightning sparks

export interface Pt {
  x: number
  y: number
  z?: number
}
export type Hand = Pt[]

export type GestureKind = 'heart' | 'fingerHeart' | 'peace' | 'thumbsUp' | 'thumbsDown' | 'rock'
export interface Gesture {
  kind: GestureKind
  /** Where it happened, 0..1 in the camera image. */
  x: number
  y: number
  /** Roughly how big the hands are, 0..1, so effects can scale with distance. */
  size: number
}

const W = 0, THUMB_MCP = 2, THUMB = 4, INDEX_MCP = 5, INDEX_PIP = 6, INDEX = 8
const MIDDLE_MCP = 9, MIDDLE_PIP = 10, MIDDLE = 12, RING_PIP = 14, RING = 16, PINKY_MCP = 17, PINKY_PIP = 18, PINKY = 20

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (...ps: Pt[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length })

/** Palm size: wrist to the middle knuckle. Everything else is measured against it. */
export const handSize = (h: Hand) => dist(h[W], h[MIDDLE_MCP]) || 1e-6

/** A finger is straight when its tip is clearly further from the wrist than its middle joint. */
function extended(h: Hand, tip: number, pip: number) {
  return dist(h[tip], h[W]) > dist(h[pip], h[W]) * 1.15
}
function curled(h: Hand, tip: number, pip: number) {
  return dist(h[tip], h[W]) < dist(h[pip], h[W]) * 1.05
}

function twoHandHeart(a: Hand, b: Hand): Gesture | null {
  const s = (handSize(a) + handSize(b)) / 2
  const indexes = dist(a[INDEX], b[INDEX])
  const thumbs = dist(a[THUMB], b[THUMB])
  if (indexes > s * 0.55 || thumbs > s * 0.65) return null
  // The heart's bumps (index fingers) sit above its point (thumbs), and there's a hole in between.
  const top = mid(a[INDEX], b[INDEX])
  const bottom = mid(a[THUMB], b[THUMB])
  const height = bottom.y - top.y
  if (height < s * 0.45) return null
  // The hands face each other: each index fingertip is closer to the middle than its knuckle.
  const cx = (top.x + bottom.x) / 2
  const inward = (h: Hand) => Math.abs(h[INDEX].x - cx) < Math.abs(h[INDEX_MCP].x - cx) + s * 0.1
  if (!inward(a) || !inward(b)) return null
  return { kind: 'heart', x: cx, y: (top.y + bottom.y) / 2, size: Math.max(height, s) }
}

function oneHand(h: Hand): Gesture | null {
  const s = handSize(h)
  const ix = extended(h, INDEX, INDEX_PIP)
  const md = extended(h, MIDDLE, MIDDLE_PIP)
  const rg = extended(h, RING, RING_PIP)
  const pk = extended(h, PINKY, PINKY_PIP)
  const mdC = curled(h, MIDDLE, MIDDLE_PIP)
  const rgC = curled(h, RING, RING_PIP)
  const pkC = curled(h, PINKY, PINKY_PIP)

  // Thumbs up / down: the four fingers folded into a fist (any way round) and the thumb
  // sticking out of it, pointing within ~45° of straight up or straight down.
  const ixC = curled(h, INDEX, INDEX_PIP)
  if (ixC && mdC && rgC && pkC) {
    const vx = h[THUMB].x - h[THUMB_MCP].x
    const vy = h[THUMB].y - h[THUMB_MCP].y
    const len = Math.hypot(vx, vy)
    if (len > s * 0.45) {
      const fist = [INDEX_PIP, MIDDLE_PIP, RING_PIP, PINKY_PIP, INDEX, MIDDLE, RING, PINKY].map((i) => h[i].y)
      if (-vy / len > 0.7 && h[THUMB].y < Math.min(...fist) - s * 0.1) return { kind: 'thumbsUp', x: h[THUMB].x, y: h[THUMB].y, size: s }
      if (vy / len > 0.7 && h[THUMB].y > Math.max(...fist) + s * 0.1) return { kind: 'thumbsDown', x: mid(h[INDEX_MCP], h[PINKY_MCP]).x, y: Math.min(...fist), size: s }
    }
  }

  // Peace: index and middle up and spread into a V, ring and pinky folded.
  if (ix && md && rgC && pkC && dist(h[INDEX], h[MIDDLE]) > s * 0.35) {
    const tips = mid(h[INDEX], h[MIDDLE])
    return { kind: 'peace', x: tips.x, y: tips.y, size: s }
  }

  // Rock on: index and pinky up, middle and ring folded.
  if (ix && pk && mdC && rgC) {
    const tips = mid(h[INDEX], h[PINKY])
    return { kind: 'rock', x: tips.x, y: tips.y, size: s }
  }

  // Finger heart: thumb and index tips pinched together with the rest folded into the palm.
  // (An OK sign has the other three fingers up, so it doesn't count.)
  if (!md && !rg && !pk && mdC && rgC && pkC && dist(h[THUMB], h[INDEX]) < s * 0.35) {
    const p = mid(h[THUMB], h[INDEX])
    // Only when the pinch is up at the top of the hand, not a fist resting on the thumb.
    if (p.y < h[INDEX_MCP].y && p.y < h[PINKY_MCP].y) return { kind: 'fingerHeart', x: p.x, y: p.y, size: s }
  }
  return null
}

/** Every gesture showing in this frame. A two-hand heart uses up both hands. */
export function detectGestures(hands: Hand[]): Gesture[] {
  const out: Gesture[] = []
  const used = new Set<number>()
  for (let i = 0; i < hands.length; i++)
    for (let j = i + 1; j < hands.length; j++) {
      if (used.has(i) || used.has(j)) continue
      const g = twoHandHeart(hands[i], hands[j])
      if (g) {
        out.push(g)
        used.add(i).add(j)
      }
    }
  hands.forEach((h, i) => {
    if (used.has(i)) return
    const g = oneHand(h)
    if (g) out.push(g)
  })
  return out
}

/**
 * Hands jitter, so a gesture only counts once it has held for a few frames in a row,
 * and then fires once until it's let go of. While it's held it keeps reporting where it is.
 */
export class GestureGate {
  private seen = new Map<GestureKind, number>()
  private live = new Set<GestureKind>()
  private holdFrames: number
  constructor(holdFrames = 3) {
    this.holdFrames = holdFrames
  }

  /** Returns gestures that just started (`started`) and the ones still being held (`held`). */
  update(gestures: Gesture[]): { started: Gesture[]; held: Gesture[] } {
    const now = new Set(gestures.map((g) => g.kind))
    for (const k of [...this.seen.keys()]) if (!now.has(k)) this.seen.delete(k)
    for (const k of [...this.live]) if (!now.has(k)) this.live.delete(k)
    const started: Gesture[] = []
    const held: Gesture[] = []
    for (const g of gestures) {
      const n = (this.seen.get(g.kind) ?? 0) + 1
      this.seen.set(g.kind, n)
      if (n < this.holdFrames) continue
      if (!this.live.has(g.kind)) {
        this.live.add(g.kind)
        started.push(g)
      }
      held.push(g)
    }
    return { started, held }
  }
}
