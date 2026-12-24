// What the secret camera moves draw. Positions are 0..1 in the camera image, so the same
// scene renders on the preview overlay and at full photo size. Sizes and speeds are in "u",
// the image's shorter side.
import type { Gesture, GestureKind, Pt } from './gestures'
import { Santa } from './santa'
import { art, flakeSprite, type Glow, glintSprite, GLOWS, glowSprite, ringSprite, snowDotSprite } from './sprites'

type Ctx = CanvasRenderingContext2D
type Art = CanvasImageSource & { width: number; height: number }

type Kind = 'heart' | 'glint' | 'spark' | 'confetti' | 'snow' | 'flake' | 'drop' | 'ring'
interface Particle {
  kind: Kind
  x: number
  y: number
  vx: number
  vy: number
  /** gravity and air drag */
  g: number
  drag: number
  size: number
  /** grows (or shrinks) this much a second, as if coming toward you */
  grow: number
  born: number
  life: number
  rot: number
  vr: number
  variant: number
  glow: Glow
  seed: number
  /** raindrops land here */
  floor: number
}

/** A move being held right now, following the hand smoothly. */
interface Held {
  kind: GestureKind
  x: number
  y: number
  size: number
  tips: Pt[]
  to: { x: number; y: number; size: number; tips: Pt[] }
  /** springy size, 0 to 1 */
  pop: number
  popV: number
  born: number
  released: number
  trails: { x: number; y: number; t: number }[][]
  flash: number
}

/** A party streamer: a paper ribbon that unrolls, flutters and falls. */
interface Streamer {
  pts: { x: number; y: number; px: number; py: number }[]
  color: number
  born: number
  life: number
}

const PAPER: [string, string][] = [
  ['#ff4a5e', '#a3172c'], ['#ffd23f', '#b5830a'], ['#3ddc84', '#12804a'], ['#3b9dff', '#0f4fa8'],
  ['#b06bff', '#5f249c'], ['#ff8a3d', '#ad4709'], ['#ff6fb5', '#a82a6c'], ['#f7e3a1', '#a98a3c'], ['#eef2f7', '#98a3b3'],
]
const MAX_PARTICLES = 420
const GONE_MS = 320

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Springy 0 -> 1 with a little overshoot. */
const popIn = (t: number) => {
  t = clamp01(t)
  return 1 + 3.2 * Math.pow(t - 1, 3) + 2.2 * Math.pow(t - 1, 2)
}

export class Effects {
  particles: Particle[] = []
  held: Held[] = []
  santaSince: number | null = null
  /** Told whenever a move goes off (used by the webcam tester). */
  onFire?: (kind: string) => void
  private streamers: Streamer[] = []
  /** Faces as drawn (gliding), and where the tracker last saw them. */
  private faces: Pt[][] = []
  private target: Pt[][] = []
  private santas: Santa[] = []
  private facesAt = 0
  private snowUntil = 0
  private kissing = false
  private light: [number, number, number] = [1, 1, 1]
  /** Image width / height, and what one u is in x and in y. */
  private aspect = 16 / 9
  private kx = 9 / 16
  private ky = 1
  private last = 0
  private lastEmit = new Map<string, number>()

  /** Is there anything to draw right now? */
  get showing() {
    return this.particles.length > 0 || this.held.length > 0 || this.streamers.length > 0 || (this.santaSince !== null && this.faces.length > 0)
  }

  private every(key: string, ms: number, now: number) {
    if (now - (this.lastEmit.get(key) ?? 0) < ms) return false
    this.lastEmit.set(key, now)
    return true
  }

  private add(p: Partial<Particle> & Pick<Particle, 'kind' | 'x' | 'y'>, now: number) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift()
    this.particles.push({ vx: 0, vy: 0, g: 0, drag: 0, size: 0.04, grow: 0, born: now, life: 1200, rot: 0, vr: 0, variant: 0, glow: 'white', seed: Math.random(), floor: 2, ...p })
  }

  /** Average colour of the camera picture (0..1), so solid art matches the room. */
  setRoom([r, g, b]: [number, number, number]) {
    const avg = (r + g + b) / 3 || 0.01
    const level = Math.max(0.84, Math.min(1.06, 0.78 + avg * 0.6))
    this.light = [r, g, b].map((c) => level * (0.72 + 0.28 * Math.min(1.35, c / avg))) as [number, number, number]
  }

  // ---- hands -------------------------------------------------------------
  onGestures(started: Gesture[], held: Gesture[], now: number) {
    for (const kind of new Set(started.map((g) => g.kind))) this.onFire?.(kind)
    const free = new Set(this.held.filter((h) => !h.released))
    for (const g of held) {
      const to = { x: g.x, y: g.y, size: g.size, tips: g.tips ?? [] }
      let best: Held | null = null
      let near = 0.4
      for (const h of free) {
        const d = Math.hypot((h.to.x - g.x) * this.aspect, h.to.y - g.y)
        if (h.kind === g.kind && d < near) [best, near] = [h, d]
      }
      if (best) {
        free.delete(best)
        best.to = to
        continue
      }
      const h: Held = { kind: g.kind, ...to, tips: to.tips.map((p) => ({ ...p })), to, pop: 0, popV: 0, born: now, released: 0, trails: to.tips.map(() => []), flash: 0 }
      this.held.push(h)
      this.begin(h, now)
    }
    for (const h of free) h.released = now
  }

  /** The moment a move goes off. */
  private begin(h: Held, now: number) {
    const { x, y, size: s } = h
    if (h.kind === 'thumbsUp') {
      this.add({ kind: 'ring', x, y, size: s * 0.6, grow: 2.6, life: 520 }, now)
      this.add({ kind: 'glint', x, y, size: s * 2.6, life: 420, glow: 'gold', vr: 0.6 }, now)
      for (let i = 0; i < 75; i++) {
        const a = -Math.PI / 2 + rand(-1.25, 1.25)
        const v = rand(0.5, 2.1)
        this.add({ kind: 'confetti', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.95, drag: 1.9, size: rand(0.014, 0.03), life: rand(2200, 3600), rot: rand(0, 6), vr: rand(-5, 5), variant: Math.floor(rand(0, PAPER.length * 3)) }, now)
      }
      for (let i = 0; i < 26; i++) {
        const a = rand(0, Math.PI * 2)
        const v = rand(0.5, 1.5)
        this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.8, drag: 2.4, size: rand(0.02, 0.045), life: rand(450, 900), glow: 'gold' }, now)
      }
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.36 + rand(-0.1, 0.1)
        const v = rand(0.02, 0.034)
        this.streamers.push({ color: Math.floor(rand(0, PAPER.length - 1)), born: now, life: rand(2600, 3600), pts: Array.from({ length: 18 }, (_, k) => ({ x, y, px: x - Math.cos(a) * v * (1 - k / 24) * this.kx, py: y - Math.sin(a) * v * (1 - k / 24) * this.ky })) })
      }
    } else if (h.kind === 'heart' || h.kind === 'fingerHeart') {
      const n = h.kind === 'heart' ? 14 : 6
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const v = rand(0.4, 0.8)
        this.add({ kind: i % 2 ? 'glint' : 'heart', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.15, drag: 2, size: i % 2 ? rand(0.06, 0.12) : rand(0.035, 0.06), life: rand(800, 1300), variant: i % 4 ? 1 : 0, glow: 'pink', vr: rand(1, 3) }, now)
      }
    } else if (h.kind === 'rock') this.add({ kind: 'glint', x, y, size: s * 3, life: 220, glow: 'blue' }, now)
  }

  /** What a held move keeps giving off. */
  private emit(h: Held, i: number, now: number) {
    const s = h.size
    const sx = s * this.kx
    const sy = s * this.ky
    const key = h.kind + i
    if (h.kind === 'heart' && this.every(key, 150, now))
      this.add({ kind: 'heart', x: h.x + rand(-0.6, 0.6) * sx, y: h.y - rand(0, 0.4) * sy, vx: rand(-0.12, 0.12), vy: rand(-0.5, -0.26), size: rand(0.03, 0.075), grow: 0.25, life: 2200, variant: Math.random() < 0.6 ? 0 : 1, vr: rand(1.2, 3) }, now)
    if (h.kind === 'fingerHeart' && this.every(key, 340, now))
      this.add({ kind: 'heart', x: h.x + rand(-0.2, 0.2) * sx, y: h.y - 0.9 * sy, vx: rand(-0.1, 0.1), vy: rand(-0.42, -0.26), size: rand(0.025, 0.045), life: 1700, variant: 1, vr: rand(1.5, 3) }, now)
    if (h.kind === 'peace' && h.tips.length && this.every(key, 85, now)) {
      const t = pick(h.tips)
      this.add({ kind: Math.random() < 0.35 ? 'glint' : 'spark', x: t.x + rand(-0.15, 0.15) * sx, y: t.y + rand(-0.15, 0.15) * sy, vx: rand(-0.12, 0.12), vy: rand(-0.16, 0.06), g: 0.12, drag: 1, size: rand(0.03, 0.085), life: rand(500, 1000), glow: pick(['gold', 'pink', 'blue', 'mint', 'white'] as const), vr: rand(-1, 1) }, now)
    }
    if (h.kind === 'rock' && h.tips.length && this.every(key, 45, now)) {
      const t = pick(h.tips)
      const a = rand(0, Math.PI * 2)
      const v = rand(0.3, 1)
      this.add({ kind: 'spark', x: t.x, y: t.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.3, g: 1.6, drag: 1, size: rand(0.012, 0.03), life: rand(300, 650), glow: pick(['blue', 'violet', 'white'] as const) }, now)
    }
    if (h.kind === 'thumbsDown') {
      for (let k = 0; k < 2; k++)
        this.add({ kind: 'drop', x: h.x + rand(-1.15, 1.15) * sx, y: h.y - rand(0.85, 1.05) * sy, vx: -0.1, vy: rand(1.1, 1.5), g: 1.2, size: rand(0.03, 0.055), life: 1500, floor: h.y + rand(0.9, 1.7) * sy }, now)
      if (now - h.flash > 700 && Math.random() < 0.012) h.flash = now
    }
  }

  // ---- faces -------------------------------------------------------------
  /** Every face mesh from the tracker (up to ~30 times a second). Drawing glides toward them. */
  onFaces(faces: Pt[][], now: number) {
    // A face lost for a moment keeps its hat where it was, instead of blinking off and on.
    if (faces.length) this.facesAt = now
    else if (now - this.facesAt < 400) return
    this.target = faces
    if (this.faces.length !== faces.length) {
      this.faces = faces.map((f) => f.map((p) => ({ ...p })))
      this.santas = faces.map((_, i) => this.santas[i] ?? new Santa())
    }
  }

  onFaceMoves({ wink, kissing }: { wink: [number, number] | null; kissing: boolean }, now: number) {
    const p = this.target[0]
    if (!p) return
    if (wink) {
      this.onFire?.('wink')
      const [outer, inner] = wink
      const x = p[outer].x + (p[outer].x - p[inner].x) * 0.35
      const y = p[outer].y + (p[outer].y - p[inner].y) * 0.35 - 0.02 * this.ky
      const side = Math.sign(p[outer].x - p[inner].x) || 1
      this.add({ kind: 'glint', x, y, size: 0.34, life: 750, vr: 1.1, glow: 'gold' }, now)
      this.add({ kind: 'glint', x: x + side * 0.05 * this.kx, y: y - 0.07 * this.ky, size: 0.13, life: 600, vr: -1.6 }, now + 130)
      for (let i = 0; i < 9; i++) {
        const a = rand(-0.9, 0.9) + (side > 0 ? 0 : Math.PI)
        const v = rand(0.2, 0.7)
        this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.1, g: 0.5, drag: 2, size: rand(0.015, 0.035), life: rand(400, 800), glow: 'gold' }, now + 60)
      }
    }
    if (kissing && !this.kissing) this.onFire?.('kiss')
    this.kissing = kissing
    if (kissing && this.every('kiss', 85, now)) {
      // Hearts blown at the camera: they start small at the lips and grow as they come closer.
      const a = rand(0, Math.PI * 2)
      this.add({ kind: 'heart', x: (p[13].x + p[14].x) / 2, y: (p[13].y + p[14].y) / 2, vx: Math.cos(a) * rand(0.06, 0.3), vy: Math.sin(a) * 0.12 - rand(0.08, 0.3), size: rand(0.018, 0.028), grow: rand(2, 3.6), life: rand(1400, 2100), variant: Math.random() < 0.5 ? 0 : 1, vr: rand(1, 2.6) }, now)
    }
  }

  /** "Ho ho ho!" Santa hat and beard on every face, and snow. */
  santa(now: number) {
    this.onFire?.('hohoho')
    if (this.santaSince === null) this.santaSince = now
    this.snowUntil = now + 9000
    for (const f of this.target)
      for (let i = 0; i < 40; i++) {
        const t = f[i % 2 ? 10 : 152]
        const a = rand(0, Math.PI * 2)
        const v = rand(0.15, 0.9)
        this.add({ kind: i % 4 ? 'spark' : 'glint', x: t.x, y: t.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.2, g: 0.4, drag: 2, size: i % 4 ? rand(0.02, 0.04) : rand(0.06, 0.13), life: rand(500, 1100), glow: pick(['gold', 'white'] as const), vr: rand(-2, 2) }, now + rand(0, 160))
      }
  }

  // ---- time --------------------------------------------------------------
  update(now: number, aspect: number) {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0
    this.last = now
    this.aspect = aspect
    const kx = (this.kx = aspect >= 1 ? 1 / aspect : 1)
    const ky = (this.ky = aspect >= 1 ? 1 : aspect)
    const glide = 1 - Math.pow(0.00002, dt)
    const { santaSince } = this
    if (santaSince !== null)
      this.target.forEach((to, i) => {
        const from = this.faces[i]
        if (!from) return
        for (let j = 0; j < to.length; j++) {
          from[j].x += (to[j].x - from[j].x) * glide
          from[j].y += (to[j].y - from[j].y) * glide
        }
        this.santas[i].update(from.map((p) => ({ x: p.x * aspect, y: p.y })), popIn((now - santaSince) / 550), dt, now)
      })
    if (now < this.snowUntil && this.every('snowfall', 38, now)) {
      // Near flakes are bigger and fall faster than far ones.
      const near = Math.random() ** 2.2
      this.add({ kind: near > 0.45 ? 'flake' : 'snow', x: rand(-0.05, 1.05), y: -0.05, vx: rand(-0.05, 0.05), vy: 0.12 + near * 0.3, size: 0.007 + near * 0.036, life: 9000, vr: rand(-0.8, 0.8) }, now)
    }

    this.held.forEach((h, i) => {
      h.x += (h.to.x - h.x) * glide
      h.y += (h.to.y - h.y) * glide
      h.size += (h.to.size - h.size) * glide * 0.6
      h.tips.forEach((p, k) => {
        const t = h.to.tips[k]
        if (!t) return
        p.x += (t.x - p.x) * glide
        p.y += (t.y - p.y) * glide
        h.trails[k].push({ x: p.x, y: p.y, t: now })
        while (h.trails[k].length && now - h.trails[k][0].t > 520) h.trails[k].shift()
      })
      h.popV += ((1 - h.pop) * 260 - h.popV * 15) * dt
      h.pop += h.popV * dt
      if (!h.released) this.emit(h, i, now)
    })
    this.held = this.held.filter((h) => !h.released || now - h.released < GONE_MS)

    const splashes: Particle[] = []
    for (const p of this.particles) {
      if (now < p.born) continue
      const slow = Math.exp(-p.drag * dt)
      p.vx *= slow
      p.vy = p.vy * slow + p.g * dt
      if (p.kind === 'confetti') {
        // Paper slips sideways as it tumbles.
        p.vy = Math.min(p.vy, 0.3 + p.seed * 0.14)
        p.vx += Math.sin(now / 210 + p.seed * 20) * 0.9 * dt
      }
      p.x += p.vx * dt * kx
      p.y += p.vy * dt * ky
      p.rot += p.vr * dt
      if (p.kind === 'drop' && p.y > p.floor) splashes.push(p)
    }
    for (const d of splashes) {
      d.life = 0
      for (let i = 0; i < 2; i++) this.add({ kind: 'spark', x: d.x, y: d.floor, vx: rand(-0.25, 0.25), vy: rand(-0.4, -0.15), g: 1.8, size: rand(0.008, 0.015), life: 260, glow: 'blue' }, now)
    }
    this.particles = this.particles.filter((p) => now - p.born < p.life && p.y < 1.15)

    const still = Math.pow(0.12, dt)
    for (const st of this.streamers) {
      const age = (now - st.born) / 1000
      st.pts.forEach((p, i) => {
        const vx = (p.x - p.px) * still
        const vy = (p.y - p.py) * still
        p.px = p.x
        p.py = p.y
        p.x += vx + Math.sin(age * 5 + i * 0.7 + st.color) * 0.09 * dt * dt * 60 * kx * 0.16
        // The front end is a little heavier, so it falls first and keeps the ribbon stretched out.
        p.y += vy + (0.75 - (0.5 * i) / st.pts.length) * dt * dt * ky
      })
      // Paper resists folding: ease each point toward the line between its neighbours.
      for (let i = 1; i < st.pts.length - 1; i++) {
        const [a, p, b] = [st.pts[i - 1], st.pts[i], st.pts[i + 1]]
        p.x += ((a.x + b.x) / 2 - p.x) * 0.3
        p.y += ((a.y + b.y) / 2 - p.y) * 0.3
      }
      const len = 0.019
      for (let pass = 0; pass < 3; pass++)
        for (let i = 1; i < st.pts.length; i++) {
          const a = st.pts[i - 1]
          const b = st.pts[i]
          const dx = (b.x - a.x) / kx
          const dy = (b.y - a.y) / ky
          const d = Math.hypot(dx, dy) || 1e-6
          if (d <= len && d > len * 0.92) continue
          const fix = ((d - (d > len ? len : len * 0.92)) / d) * 0.5
          a.x += dx * fix * kx
          a.y += dy * fix * ky
          b.x -= dx * fix * kx
          b.y -= dy * fix * ky
        }
    }
    this.streamers = this.streamers.filter((s) => now - s.born < s.life)
  }

  // ---- drawing -----------------------------------------------------------
  draw(ctx: Ctx, w: number, h: number, now: number) {
    const u = Math.min(w, h)
    ctx.save()
    ctx.imageSmoothingQuality = 'high'
    if (this.santaSince !== null && now >= this.santaSince) for (const [i, s] of this.santas.entries()) if (i < this.faces.length) s.draw(ctx, h, this.light)
    for (const st of this.streamers) this.drawStreamer(ctx, st, w, h, u, now)
    for (const b of this.held) {
      const fade = b.released ? 1 - clamp01((now - b.released) / GONE_MS) : 1
      const x = b.x * w
      const y = b.y * h
      const s = b.size * u
      if (b.kind === 'heart') this.drawHeart(ctx, x, y, s * 1.75, b, fade, now, true)
      if (b.kind === 'fingerHeart') this.drawHeart(ctx, x, y - s * 0.75, s * 1.05, b, fade, now, false)
      if (b.kind === 'thumbsDown') this.drawCloud(ctx, x, y - s * 1.55, s * 3.5, b, fade, now)
      if (b.kind === 'peace') for (const [k, tr] of b.trails.entries()) this.drawTrail(ctx, tr, k, w, h, s, fade, now)
      if (b.kind === 'rock' && b.tips.length === 2) this.drawArcs(ctx, b, w, h, s, fade)
    }
    this.drawParticles(ctx, w, h, u, now)
    ctx.restore()
  }

  private drawHeart(ctx: Ctx, x: number, y: number, s: number, b: Held, fade: number, now: number, ring: boolean) {
    const t = (now - b.born) / 1000
    // A real heartbeat: two quick bumps, then a rest.
    const beatAt = (t * 1.25) % 1
    const beat = 1 + 0.09 * Math.exp(-(((beatAt - 0.1) / 0.06) ** 2)) + 0.06 * Math.exp(-(((beatAt - 0.32) / 0.07) ** 2))
    const size = s * Math.max(0, b.pop) * beat * (2 - fade)
    ctx.globalAlpha = fade * 0.85
    ctx.globalCompositeOperation = 'lighter'
    stamp(ctx, glowSprite('pink'), x, y, size * 2.5 * beat, size * 2.5 * beat)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = fade
    // Little hearts circle the big one, passing behind it and then in front.
    const orbit = (front: boolean) => {
      if (!ring) return
      for (let i = 0; i < 8; i++) {
        const a = t * 1.9 + (i / 8) * Math.PI * 2
        const depth = Math.sin(a)
        if (depth > 0 !== front) continue
        const os = size * (0.17 + 0.055 * depth)
        stampSpin(ctx, i % 2, t * 0.5 + i / 8, x + Math.cos(a) * size * 0.86, y + depth * size * 0.2 - Math.cos(a) * size * 0.12, os)
      }
    }
    orbit(false)
    const big = art('heart')
    if (big) {
      const sway = Math.sin(t * 1.7) * 0.07
      stamp(ctx, big, x, y, size * (1 - Math.abs(Math.sin(t * 1.1)) * 0.06), size, sway)
    }
    orbit(true)
    ctx.globalAlpha = 1
  }

  private drawCloud(ctx: Ctx, x: number, y: number, s: number, b: Held, fade: number, now: number) {
    const cloud = art('cloud')
    if (!cloud) return
    const t = (now - b.born) / 1000
    const size = s * Math.max(0, b.pop)
    const tall = (size * cloud.height) / cloud.width
    // Two layers drifting apart a little make it billow.
    ctx.globalAlpha = fade * 0.85
    stamp(ctx, cloud, x + Math.sin(t * 0.9) * size * 0.05, y - tall * 0.08, -size * 0.88, tall * (0.94 + 0.03 * Math.sin(t * 1.3)))
    ctx.globalAlpha = fade
    stamp(ctx, cloud, x - Math.sin(t * 0.7) * size * 0.03, y, size * (1 + 0.02 * Math.sin(t * 1.6)), tall * (1 + 0.03 * Math.cos(t * 1.4)))
    const since = now - b.flash
    if (b.flash && since < 320) {
      const lit = (since < 70 || (since > 120 && since < 190) ? 1 : 0.35) * fade
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = lit * 0.8
      stamp(ctx, cloud, x, y, size, tall)
      ctx.globalAlpha = lit
      stamp(ctx, glowSprite('blue'), x, y, size * 1.1, tall * 1.3)
      const bx = x + Math.sin(b.flash) * size * 0.25
      lightning(ctx, bx, y + tall * 0.25, bx + size * 0.08, y + tall * 1.25, size * 0.012, b.flash + (since > 100 ? 1 : 0), 2)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.globalAlpha = 1
  }

  /** A ribbon of light behind each fingertip. */
  private drawTrail(ctx: Ctx, tr: { x: number; y: number; t: number }[], k: number, w: number, h: number, s: number, fade: number, now: number) {
    const head = tr[tr.length - 1]
    if (!head) return
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    for (const [wide, alpha] of [[0.3, 0.07], [0.14, 0.16], [0.045, 0.7]]) {
      for (let i = 1; i < tr.length; i++) {
        const life = 1 - (now - tr[i].t) / 520
        if (life <= 0) continue
        const hue = (now / 9 + k * 150 + i * 5) % 360
        ctx.strokeStyle = `hsla(${hue.toFixed(0)},100%,${wide < 0.1 ? 88 : 62}%,${(alpha * life * fade).toFixed(3)})`
        ctx.lineWidth = s * wide * life
        ctx.beginPath()
        ctx.moveTo(tr[i - 1].x * w, tr[i - 1].y * h)
        ctx.lineTo(tr[i].x * w, tr[i].y * h)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = fade
    const twinkle = 1 + 0.25 * Math.sin(now / 70 + k * 2)
    ctx.globalAlpha = fade * 0.35
    stamp(ctx, glowSprite(k ? 'violet' : 'mint'), head.x * w, head.y * h, s * 1.4, s * 1.4)
    ctx.globalAlpha = fade * 0.6
    stamp(ctx, glintSprite(k ? 'pink' : 'blue'), head.x * w, head.y * h, s * 1.25 * twinkle, s * 1.25 * twinkle, now / 1500)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  /** Electricity jumping between the index finger and pinky. */
  private drawArcs(ctx: Ctx, b: Held, w: number, h: number, s: number, fade: number) {
    const [p, q] = b.tips.map((t) => ({ x: t.x * w, y: t.y * h }))
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = fade
    const beat = Math.floor(this.last / 55)
    ctx.globalAlpha = fade * 0.42
    for (const t of [p, q]) {
      const f = 1 + 0.4 * noise(beat + t.x)
      stamp(ctx, glowSprite('blue'), t.x, t.y, s * 1.7 * f, s * 1.7 * f)
      stamp(ctx, glintSprite('blue'), t.x, t.y, s * 1.3 * f, s * 1.3 * f, beat)
    }
    ctx.globalAlpha = fade
    for (let i = 0; i < 3; i++) lightning(ctx, p.x, p.y, q.x, q.y, s * (i ? 0.018 : 0.034), beat * 7 + i, 2, i ? 0.34 : 0.2)
    for (const [i, t] of [p, q].entries()) {
      const a = -Math.PI / 2 + (noise(beat * 3 + i) - 0.5) * 2
      const len = s * (0.7 + noise(beat * 5 + i) * 1.1)
      lightning(ctx, t.x, t.y, t.x + Math.cos(a) * len, t.y + Math.sin(a) * len, s * 0.024, beat * 11 + i, 2)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  private drawStreamer(ctx: Ctx, st: Streamer, w: number, h: number, u: number, now: number) {
    const [light, dark] = PAPER[st.color]
    const age = (now - st.born) / st.life
    ctx.globalAlpha = age > 0.75 ? (1 - age) / 0.25 : 1
    const wide = u * 0.011
    for (let i = 1; i < st.pts.length; i++) {
      const a = st.pts[i - 1]
      const b = st.pts[i]
      // Paper curls, so it shows its bright and its shaded side in turn.
      const twist = Math.sin(i * 0.95 + st.color * 2 + now / 260)
      const wa = wide * (0.25 + 0.75 * Math.abs(Math.sin((i - 1) * 0.95 + st.color * 2 + now / 260)))
      const wb = wide * (0.25 + 0.75 * Math.abs(twist))
      ctx.fillStyle = twist > 0 ? light : dark
      ctx.beginPath()
      ctx.moveTo(a.x * w - wa * 0.6, a.y * h - wa)
      ctx.lineTo(b.x * w - wb * 0.6, b.y * h - wb)
      ctx.lineTo(b.x * w + wb * 0.6, b.y * h + wb)
      ctx.lineTo(a.x * w + wa * 0.6, a.y * h + wa)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private drawParticles(ctx: Ctx, w: number, h: number, u: number, now: number) {
    const glowing = (k: Kind) => k === 'glint' || k === 'spark' || k === 'ring'
    // Solid things first, then light on top of everything.
    for (const p of this.particles) {
      const ms = now - p.born
      if (ms < 0 || glowing(p.kind)) continue
      const age = ms / p.life
      const x = p.x * w
      const y = p.y * h
      const s = p.size * u * (1 + (p.grow * ms) / 1000)
      ctx.globalAlpha = age > 0.7 ? Math.max(0, 1 - (age - 0.7) / 0.3) : 1
      if (p.kind === 'heart') stampSpin(ctx, p.variant, p.seed + (p.rot * 0.5) / Math.PI, x + Math.sin(p.seed * 9 + ms / 420) * s * 0.3, y, s * 1.7 * popIn(ms / 260), Math.sin(p.seed * 7 + ms / 500) * 0.2)
      else if (p.kind === 'confetti') {
        const [light, dark] = PAPER[p.variant % PAPER.length]
        const flip = Math.cos(ms / 95 + p.seed * 40)
        const c = Math.cos(p.rot)
        const si = Math.sin(p.rot)
        const f = Math.max(0.06, Math.abs(flip))
        ctx.save()
        ctx.transform(c, si, -si * f, c * f, x, y)
        // Shiny paper: a bright flash as it turns flat to the light.
        ctx.fillStyle = flip > 0.93 ? '#fff' : flip > 0 ? light : dark
        if (p.variant % 3 === 2) {
          ctx.beginPath()
          ctx.arc(0, 0, s * 0.42, 0, 7)
          ctx.fill()
        } else ctx.fillRect(-s * 0.5, -s * (p.variant % 3 ? 0.5 : 0.28), s, s * (p.variant % 3 ? 1 : 0.56))
        ctx.restore()
      } else if (p.kind === 'drop') {
        const len = s * 1.1
        const g = ctx.createLinearGradient(x, y - len, x, y)
        g.addColorStop(0, 'rgba(170,205,255,0)')
        g.addColorStop(1, 'rgba(215,232,255,.9)')
        ctx.strokeStyle = g
        ctx.lineCap = 'round'
        ctx.lineWidth = Math.max(1, s * 0.075)
        ctx.beginPath()
        ctx.moveTo(x + len * 0.08, y - len)
        ctx.lineTo(x, y)
        ctx.stroke()
      } else {
        const sway = x + Math.sin(p.seed * 20 + now / 700) * u * 0.02
        if (p.kind === 'flake') stamp(ctx, flakeSprite(), sway, y, s * 2, s * 2, p.rot)
        else stamp(ctx, snowDotSprite(), sway, y, s * 1.8, s * 1.8)
      }
    }
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.particles) {
      const ms = now - p.born
      if (ms < 0 || !glowing(p.kind)) continue
      const age = clamp01(ms / p.life)
      const x = p.x * w
      const y = p.y * h
      const s = p.size * u
      if (p.kind === 'ring') {
        const r = s * (1 + p.grow * 2 * (1 - (1 - age) ** 3))
        ctx.globalAlpha = (1 - age) ** 1.5
        stamp(ctx, ringSprite(), x, y, r * 2, r * 2)
      } else if (p.kind === 'glint') {
        // Flares up fast, dies away slowly, twinkling.
        const size = s * 2 * Math.min(1, age * 7) * (1 - age) ** 1.3 * (0.85 + 0.15 * Math.sin(ms / 38 + p.seed * 9))
        ctx.globalAlpha = 1
        stamp(ctx, glintSprite(p.glow), x, y, size, size, p.rot)
      } else {
        // A spark leaves a short streak along the way it's flying.
        ctx.globalAlpha = 1 - age
        const tx = p.vx * u * 0.035
        const ty = p.vy * u * 0.035
        ctx.strokeStyle = `rgb(${GLOWS[p.glow]})`
        ctx.lineCap = 'round'
        ctx.lineWidth = Math.max(1, s * 0.12)
        ctx.beginPath()
        ctx.moveTo(x - tx, y - ty)
        ctx.lineTo(x, y)
        ctx.stroke()
        stamp(ctx, glowSprite(p.glow), x, y, s * 1.6, s * 1.6)
        stamp(ctx, glowSprite('white'), x, y, s * 0.6, s * 0.6)
      }
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }
}

/** Same "random" 0..1 for the same number, so lightning holds still between jumps. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** A jagged bolt with branches: a wide faint glow, a coloured body and a white-hot core. */
function lightning(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, seed: number, branches: number, wild = 0.22) {
  let pts = [{ x: x0, y: y0 }, { x: x1, y: y1 }]
  let off = Math.hypot(x1 - x0, y1 - y0) * wild
  for (let d = 0; d < 5; d++) {
    const next = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const o = (noise(seed + d * 31 + i * 7.3) - 0.5) * 2 * off
      next.push({ x: (a.x + b.x) / 2 - ((b.y - a.y) / l) * o, y: (a.y + b.y) / 2 + ((b.x - a.x) / l) * o }, b)
    }
    pts = next
    off *= 0.52
  }
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const p of pts) ctx.lineTo(p.x, p.y)
  for (const [k, style] of [[7, 'rgba(70,110,255,.16)'], [3.2, 'rgba(110,160,255,.4)'], [1, 'rgba(240,247,255,1)']] as const) {
    ctx.lineWidth = Math.max(0.8, width * k)
    ctx.strokeStyle = style
    ctx.stroke()
  }
  for (let i = 0; i < branches; i++) {
    const p = pts[Math.floor(8 + noise(seed + i * 17) * 16)]
    const a = Math.atan2(y1 - y0, x1 - x0) + (noise(seed + i * 23) - 0.5) * 2.4
    const l = Math.hypot(x1 - x0, y1 - y0) * (0.25 + noise(seed + i * 5) * 0.3)
    lightning(ctx, p.x, p.y, p.x + Math.cos(a) * l, p.y + Math.sin(a) * l, width * 0.5, seed + 100 + i, 0, wild)
  }
}

/** A heart seen from an angle: `turn` counts whole spins. */
function stampSpin(ctx: Ctx, color: number, turn: number, x: number, y: number, size: number, rot = 0) {
  const sheet = art(color ? 'spin1' : 'spin0')
  if (!sheet || size <= 0) return
  const cell = sheet.width / 4
  const f = Math.floor((((turn * 2) % 1) + 1) * 16) % 16
  ctx.save()
  ctx.translate(x, y)
  if (rot) ctx.rotate(rot)
  ctx.drawImage(sheet, (f % 4) * cell, Math.floor(f / 4) * cell, cell, cell, -size / 2, -size / 2, size, size)
  ctx.restore()
}

/** Draw a picture centred on (x, y) at w×h, rotated. A negative width mirrors it. */
function stamp(ctx: Ctx, pic: Art, x: number, y: number, w: number, h: number, rot = 0) {
  if (!w || h <= 0) return
  if (!rot && w > 0) return ctx.drawImage(pic, x - w / 2, y - h / 2, w, h)
  ctx.save()
  ctx.translate(x, y)
  if (rot) ctx.rotate(rot)
  if (w < 0) ctx.scale(-1, 1)
  const aw = Math.abs(w)
  ctx.drawImage(pic, -aw / 2, -h / 2, aw, h)
  ctx.restore()
}
