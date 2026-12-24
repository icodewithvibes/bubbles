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
/** One tracked hand. `pts` must be in square units (x already multiplied by width/height). */
export interface HandInfo {
  pts: Hand
  /** The same 21 points in real-world 3D, so finger bends read right from any angle. */
  world?: Hand
  /** What MediaPipe's trained gesture model thinks this is, and how sure it is (0..1). */
  label?: string
  conf?: number
}

export type GestureKind = 'heart' | 'fingerHeart' | 'peace' | 'thumbsUp' | 'thumbsDown' | 'rock'
export interface Gesture {
  kind: GestureKind
  /** Where it happened, 0..1 in the camera image. */
  x: number
  y: number
  /** Roughly how big the hands are, 0..1, so effects can scale with distance. */
  size: number
  /** The fingertips that make the move, 0..1 (peace, rock on, thumbs). */
  tips?: Pt[]
}

const W = 0, THUMB_MCP = 2, THUMB = 4, INDEX_MCP = 5, INDEX_PIP = 6, INDEX = 8
const MIDDLE_MCP = 9, MIDDLE_PIP = 10, MIDDLE = 12, RING_MCP = 13, RING_PIP = 14, RING = 16, PINKY_MCP = 17, PINKY_PIP = 18, PINKY = 20

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (...ps: Pt[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length })

/** Palm size. The widest of three palm measures, so a hand turned side-on doesn't read as tiny. */
export const handSize = (h: Hand) =>
  Math.max(dist(h[W], h[MIDDLE_MCP]), dist(h[W], h[INDEX_MCP]) * 0.95, dist(h[INDEX_MCP], h[PINKY_MCP]) * 1.2) || 1e-6

const dist3 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0))
/** 1 = finger dead straight, ~0.3 = folded into the palm: knuckle-to-tip over the finger's length. */
export function straightness(h: Hand, mcp: number) {
  const len = dist3(h[mcp], h[mcp + 1]) + dist3(h[mcp + 1], h[mcp + 2]) + dist3(h[mcp + 2], h[mcp + 3])
  return len ? dist3(h[mcp], h[mcp + 3]) / len : 0
}

function twoHandHeart(a: Hand, b: Hand): Gesture | null {
  const s = (handSize(a) + handSize(b)) / 2
  const indexes = dist(a[INDEX], b[INDEX])
  const thumbs = dist(a[THUMB], b[THUMB])
  if (indexes > s * 0.6 || thumbs > s * 0.6) return null
  // Really two hands coming from two sides (not one hand the tracker saw twice).
  if (dist(a[W], b[W]) < s * 1.8 || dist(a[INDEX_MCP], b[INDEX_MCP]) < s * 0.85) return null
  // The heart's bumps (index fingers) sit above its point (thumbs), and there's a hole in between.
  const top = mid(a[INDEX], b[INDEX])
  const bottom = mid(a[THUMB], b[THUMB])
  const height = bottom.y - top.y
  if (height < s * 0.35) return null
  // The hands face each other: each index fingertip is closer to the middle than its knuckle.
  const cx = (top.x + bottom.x) / 2
  const inward = (h: Hand) => Math.abs(h[INDEX].x - cx) < Math.abs(h[INDEX_MCP].x - cx) + s * 0.25
  if (!inward(a) || !inward(b)) return null
  return { kind: 'heart', x: cx, y: (top.y + bottom.y) / 2, size: Math.max(height, s) }
}

/** The trained model's names for the moves it knows. */
const LABELS: Record<string, GestureKind> = { Thumb_Up: 'thumbsUp', Thumb_Down: 'thumbsDown', Victory: 'peace', ILoveYou: 'rock' }

function at(kind: GestureKind, h: Hand, s: number): Gesture {
  const spot = {
    thumbsUp: h[THUMB],
    thumbsDown: { x: mid(h[INDEX_MCP], h[PINKY_MCP]).x, y: Math.min(...h.map((p) => p.y)) },
    peace: mid(h[INDEX], h[MIDDLE]),
    rock: mid(h[INDEX], h[PINKY]),
    fingerHeart: mid(h[THUMB], h[INDEX]),
    heart: h[INDEX],
  }[kind]
  const tips = { peace: [INDEX, MIDDLE], rock: [INDEX, PINKY], thumbsUp: [THUMB], thumbsDown: [THUMB], fingerHeart: [INDEX], heart: [] }[kind]
  return { kind, x: spot.x, y: spot.y, size: s, tips: tips.map((i) => ({ x: h[i].x, y: h[i].y })) }
}

function oneHand({ pts: h, world, label, conf = 0 }: HandInfo): Gesture | null {
  const s = handSize(h)
  const bend = world ?? h
  const [i, m, r, p] = [INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP].map((k) => straightness(bend, k))
  const pinch = dist(h[THUMB], h[INDEX]) / s
  const named = label && conf >= 0.55 ? LABELS[label] : undefined

  // Thumbs: a fist with the thumb clearly sticking out of it, pointing mostly up or down.
  // (In a plain fist the thumb rests against the index finger, so the two are close together.)
  const thumbOut = pinch > 0.45
  if (named === 'thumbsUp' || named === 'thumbsDown') return thumbOut ? at(named, h, s) : null
  if (thumbOut && i < 0.72 && m < 0.72 && r < 0.75 && p < 0.75) {
    const vx = h[THUMB].x - h[THUMB_MCP].x
    const vy = h[THUMB].y - h[THUMB_MCP].y
    const len = Math.hypot(vx, vy)
    const fist = [INDEX_PIP, MIDDLE_PIP, RING_PIP, PINKY_PIP, INDEX, MIDDLE, RING, PINKY].map((k) => h[k].y)
    if (len > s * 0.45) {
      if (-vy / len > 0.75 && h[THUMB].y < Math.min(...fist) - s * 0.2) return at('thumbsUp', h, s)
      if (vy / len > 0.75 && h[THUMB].y > Math.max(...fist) + s * 0.2) return at('thumbsDown', h, s)
    }
  }

  // Peace: index and middle straight, ring clearly folded (the pinky often only half folds).
  if (named === 'peace' || (i > 0.9 && m > 0.9 && r < 0.84 && p < 0.9 && m - r > 0.14 && dist(h[INDEX], h[MIDDLE]) > s * 0.25)) return at('peace', h, s)

  // Rock on: index and pinky straight, middle and ring folded.
  if (named === 'rock' || (i > 0.88 && p > 0.86 && m < 0.77 && r < 0.78)) return at('rock', h, s)

  // Finger heart: thumb and index tips crossed above the hand, the other three folded.
  // A fist has the index folded too; an OK sign has the other three straight.
  if (pinch < 0.4 && i > 0.78 && m < 0.8 && r < 0.8 && p < 0.82 && i - Math.max(m, r) > 0.08) {
    const tips = (h[THUMB].y + h[INDEX].y) / 2
    if (Math.min(h[MIDDLE_PIP].y, h[RING_PIP].y, h[PINKY_PIP].y) - tips > s * 0.25) return at('fingerHeart', h, s)
  }
  return null
}

/** The tracker sometimes sees one hand twice, a bit apart. Keep only the bigger sighting. */
export function dropDoubles(hands: HandInfo[]): HandInfo[] {
  const palm = (h: Hand) => mid(h[W], h[INDEX_MCP], h[PINKY_MCP])
  const kept: HandInfo[] = []
  for (const h of [...hands].sort((a, b) => handSize(b.pts) - handSize(a.pts)))
    if (!kept.some((k) => dist(palm(k.pts), palm(h.pts)) < handSize(k.pts) * 0.8)) kept.push(h)
  return kept
}

/** Every gesture showing in this frame. A two-hand heart uses up both hands. */
export function detectGestures(seen: HandInfo[]): Gesture[] {
  const hands = dropDoubles(seen)
  const out: Gesture[] = []
  const used = new Set<number>()
  for (let i = 0; i < hands.length; i++)
    for (let j = i + 1; j < hands.length; j++) {
      if (used.has(i) || used.has(j)) continue
      const g = twoHandHeart(hands[i].pts, hands[j].pts)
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
 * Tracking flickers, especially on slow webcams, so a move starts once it's been seen a few times
 * over a moment and only ends once it's been gone for a moment. One missed frame changes nothing.
 * How long "a moment" is follows how fast this computer actually manages to track.
 */
export class GestureGate {
  private state = new Map<GestureKind, { hits: number; since: number; at: number; live: boolean; last: Gesture[] }>()
  private lastAt = 0
  private every = 100

  /** Returns gestures that just started (`started`) and the ones still being held (`held`). */
  update(gestures: Gesture[], now: number): { started: Gesture[]; held: Gesture[] } {
    const started: Gesture[] = []
    const held: Gesture[] = []
    if (this.lastAt) this.every += (Math.min(1500, now - this.lastAt) - this.every) * 0.3
    this.lastAt = now
    const patience = Math.max(400, this.every * 2.5)
    // Tracking only a couple of times a second: waiting for a second look would miss the move.
    const need = this.every > 350 ? 1 : 2
    for (const [k, st] of this.state) if (now - st.at > patience) this.state.delete(k)
    for (const kind of new Set(gestures.map((g) => g.kind))) {
      const mine = gestures.filter((g) => g.kind === kind)
      const st = this.state.get(kind) ?? { hits: 0, since: now, at: now, live: false, last: mine }
      st.hits++
      st.at = now
      st.last = mine
      this.state.set(kind, st)
      if (!st.live && st.hits >= need && (need === 1 || now - st.since >= 150)) {
        st.live = true
        started.push(...mine)
      }
    }
    for (const st of this.state.values()) if (st.live) held.push(...st.last)
    return { started, held }
  }
}
