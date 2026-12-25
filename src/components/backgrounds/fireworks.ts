// Fireworks worked out from their age instead of stored per spark: every spark in
// a shell shares one color and brightness, so a whole burst is a few strokes.

export type ShellKind = 'peony' | 'willow' | 'ring' | 'palm' | 'crackle'

export interface Shell {
  x: number
  y: number
  /** Where the rocket leaves from. */
  fromX: number
  fromY: number
  /** Seconds since launch; bursts at `rise`. */
  t: number
  rise: number
  life: number
  kind: ShellKind
  color: string
  core: string
  size: number
  vx: Float32Array
  vy: Float32Array
  /** The inner burst, a different color. */
  inner: number
}

const PALETTE: [string, string][] = [
  ['#ffb52e', '#ffe9a6'], ['#ff2f6e', '#ffc46b'], ['#3d8bff', '#9fe0ff'], ['#a04dff', '#ff9be8'],
  ['#1fe0a4', '#d8ff9e'], ['#ff6424', '#ffd75e'], ['#ffd99a', '#ffae33'],
]
const KINDS: ShellKind[] = ['peony', 'peony', 'willow', 'willow', 'ring', 'palm', 'crackle']
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

export function makeShell(x: number, y: number, fromY: number, size: number, opts: { kind?: ShellKind; rise?: number; color?: [string, string] } = {}): Shell {
  const kind = opts.kind ?? pick(KINDS)
  const [color, core] = opts.color ?? (kind === 'willow' || kind === 'palm' ? PALETTE[0] : pick(PALETTE))
  const n = kind === 'palm' ? 22 : kind === 'ring' ? 46 : kind === 'willow' ? 84 : 96
  const vx = new Float32Array(n)
  const vy = new Float32Array(n)
  const tilt = 0.3 + Math.random() * 0.5
  const turn = Math.random() * 6.28
  const inner = kind === 'peony' ? Math.round(n * 0.3) : kind === 'ring' ? 14 : 0
  for (let i = 0; i < n; i++) {
    if (kind === 'ring' && i >= inner) {
      // A flat hoop seen at an angle.
      const a = (i / (n - inner)) * 6.283
      const px = Math.cos(a)
      const py = Math.sin(a) * tilt
      vx[i] = px * Math.cos(turn) - py * Math.sin(turn)
      vy[i] = px * Math.sin(turn) + py * Math.cos(turn)
      continue
    }
    // Even points on a ball, seen flat: denser at the rim, like the real thing.
    const z = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - z * z)
    const a = i * 2.39996 + turn
    const s = (i < inner ? 0.48 : 1) * (0.9 + Math.random() * 0.16)
    vx[i] = Math.cos(a) * r * s
    vy[i] = z * s
  }
  return {
    x, y, fromX: x + (Math.random() - 0.5) * size * 0.5, fromY, t: 0, rise: opts.rise ?? 0.9 + Math.random() * 0.35,
    life: kind === 'willow' ? 3.6 : kind === 'palm' ? 2.8 : 2.1, kind, color, core, size, vx, vy, inner,
  }
}

const sprites = new Map<string, HTMLCanvasElement>()
/** A soft round glow, drawn once per color. */
export function glowSprite(color: string) {
  const had = sprites.get(color)
  if (had) return had
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.08, color)
  grad.addColorStop(0.35, color + '55')
  grad.addColorStop(1, color + '00')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  sprites.set(color, c)
  return c
}

export const shellDone = (s: Shell) => s.t > s.rise + s.life

/** Draws one shell. `light` false leaves out the glow, for reflections. */
export function drawShell(ctx: CanvasRenderingContext2D, s: Shell, light = true) {
  const base = ctx.globalAlpha
  if (s.t < s.rise) {
    if (!light) return
    // The rocket: slows as it climbs, with a fading tail.
    const at = (p: number) => {
      const e = 1 - (1 - p) ** 2
      return [s.fromX + (s.x - s.fromX) * e + Math.sin(p * 17) * 1.5, s.fromY + (s.y - s.fromY) * e]
    }
    const p = s.t / s.rise
    ctx.strokeStyle = '#ffdf9e'
    ctx.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      const a = at(Math.max(0, p - i * 0.025))
      const b = at(Math.max(0, p - (i + 1) * 0.025))
      ctx.globalAlpha = base * (0.8 - i * 0.13)
      ctx.lineWidth = 2.2 - i * 0.28
      ctx.beginPath()
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(b[0], b[1])
      ctx.stroke()
    }
    ctx.globalAlpha = base
    return
  }
  const t = s.t - s.rise
  const k = t / s.life
  if (k >= 1) return
  const drag = s.kind === 'willow' ? 1.7 : 2.3
  const fall = s.size * (s.kind === 'willow' ? 0.26 : s.kind === 'palm' ? 0.24 : 0.13)
  const reach = (u: number) => (s.size * (1 - Math.exp(-drag * u))) / (1 - Math.exp(-drag * 1.6))
  const tail = s.kind === 'willow' ? 0.62 : s.kind === 'palm' ? 0.5 : 0.17
  const fade = s.kind === 'willow' ? (1 - k) ** 1.1 : k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55
  if (light) {
    const flash = Math.max(0, 1 - t * 3.2)
    const r = s.size * (1.1 + 1.5 * flash)
    ctx.globalAlpha = base * (0.24 * fade + 0.6 * flash)
    ctx.drawImage(glowSprite(s.color), s.x - r, s.y - r, r * 2, r * 2)
  }
  const n = s.vx.length
  const steps = s.kind === 'willow' ? 4 : s.kind === 'palm' ? 3 : 2
  const thick = Math.max(0.7, s.size / 105) * (s.kind === 'palm' ? 2.1 : 1)
  ctx.lineCap = 'round'
  const stroke = (from: number, to: number, color: string) => {
    for (let j = 0; j < steps; j++) {
      const t1 = Math.max(0, t - (tail * j) / steps)
      const t0 = Math.max(0, t - (tail * (j + 1)) / steps)
      if (t1 <= 0) break
      const d1 = reach(t1)
      const d0 = reach(t0)
      const g1 = s.y + fall * t1 * t1
      const g0 = s.y + fall * t0 * t0
      ctx.beginPath()
      for (let i = from; i < to; i++) {
        // Burning out: sparks flicker, then drop away one by one.
        if (k > 0.5 && ((i * 7.31 + Math.floor(t * 15) * 3.7) % 1) + (k - 0.5) * 1.5 > 1.05) continue
        ctx.moveTo(s.x + s.vx[i] * d0, g0 + s.vy[i] * d0)
        ctx.lineTo(s.x + s.vx[i] * d1, g1 + s.vy[i] * d1)
      }
      ctx.strokeStyle = j === 0 && k < 0.16 ? '#fff6e0' : color
      ctx.globalAlpha = base * fade * (1 - j / steps) ** 1.4
      ctx.lineWidth = thick * (1.5 - (0.8 * j) / steps)
      ctx.stroke()
    }
  }
  if (s.inner) stroke(0, s.inner, s.core)
  stroke(s.inner, n, s.color)
  if (s.kind === 'crackle' && k > 0.3) {
    const d = reach(t)
    ctx.fillStyle = '#fffbe8'
    ctx.globalAlpha = base * Math.min(1, (1 - k) * 2)
    for (let i = 0; i < 26; i++) {
      const j = Math.floor(Math.random() * n)
      const q = thick * (1 + Math.random() * 1.6)
      ctx.fillRect(s.x + s.vx[j] * d + (Math.random() - 0.5) * 14, s.y + s.vy[j] * d + fall * t * t + (Math.random() - 0.5) * 14, q, q)
    }
  }
  ctx.globalAlpha = base
}
