// What the secret camera moves draw: hearts, sparkles, confetti, lightning, snow and a Santa
// hat and beard that sit on your face. Everything here is plain canvas drawing, positioned
// in 0..1 image coordinates so the same scene renders at preview size and full photo size.
import type { Gesture, Pt } from './gestures'

export interface Face {
  /** 478 face mesh points, 0..1, already mirrored like the preview. */
  pts: Pt[]
  /** 0..1 how puckered the lips are (blowing a kiss). */
  pucker: number
}

type Kind = 'heart' | 'sparkle' | 'confetti' | 'bolt' | 'snow'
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
  color: string
  seed: number
}

interface Held {
  x: number
  y: number
  size: number
  born: number
  released?: number
}

const CONFETTI = ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#af52de', '#ff9f0a', '#ff2d55']
const HEARTS = ['#ff2d55', '#ff3b6b', '#ff6b8b', '#e8174a']
const MAX_PARTICLES = 400

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Springy 0 -> 1 with a little overshoot. */
export const popIn = (t: number) => {
  t = clamp01(t)
  const c = 2.2
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}

export class Effects {
  particles: Particle[] = []
  big = new Map<'heart' | 'fingerHeart', Held>()
  faces: Face[] = []
  santaSince: number | null = null
  snowUntil = 0
  private last = 0
  private lastEmit = new Map<string, number>()
  private wink = { frames: 0, cool: 0 }
  private kiss = { frames: 0 }

  private every(key: string, ms: number, now: number) {
    const t = this.lastEmit.get(key) ?? 0
    if (now - t < ms) return false
    this.lastEmit.set(key, now)
    return true
  }

  private add(p: Partial<Particle> & Pick<Particle, 'kind' | 'x' | 'y'>, now: number) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift()
    this.particles.push({ vx: 0, vy: 0, g: 0, size: 0.04, born: now, life: 1200, rot: 0, vr: 0, color: '#fff', seed: Math.random(), ...p })
  }

  // ---- hands -------------------------------------------------------------
  onGestures(started: Gesture[], held: Gesture[], now: number) {
    for (const g of started) {
      if (g.kind === 'thumbsUp') this.confetti(g.x, g.y, g.size, now)
      if (g.kind === 'heart' || g.kind === 'fingerHeart') {
        this.big.set(g.kind, { x: g.x, y: g.y, size: g.size, born: now })
        this.burst(g.x, g.y, g.size, now, g.kind === 'heart' ? 10 : 5)
      }
    }
    const heldKinds = new Set(held.map((g) => g.kind))
    for (const [k, h] of this.big) if (!heldKinds.has(k) && !h.released) h.released = now
    for (const g of held) {
      const s = g.size
      if (g.kind === 'heart' || g.kind === 'fingerHeart') {
        const h = this.big.get(g.kind)
        if (h) {
          // Follow the hands, smoothly.
          h.x += (g.x - h.x) * 0.5
          h.y += (g.y - h.y) * 0.5
          h.size += (g.size - h.size) * 0.3
          h.released = undefined
        }
        if (this.every(g.kind, g.kind === 'heart' ? 220 : 380, now))
          this.add({ kind: 'heart', x: g.x + rand(-0.3, 0.3) * s, y: g.y - (g.kind === 'fingerHeart' ? s * 0.7 : 0), vx: rand(-0.12, 0.12), vy: rand(-0.45, -0.25), size: rand(0.03, 0.06), life: 1600, color: pick(HEARTS), vr: rand(-1, 1) }, now)
      }
      if (g.kind === 'peace' && this.every('peace', 90, now))
        this.add({ kind: 'sparkle', x: g.x + rand(-0.5, 0.5) * s, y: g.y + rand(-0.5, 0.3) * s, vx: rand(-0.05, 0.05), vy: rand(-0.12, -0.02), size: rand(0.025, 0.05), life: 750, color: pick(['#fff', '#fff6c2', '#ffe066', '#c7f0ff']), vr: rand(-2, 2) }, now)
      if (g.kind === 'rock' && this.every('rock', 110, now))
        this.add({ kind: 'bolt', x: g.x + rand(-0.4, 0.4) * s, y: g.y - rand(0.1, 0.5) * s, size: rand(0.05, 0.09), life: 260, rot: rand(-0.5, 0.5), color: pick(['#fff36b', '#b9f3ff', '#ffffff']) }, now)
    }
  }

  private confetti(x: number, y: number, s: number, now: number) {
    for (let i = 0; i < 70; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05)
      const v = rand(0.5, 1.3)
      this.add({ kind: 'confetti', x: x + rand(-0.2, 0.2) * s, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1.1, size: rand(0.012, 0.022), life: rand(1600, 2400), rot: rand(0, 6), vr: rand(-10, 10), color: pick(CONFETTI) }, now)
    }
  }

  private burst(x: number, y: number, s: number, now: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2)
      const v = rand(0.25, 0.5)
      this.add({ kind: i % 2 ? 'sparkle' : 'heart', x: x + Math.cos(a) * s * 0.3, y: y + Math.sin(a) * s * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.1, size: rand(0.025, 0.045), life: 800, color: i % 2 ? '#fff' : pick(HEARTS), vr: rand(-2, 2) }, now)
    }
  }

  // ---- faces -------------------------------------------------------------
  onFaces(faces: Face[], now: number) {
    this.faces = faces
    const f = faces[0]
    if (!f) {
      this.wink.frames = 0
      this.kiss.frames = 0
      return
    }
    const p = f.pts
    // Eye openness = lid gap / eye width, for each eye.
    const open = (top: number, bot: number, a: number, b: number) => Math.hypot(p[top].x - p[bot].x, p[top].y - p[bot].y) / (Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y) || 1)
    const e1 = open(159, 145, 33, 133)
    const e2 = open(386, 374, 362, 263)
    const winking = Math.min(e1, e2) < 0.45 * Math.max(e1, e2) && Math.max(e1, e2) > 0.2
    this.wink.frames = winking ? this.wink.frames + 1 : 0
    if (this.wink.frames === 3 && now > this.wink.cool) {
      this.wink.cool = now + 1200
      const eye = e1 < e2 ? [33, 133] : [362, 263]
      const ex = (p[eye[0]].x + p[eye[1]].x) / 2
      const ey = (p[eye[0]].y + p[eye[1]].y) / 2
      const w = Math.hypot(p[234].x - p[454].x, p[234].y - p[454].y)
      const out = ex < p[1].x ? -1 : 1
      this.add({ kind: 'sparkle', x: ex + out * w * 0.28, y: ey - w * 0.12, size: 0.07, life: 900, color: '#fff', vr: 1.5 }, now)
      this.add({ kind: 'sparkle', x: ex + out * w * 0.42, y: ey - w * 0.3, size: 0.035, life: 700, color: '#ffe066', vr: -2 }, now + 120)
    }
    // Blowing a kiss: lips puckered and pushed out.
    this.kiss.frames = f.pucker > 0.6 ? this.kiss.frames + 1 : 0
    if (this.kiss.frames >= 2 && this.every('kiss', 260, now)) {
      const lx = (p[13].x + p[14].x) / 2
      const ly = (p[13].y + p[14].y) / 2
      this.add({ kind: 'heart', x: lx, y: ly, vx: rand(0.1, 0.3) * (Math.random() < 0.5 ? -1 : 1), vy: rand(-0.35, -0.2), size: rand(0.035, 0.06), life: 1500, color: pick(HEARTS), vr: rand(-1, 1) }, now)
    }
  }

  /** "Ho ho ho!" Santa hat and beard on every face, and a little snow. */
  santa(now: number) {
    if (this.santaSince === null) this.santaSince = now
    this.snowUntil = now + 6000
    for (const f of this.faces) {
      const t = f.pts[10]
      for (let i = 0; i < 14; i++) this.add({ kind: 'snow', x: t.x + rand(-0.15, 0.15), y: t.y + rand(-0.15, 0.05), vx: rand(-0.3, 0.3), vy: rand(-0.4, 0.1), g: 0.5, size: rand(0.01, 0.022), life: 1100 }, now)
    }
  }

  // ---- time --------------------------------------------------------------
  update(now: number, aspect: number) {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0
    this.last = now
    // u is the shorter side: convert u/s into 0..1 steps on each axis.
    const kx = aspect >= 1 ? 1 / aspect : 1
    const ky = aspect >= 1 ? 1 : aspect
    if (now < this.snowUntil && this.every('snow', 70, now))
      this.add({ kind: 'snow', x: rand(0, 1), y: -0.03, vx: rand(-0.04, 0.04), vy: rand(0.12, 0.25), size: rand(0.008, 0.02), life: 6000 }, now)
    for (const p of this.particles) {
      p.vy += p.g * dt
      if (p.kind === 'confetti') {
        p.vx *= 1 - 1.6 * dt
        p.vy = Math.min(p.vy, 0.35)
      }
      p.x += p.vx * dt * kx
      p.y += p.vy * dt * ky
      p.rot += p.vr * dt
    }
    this.particles = this.particles.filter((p) => now - p.born < p.life && p.y < 1.1)
    for (const [k, h] of this.big) if (h.released && now - h.released > 350) this.big.delete(k)
  }

  // ---- drawing -----------------------------------------------------------
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
    const u = Math.min(w, h)
    if (this.santaSince !== null) {
      const pop = popIn((now - this.santaSince) / 450)
      for (const f of this.faces) drawSanta(ctx, w, h, f.pts, pop)
    }
    for (const [k, b] of this.big) {
      const appear = popIn((now - b.born) / 380)
      const gone = b.released ? 1 - clamp01((now - b.released) / 350) : 1
      const beat = 1 + 0.06 * Math.sin((now - b.born) / 120)
      const size = (k === 'heart' ? b.size * 1.05 : b.size * 0.9) * Math.min(w, h) * appear * beat * (b.released ? 1 + (1 - gone) * 0.4 : 1)
      ctx.globalAlpha = gone
      const y = k === 'fingerHeart' ? b.y * h - size * 0.9 : b.y * h
      drawHeart(ctx, b.x * w, y, size, '#ff2d55', true)
      ctx.globalAlpha = 1
    }
    for (const p of this.particles) {
      const age = (now - p.born) / p.life
      if (age < 0) continue
      const x = p.x * w
      const y = p.y * h
      const s = p.size * u
      ctx.globalAlpha = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1
      if (p.kind === 'heart') drawHeart(ctx, x + Math.sin(p.seed * 9 + age * 8) * s * 0.3, y, s * popIn(age * 5), p.color, false, p.rot * 0.3)
      else if (p.kind === 'sparkle') drawSparkle(ctx, x, y, s * Math.sin(Math.PI * Math.min(1, age * 1.2)), p.color, p.rot)
      else if (p.kind === 'confetti') {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(p.rot)
        ctx.scale(1, Math.cos(p.rot * 1.7 + p.seed * 6))
        ctx.fillStyle = p.color
        ctx.fillRect(-s / 2, -s * 0.3, s, s * 0.6)
        ctx.restore()
      } else if (p.kind === 'bolt') drawBolt(ctx, x, y, s, p.color, p.rot, p.seed)
      else if (p.kind === 'snow') {
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(x + Math.sin(p.seed * 20 + now / 400) * s, y, s / 2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
  }
}

export function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string, glossy: boolean, rot = 0) {
  if (size <= 0) return
  const s = size / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.beginPath()
  ctx.moveTo(0, s * 0.85)
  ctx.bezierCurveTo(-s * 1.55, -s * 0.15, -s * 0.75, -s * 1.25, 0, -s * 0.5)
  ctx.bezierCurveTo(s * 0.75, -s * 1.25, s * 1.55, -s * 0.15, 0, s * 0.85)
  ctx.closePath()
  if (glossy) {
    const g = ctx.createRadialGradient(-s * 0.35, -s * 0.45, s * 0.1, 0, 0, s * 1.3)
    g.addColorStop(0, '#ff8aa5')
    g.addColorStop(0.55, color)
    g.addColorStop(1, '#b8002e')
    ctx.fillStyle = g
    ctx.shadowColor = 'rgba(255, 45, 85, .7)'
    ctx.shadowBlur = s * 0.6
    ctx.fill()
    ctx.shadowBlur = 0
    // shine
    ctx.fillStyle = 'rgba(255,255,255,.55)'
    ctx.beginPath()
    ctx.ellipse(-s * 0.48, -s * 0.48, s * 0.22, s * 0.12, -0.7, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = color
    ctx.fill()
  }
  ctx.restore()
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, rot: number) {
  if (s <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.fillStyle = color
  ctx.shadowColor = color
  ctx.shadowBlur = s * 0.8
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? s * 0.16 : s * 0.5
    const a = (i / 8) * Math.PI * 2
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawBolt(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, rot: number, seed: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.5, s * 0.08)
  ctx.lineJoin = 'round'
  ctx.shadowColor = '#7fdcff'
  ctx.shadowBlur = s * 0.4
  ctx.beginPath()
  ctx.moveTo(0, -s / 2)
  for (let i = 1; i <= 4; i++) ctx.lineTo(((i % 2 ? 1 : -1) * s * 0.18) * (0.6 + ((seed * 7 * i) % 0.8)), -s / 2 + (s * i) / 4)
  ctx.stroke()
  ctx.restore()
}

// ---- Santa ---------------------------------------------------------------
function fluff(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.7, '#f4f6f8')
  g.addColorStop(1, '#d9e0e6')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/** Hat on the forehead and a beard around the jaw, following the head's tilt and size. */
export function drawSanta(ctx: CanvasRenderingContext2D, w: number, h: number, pts: Pt[], pop: number) {
  const P = (i: number) => ({ x: pts[i].x * w, y: pts[i].y * h })
  const L = P(234)
  const R = P(454)
  const fw = Math.hypot(R.x - L.x, R.y - L.y)
  if (fw < 4 || pop <= 0) return
  // After mirroring, "234" may be on the right; always tilt from the screen-left side.
  const [a, b] = L.x < R.x ? [L, R] : [R, L]
  const ang = Math.atan2(b.y - a.y, b.x - a.x)
  const cos = Math.cos(-ang)
  const sin = Math.sin(-ang)

  // ---- beard (drawn first so the hat brim sits on top of the hair line) ----
  const M = { x: (P(61).x + P(291).x) / 2, y: (P(61).y + P(291).y) / 2 }
  const local = (p: { x: number; y: number }) => ({ x: (p.x - M.x) * cos - (p.y - M.y) * sin, y: (p.x - M.x) * sin + (p.y - M.y) * cos })
  const chin = local(P(152))
  const lowLip = local(P(17))
  const upLip = local(P(0))
  const mouthHalf = Math.abs(local(P(291)).x - local(P(61)).x) / 2
  const hw = fw * 0.52
  const bottom = chin.y + fw * 0.32
  ctx.save()
  ctx.translate(M.x, M.y)
  ctx.rotate(ang)
  ctx.scale(pop, pop)
  ctx.beginPath()
  const N = 24
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI
    const x = -Math.cos(t) * hw
    const y = Math.sin(t) * bottom - fw * 0.18 * (1 - Math.sin(t))
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  // Up the right cheek, then under the lower lip so the mouth shows, and back.
  ctx.lineTo(mouthHalf + fw * 0.07, upLip.y)
  ctx.quadraticCurveTo(0, lowLip.y + fw * 0.12, -(mouthHalf + fw * 0.07), upLip.y)
  ctx.closePath()
  const bg = ctx.createLinearGradient(0, -fw * 0.2, 0, bottom)
  bg.addColorStop(0, '#ffffff')
  bg.addColorStop(1, '#dfe5ea')
  ctx.fillStyle = bg
  ctx.fill()
  // Curly edge
  for (let i = 0; i <= 14; i++) {
    const t = (i / 14) * Math.PI
    fluff(ctx, -Math.cos(t) * hw * 0.98, Math.sin(t) * bottom * 0.97 - fw * 0.18 * (1 - Math.sin(t)), fw * (0.075 + 0.03 * Math.sin(t)))
  }
  // Moustache: two curled lobes under the nose.
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(side * fw * 0.13, upLip.y - fw * 0.015)
    ctx.rotate(side * 0.28)
    const mg = ctx.createRadialGradient(0, -fw * 0.03, fw * 0.01, 0, 0, fw * 0.17)
    mg.addColorStop(0, '#ffffff')
    mg.addColorStop(1, '#dde3e8')
    ctx.fillStyle = mg
    ctx.beginPath()
    ctx.ellipse(0, 0, fw * 0.17, fw * 0.075, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(side * fw * 0.17, -fw * 0.03, fw * 0.045, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()

  // ---- hat ----
  const top = P(10)
  const up = { x: Math.sin(ang), y: -Math.cos(ang) }
  ctx.save()
  ctx.translate(top.x + up.x * fw * 0.04, top.y + up.y * fw * 0.04)
  ctx.rotate(ang)
  ctx.scale(pop, pop)
  const tip = { x: fw * 0.78, y: -fw * 0.5 }
  ctx.beginPath()
  ctx.moveTo(-fw * 0.62, 0)
  ctx.bezierCurveTo(-fw * 0.55, -fw * 0.75, -fw * 0.05, -fw * 1.15, fw * 0.3, -fw * 1.02)
  ctx.quadraticCurveTo(fw * 0.62, -fw * 0.92, tip.x, tip.y)
  ctx.quadraticCurveTo(fw * 0.5, -fw * 0.72, fw * 0.3, -fw * 0.62)
  ctx.quadraticCurveTo(fw * 0.5, -fw * 0.3, fw * 0.62, 0)
  ctx.closePath()
  const hg = ctx.createLinearGradient(-fw * 0.6, -fw, fw * 0.6, 0)
  hg.addColorStop(0, '#ff4d4d')
  hg.addColorStop(0.5, '#e0161f')
  hg.addColorStop(1, '#9e0b12')
  ctx.fillStyle = hg
  ctx.shadowColor = 'rgba(0,0,0,.25)'
  ctx.shadowBlur = fw * 0.06
  ctx.fill()
  ctx.shadowBlur = 0
  // Fold shading
  ctx.strokeStyle = 'rgba(0,0,0,.18)'
  ctx.lineWidth = fw * 0.025
  ctx.beginPath()
  ctx.moveTo(fw * 0.3, -fw * 0.62)
  ctx.quadraticCurveTo(fw * 0.15, -fw * 0.3, fw * 0.2, -fw * 0.05)
  ctx.stroke()
  // Fur brim
  const bw = fw * 0.72
  ctx.fillStyle = '#f4f6f8'
  ctx.beginPath()
  ctx.roundRect(-bw, -fw * 0.17, bw * 2, fw * 0.27, fw * 0.13)
  ctx.fill()
  for (let i = 0; i <= 10; i++) fluff(ctx, -bw + fw * 0.1 + (i / 10) * (bw * 2 - fw * 0.2), -fw * 0.03 + ((i % 2) - 0.5) * fw * 0.04, fw * 0.105)
  // Pom-pom
  fluff(ctx, tip.x, tip.y, fw * 0.15)
  ctx.restore()
}
