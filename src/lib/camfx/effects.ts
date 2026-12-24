// What the secret camera moves draw: hearts, sparkles, confetti, lightning, snow, a rain
// cloud and a Santa hat and beard that sit on your face. Positions are 0..1 in the camera
// image, so the same scene renders on the preview overlay and at full photo size.
// The artwork itself is painted once in sprites.ts; here it's only stamped and moved.
import type { Gesture, Pt } from './gestures'
import { BEARD, beardSprite, boltSprite, cloudSprite, flakeSprite, HAT, hatSprite, HEART_HUES, heartSprite, snowDotSprite, sparkleSprite, SPARKLE_TINTS } from './sprites'

type Ctx = CanvasRenderingContext2D

export interface Face {
  /** 478 face mesh points, 0..1, already mirrored like the preview. */
  pts: Pt[]
  /** 0..1 how puckered the lips are. */
  pucker: number
  /** 0..1 how open the jaw is. */
  jaw: number
}

type Kind = 'heart' | 'sparkle' | 'confetti' | 'bolt' | 'snow' | 'flake' | 'drop'
interface Particle {
  kind: Kind
  x: number
  y: number
  /** velocity, in "u" (the image's shorter side) per second */
  vx: number
  vy: number
  /** gravity, u/s² */
  g: number
  size: number
  born: number
  life: number
  rot: number
  vr: number
  variant: number
  seed: number
}

interface Held {
  x: number
  y: number
  size: number
  born: number
  released?: number
}

const CONFETTI: [string, string][] = [
  ['#ff3b30', '#b3241c'], ['#ffcc00', '#c79a00'], ['#34c759', '#1f8a3c'], ['#0a84ff', '#0659b3'],
  ['#af52de', '#7a2fa3'], ['#ff9f0a', '#c27200'], ['#ff2d55', '#b0173a'], ['#f5d76e', '#b8952c'], ['#e8ecf0', '#aab3bd'],
]
const MAX_PARTICLES = 500

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const randInt = (n: number) => Math.floor(Math.random() * n)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Springy 0 -> 1 with a little overshoot. */
export const popIn = (t: number) => {
  t = clamp01(t)
  const c = 2.2
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

export class Effects {
  particles: Particle[] = []
  big = new Map<'heart' | 'fingerHeart' | 'thumbsDown', Held>()
  faces: Face[] = []
  santaSince: number | null = null
  snowUntil = 0
  private last = 0
  private lastEmit = new Map<string, number>()
  private wink = { frames: 0, cool: 0 }
  private kiss = { frames: 0, since: 0 }
  /** The mouth's usual width (relative to the face), learnt while you're not kissing. */
  private mouthRest = 0

  private every(key: string, ms: number, now: number) {
    const t = this.lastEmit.get(key) ?? 0
    if (now - t < ms) return false
    this.lastEmit.set(key, now)
    return true
  }

  private add(p: Partial<Particle> & Pick<Particle, 'kind' | 'x' | 'y'>, now: number) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift()
    this.particles.push({ vx: 0, vy: 0, g: 0, size: 0.04, born: now, life: 1200, rot: 0, vr: 0, variant: 0, seed: Math.random(), ...p })
  }

  // ---- hands -------------------------------------------------------------
  onGestures(started: Gesture[], held: Gesture[], now: number) {
    for (const g of started) {
      if (g.kind === 'thumbsUp') this.confetti(g.x, g.y, g.size, now)
      if (g.kind === 'heart' || g.kind === 'fingerHeart' || g.kind === 'thumbsDown') {
        this.big.set(g.kind, { x: g.x, y: g.y, size: g.size, born: now })
        if (g.kind !== 'thumbsDown') this.burst(g.x, g.y, g.size, now, g.kind === 'heart' ? 14 : 7)
      }
    }
    const heldKinds = new Set(held.map((g) => g.kind))
    for (const [k, h] of this.big) if (!heldKinds.has(k) && !h.released) h.released = now
    for (const g of held) {
      const s = g.size
      if (g.kind === 'heart' || g.kind === 'fingerHeart' || g.kind === 'thumbsDown') {
        const h = this.big.get(g.kind)
        if (h) {
          h.x += (g.x - h.x) * 0.5
          h.y += (g.y - h.y) * 0.5
          h.size += (g.size - h.size) * 0.3
          h.released = undefined
        }
      }
      if ((g.kind === 'heart' || g.kind === 'fingerHeart') && this.every(g.kind, g.kind === 'heart' ? 170 : 320, now))
        this.add({ kind: 'heart', x: g.x + rand(-0.35, 0.35) * s, y: g.y - (g.kind === 'fingerHeart' ? s * 0.9 : s * 0.2), vx: rand(-0.12, 0.12), vy: rand(-0.42, -0.22), size: rand(0.035, 0.07), life: 1800, variant: randInt(HEART_HUES.length), vr: rand(-0.8, 0.8) }, now)
      if (g.kind === 'thumbsDown' && this.every('rain', 45, now)) {
        const c = this.big.get('thumbsDown')
        if (c) this.add({ kind: 'drop', x: c.x + rand(-0.55, 0.55) * c.size, y: c.y - c.size * 1.45, vy: rand(0.9, 1.2), size: rand(0.018, 0.03), life: 600 }, now)
      }
      if (g.kind === 'peace' && this.every('peace', 70, now))
        this.add({ kind: 'sparkle', x: g.x + rand(-0.55, 0.55) * s, y: g.y + rand(-0.6, 0.3) * s, vx: rand(-0.05, 0.05), vy: rand(-0.1, -0.02), size: rand(0.04, 0.09), life: rand(600, 950), variant: randInt(SPARKLE_TINTS.length), vr: rand(-1.5, 1.5) }, now)
      if (g.kind === 'rock' && this.every('rock', 120, now))
        this.add({ kind: 'bolt', x: g.x + rand(-0.45, 0.45) * s, y: g.y - rand(0.4, 0.9) * s, size: rand(0.12, 0.2), life: 230, rot: rand(-0.45, 0.45), variant: randInt(3) }, now)
    }
  }

  private confetti(x: number, y: number, s: number, now: number) {
    for (let i = 0; i < 110; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05)
      const v = rand(0.5, 1.4)
      this.add({ kind: 'confetti', x: x + rand(-0.2, 0.2) * s, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1.1, size: rand(0.012, 0.024), life: rand(1800, 2800), rot: rand(0, 6), vr: rand(-9, 9), variant: randInt(CONFETTI.length) * 4 + randInt(4) }, now)
    }
    for (let i = 0; i < 6; i++)
      this.add({ kind: 'sparkle', x: x + rand(-0.6, 0.6) * s, y: y + rand(-0.6, 0.2) * s, size: rand(0.05, 0.09), life: 700, variant: 1, vr: rand(-2, 2) }, now + i * 60)
  }

  private burst(x: number, y: number, s: number, now: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2)
      const v = rand(0.25, 0.55)
      const sparkle = i % 2 === 1
      this.add({ kind: sparkle ? 'sparkle' : 'heart', x: x + Math.cos(a) * s * 0.35, y: y + Math.sin(a) * s * 0.35, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.1, size: sparkle ? rand(0.05, 0.08) : rand(0.03, 0.05), life: 850, variant: sparkle ? randInt(SPARKLE_TINTS.length) : randInt(HEART_HUES.length), vr: rand(-2, 2) }, now)
    }
  }

  // ---- faces -------------------------------------------------------------
  /** Raw faces from the tracker (a few times a second up to ~30). Drawing eases toward them. */
  onFaces(faces: Face[], now: number) {
    this.target = faces
    if (this.faces.length !== faces.length) this.faces = faces.map((f) => ({ ...f, pts: f.pts.map((p) => ({ ...p })) }))
    const f = faces[0]
    if (!f) {
      this.wink.frames = 0
      this.kiss.frames = 0
      return
    }
    const p = f.pts
    const fw = dist(p[234], p[454]) || 1e-6
    // ---- wink: one eye shut, the other clearly open
    const open = (top: number, bot: number, a: number, b: number) => dist(p[top], p[bot]) / (dist(p[a], p[b]) || 1)
    const e1 = open(159, 145, 33, 133)
    const e2 = open(386, 374, 362, 263)
    const winking = Math.min(e1, e2) < 0.4 * Math.max(e1, e2) && Math.max(e1, e2) > 0.22
    this.wink.frames = winking ? this.wink.frames + 1 : 0
    if (this.wink.frames === 3 && now > this.wink.cool) {
      this.wink.cool = now + 1200
      const eye = e1 < e2 ? [33, 133] : [362, 263]
      const ex = (p[eye[0]].x + p[eye[1]].x) / 2
      const ey = (p[eye[0]].y + p[eye[1]].y) / 2
      const out = ex < p[1].x ? -1 : 1
      this.add({ kind: 'sparkle', x: ex + out * fw * 0.3, y: ey - fw * 0.12, size: 0.11, life: 950, vr: 1.2 }, now)
      this.add({ kind: 'sparkle', x: ex + out * fw * 0.46, y: ey - fw * 0.32, size: 0.055, life: 750, variant: 1, vr: -2 }, now + 140)
    }
    // ---- kiss: lips puckered AND pushed together narrower than usual, mouth closed,
    // held for a moment. Talking or a resting face doesn't count.
    const mouthW = dist(p[61], p[291]) / fw
    const puckered = f.pucker > 0.55 && f.jaw < 0.18 && this.mouthRest > 0 && mouthW < this.mouthRest * 0.82
    if (!puckered && f.pucker < 0.3) this.mouthRest = this.mouthRest ? this.mouthRest * 0.95 + mouthW * 0.05 : mouthW
    if (puckered) {
      if (!this.kiss.frames) this.kiss.since = now
      this.kiss.frames++
    } else this.kiss.frames = 0
    if (this.kiss.frames && now - this.kiss.since > 300 && this.every('kiss', 230, now)) {
      const lx = (p[13].x + p[14].x) / 2
      const ly = (p[13].y + p[14].y) / 2
      this.add({ kind: 'heart', x: lx, y: ly, vx: rand(0.1, 0.32) * (Math.random() < 0.5 ? -1 : 1), vy: rand(-0.35, -0.18), size: rand(0.04, 0.07), life: 1600, variant: randInt(HEART_HUES.length), vr: rand(-1, 1) }, now)
    }
  }
  private target: Face[] = []

  /** "Ho ho ho!" Santa hat and beard on every face, and snow. */
  santa(now: number) {
    if (this.santaSince === null) this.santaSince = now
    this.snowUntil = now + 7000
    for (const f of this.target) {
      const t = f.pts[10]
      for (let i = 0; i < 18; i++)
        this.add({ kind: i % 3 ? 'snow' : 'flake', x: t.x + rand(-0.12, 0.12), y: t.y + rand(-0.12, 0.05), vx: rand(-0.35, 0.35), vy: rand(-0.45, 0.05), g: 0.5, size: rand(0.012, 0.03), life: 1300, vr: rand(-2, 2) }, now)
      for (let i = 0; i < 5; i++) this.add({ kind: 'sparkle', x: t.x + rand(-0.15, 0.15), y: t.y + rand(-0.15, 0.1), size: rand(0.05, 0.09), life: 800, vr: rand(-2, 2) }, now + i * 50)
    }
  }

  // ---- time --------------------------------------------------------------
  update(now: number, aspect: number) {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0
    this.last = now
    // Ease the drawn faces toward the tracked ones, so the hat glides instead of jumping.
    const k = 1 - Math.pow(0.0015, dt)
    for (let i = 0; i < this.target.length; i++) {
      const from = this.faces[i]
      const to = this.target[i]
      if (!from || !to) continue
      for (let j = 0; j < to.pts.length; j++) {
        from.pts[j].x += (to.pts[j].x - from.pts[j].x) * k
        from.pts[j].y += (to.pts[j].y - from.pts[j].y) * k
      }
    }
    const kx = aspect >= 1 ? 1 / aspect : 1
    const ky = aspect >= 1 ? 1 : aspect
    if (now < this.snowUntil && this.every('snowfall', 45, now)) {
      const big = Math.random() < 0.18
      this.add({ kind: big ? 'flake' : 'snow', x: rand(0, 1), y: -0.03, vx: rand(-0.04, 0.04), vy: rand(0.1, 0.24), size: big ? rand(0.025, 0.04) : rand(0.008, 0.02), life: 7000, vr: rand(-1, 1) }, now)
    }
    for (const p of this.particles) {
      p.vy += p.g * dt
      if (p.kind === 'confetti') {
        p.vx *= 1 - 1.6 * dt
        p.vy = Math.min(p.vy, 0.32)
        p.vx += Math.sin(now / 300 + p.seed * 10) * 0.15 * dt
      }
      p.x += p.vx * dt * kx
      p.y += p.vy * dt * ky
      p.rot += p.vr * dt
    }
    this.particles = this.particles.filter((p) => now - p.born < p.life && p.y < 1.15)
    for (const [key, h] of this.big) if (h.released && now - h.released > 380) this.big.delete(key)
  }

  // ---- drawing -----------------------------------------------------------
  draw(ctx: Ctx, w: number, h: number, now: number) {
    const u = Math.min(w, h)
    ctx.imageSmoothingQuality = 'high'
    if (this.santaSince !== null) {
      const pop = popIn((now - this.santaSince) / 450)
      for (const f of this.faces) drawSanta(ctx, w, h, f.pts, pop)
    }
    for (const [key, b] of this.big) {
      const appear = popIn((now - b.born) / 380)
      const gone = b.released ? 1 - clamp01((now - b.released) / 380) : 1
      ctx.globalAlpha = gone
      if (key === 'thumbsDown') {
        const cw = b.size * 3.2 * u * appear
        const sp = cloudSprite()
        const bob = Math.sin(now / 260) * b.size * 0.06 * u
        stamp(ctx, sp, b.x * w, b.y * h - b.size * 1.65 * u + bob, cw, (cw * sp.height) / sp.width, 0)
      } else {
        const beat = 1 + 0.06 * Math.sin((now - b.born) / 120)
        const grow = b.released ? 1 + (1 - gone) * 0.5 : 1
        const size = (key === 'heart' ? b.size * 1.55 : b.size * 1.1) * u * appear * beat * grow
        const y = key === 'fingerHeart' ? b.y * h - size * 0.55 : b.y * h
        stamp(ctx, heartSprite(0), b.x * w, y, size, size, 0)
      }
    }
    ctx.globalAlpha = 1
    for (const p of this.particles) {
      const age = (now - p.born) / p.life
      if (age < 0) continue
      const x = p.x * w
      const y = p.y * h
      const s = p.size * u
      ctx.globalAlpha = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1
      switch (p.kind) {
        case 'heart': {
          const hs = s * 1.4 * popIn(age * 5)
          stamp(ctx, heartSprite(p.variant), x + Math.sin(p.seed * 9 + age * 8) * s * 0.35, y, hs, hs, p.rot * 0.3)
          break
        }
        case 'sparkle': {
          const ss = s * 1.6 * Math.sin(Math.PI * Math.min(1, age * 1.15))
          if (ss > 0) stamp(ctx, sparkleSprite(p.variant), x, y, ss, ss, p.rot)
          break
        }
        case 'bolt': {
          const flicker = age < 0.5 ? 1 : Math.random() < 0.5 ? 0.3 : 1
          ctx.globalAlpha *= flicker
          stamp(ctx, boltSprite(p.variant), x, y + s, s * 0.5, s, p.rot)
          break
        }
        case 'confetti': {
          const [light, dark] = CONFETTI[Math.floor(p.variant / 4) % CONFETTI.length]
          const shape = p.variant % 4
          const flip = Math.cos(p.rot * 1.7 + p.seed * 6)
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(p.rot)
          ctx.scale(1, Math.max(0.08, Math.abs(flip)))
          ctx.fillStyle = flip > 0 ? light : dark
          if (shape === 0) ctx.fillRect(-s / 2, -s * 0.28, s, s * 0.56)
          else if (shape === 1) {
            ctx.beginPath()
            ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2)
            ctx.fill()
          } else if (shape === 2) {
            // curly ribbon
            ctx.strokeStyle = ctx.fillStyle
            ctx.lineWidth = s * 0.18
            ctx.lineCap = 'round'
            ctx.beginPath()
            for (let i = 0; i <= 8; i++) ctx.lineTo(-s + (i / 8) * s * 2, Math.sin(i * 1.3 + p.seed * 5) * s * 0.3)
            ctx.stroke()
          } else {
            // little star
            ctx.beginPath()
            for (let i = 0; i < 10; i++) {
              const r = i % 2 ? s * 0.22 : s * 0.5
              ctx.lineTo(Math.cos((i / 10) * Math.PI * 2) * r, Math.sin((i / 10) * Math.PI * 2) * r)
            }
            ctx.fill()
          }
          // a glint on the shiny side
          if (flip > 0.85) {
            ctx.fillStyle = 'rgba(255,255,255,.55)'
            ctx.fillRect(-s * 0.4, -s * 0.2, s * 0.25, s * 0.4)
          }
          ctx.restore()
          break
        }
        case 'snow': {
          const sx = x + Math.sin(p.seed * 20 + now / 400) * s
          stamp(ctx, snowDotSprite(), sx, y, s * 1.6, s * 1.6, 0)
          break
        }
        case 'flake': {
          const sx = x + Math.sin(p.seed * 20 + now / 500) * s
          stamp(ctx, flakeSprite(), sx, y, s * 2, s * 2, p.rot)
          break
        }
        case 'drop': {
          ctx.strokeStyle = 'rgba(160,200,255,.85)'
          ctx.lineWidth = Math.max(1.2, s * 0.12)
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x - s * 0.15, y + s)
          ctx.stroke()
          break
        }
      }
    }
    ctx.globalAlpha = 1
  }
}

/** Draw a sprite centred on (x, y) at w×h, rotated. */
function stamp(ctx: Ctx, sp: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, rot: number) {
  if (w <= 0 || h <= 0) return
  if (!rot) return ctx.drawImage(sp, x - w / 2, y - h / 2, w, h)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.drawImage(sp, -w / 2, -h / 2, w, h)
  ctx.restore()
}

/** Hat on the forehead and a beard from the lip to below the chin, following tilt, size and jaw. */
export function drawSanta(ctx: Ctx, w: number, h: number, pts: Pt[], pop: number) {
  const P = (i: number) => ({ x: pts[i].x * w, y: pts[i].y * h })
  const L = P(234)
  const R = P(454)
  const fw = Math.hypot(R.x - L.x, R.y - L.y)
  if (fw < 4 || pop <= 0) return
  const [a, b] = L.x < R.x ? [L, R] : [R, L]
  const ang = Math.atan2(b.y - a.y, b.x - a.x)
  const cos = Math.cos(-ang)
  const sin = Math.sin(-ang)

  // Beard: width from the face, height from upper lip to chin (so it opens with your mouth).
  const M = { x: (P(61).x + P(291).x) / 2, y: (P(61).y + P(291).y) / 2 }
  const local = (p: { x: number; y: number }) => ({ x: (p.x - M.x) * cos - (p.y - M.y) * sin, y: (p.x - M.x) * sin + (p.y - M.y) * cos })
  const lip = local(P(0))
  const chin = local(P(152))
  const bs = beardSprite()
  const sx = (fw * BEARD.faceWidths) / BEARD.w
  const sy = Math.max(sx * 0.7, (chin.y - lip.y) / (BEARD.chinY - BEARD.lipY))
  ctx.save()
  ctx.translate(M.x, M.y)
  ctx.rotate(ang)
  ctx.translate(lip.x, lip.y)
  ctx.scale(sx * pop, sy * pop)
  ctx.drawImage(bs, -BEARD.mouthX, -BEARD.lipY)
  ctx.restore()

  // Hat
  const top = P(10)
  const hs = hatSprite()
  const k = (fw * HAT.faceWidths) / HAT.w
  const up = { x: Math.sin(ang), y: -Math.cos(ang) }
  ctx.save()
  ctx.translate(top.x + up.x * fw * 0.06, top.y + up.y * fw * 0.06)
  ctx.rotate(ang)
  ctx.scale(k * pop, k * pop)
  ctx.drawImage(hs, -HAT.anchorX, -HAT.anchorY)
  ctx.restore()
}
