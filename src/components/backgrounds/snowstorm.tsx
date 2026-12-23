// A layered snowfall: far specks, soft mid flakes, real six-armed crystals up
// close and a few big out-of-focus flakes drifting past the "lens". Wind comes
// in smooth swells and gusts, flakes swirl away from the cursor, and (optionally)
// snow piles up along the bottom of the screen and slowly settles.
import { useRef } from 'react'
import { COLUMN as COL, snowpack } from './snowpack'
import { useCanvasLoop } from './ambient'

// Pointer shared by every storm on the page (the canvas itself can't be hovered).
const ptr = { x: -9999, y: -9999, vx: 0, on: false }
if (typeof window !== 'undefined') {
  let lx = 0
  addEventListener(
    'pointermove',
    (e) => {
      ptr.vx = ptr.vx * 0.6 + (e.clientX - lx) * 0.4
      lx = e.clientX
      ptr.x = e.clientX
      ptr.y = e.clientY
      ptr.on = true
    },
    { passive: true },
  )
  document.addEventListener('pointerleave', () => (ptr.on = false))
}

function dotSprite(r: number) {
  const c = document.createElement('canvas')
  const s = Math.ceil(r * 4)
  c.width = c.height = s
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, s, s)
  return c
}

/** A six-armed ice crystal with side branches, drawn once and reused. */
function crystalSprite(r: number, variant: number) {
  const c = document.createElement('canvas')
  const s = Math.ceil(r * 2 + 8)
  c.width = c.height = s
  const g = c.getContext('2d')!
  g.translate(s / 2, s / 2)
  g.strokeStyle = 'rgba(255,255,255,0.95)'
  g.lineCap = 'round'
  g.shadowColor = 'rgba(200,230,255,0.9)'
  g.shadowBlur = r * 0.35
  g.lineWidth = Math.max(1, r / 9)
  for (let a = 0; a < 6; a++) {
    g.save()
    g.rotate((a * Math.PI) / 3)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -r)
    // Side branches: count and angle vary so crystals don't all match.
    const branches = 2 + (variant % 2)
    for (let b = 1; b <= branches; b++) {
      const y = (-r * b) / (branches + 1) - r * 0.08
      const len = r * (0.42 - b * 0.08) * (variant > 1 ? 1.2 : 1)
      g.moveTo(0, y)
      g.lineTo(-len * 0.8, y - len * 0.75)
      g.moveTo(0, y)
      g.lineTo(len * 0.8, y - len * 0.75)
    }
    g.stroke()
    if (variant === 3) {
      g.beginPath()
      g.arc(0, -r * 0.92, r * 0.09, 0, Math.PI * 2)
      g.fillStyle = '#fff'
      g.fill()
    }
    g.restore()
  }
  g.beginPath()
  g.arc(0, 0, r * 0.14, 0, Math.PI * 2)
  g.fillStyle = '#fff'
  g.fill()
  return c
}

function bokehSprite(r: number) {
  const c = document.createElement('canvas')
  const s = Math.ceil(r * 2)
  c.width = c.height = s
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grad.addColorStop(0, 'rgba(255,255,255,0.16)')
  grad.addColorStop(0.75, 'rgba(235,245,255,0.08)')
  grad.addColorStop(0.93, 'rgba(255,255,255,0.12)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, s, s)
  return c
}

interface Flake {
  x: number
  y: number
  z: number
  vy: number
  ph: number
  fr: number
  amp: number
  rot: number
  vr: number
  img: HTMLCanvasElement
  size: number
  a: number
  kind: 0 | 1 | 2 | 3
  px: number
}

interface StormOptions {
  density?: number
  pile?: boolean
  crystals?: boolean
  fps?: number
  sky?: (ctx: CanvasRenderingContext2D, w: number, h: number, dt: number) => void
}

export function SnowStorm({ density = 1, pile = false, crystals = true, fps, sky }: StormOptions) {
  // Fewer flakes on modest machines (most Chromebooks).
  const weak = (navigator.hardwareConcurrency || 4) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4
  const depth = useRef<Float32Array | undefined>(undefined)
  const ref = useCanvasLoop((ctx, size) => {
    const { w, h } = size()
    const dots = [1.2, 1.8, 2.6, 3.4].map(dotSprite)
    const xtals = !crystals ? [] : [0, 1, 2, 3].flatMap((v) => [7, 10, 14].map((r) => crystalSprite(r, v)))
    const bokeh = bokehSprite(60)
    const n = Math.round(Math.min(weak ? 200 : 320, (w * h) / (weak ? 7000 : 5200)) * density)
    const make = (top: boolean, keep?: Flake['kind']): Flake => {
      const roll = keep === undefined ? Math.random() : [0.2, 0.7, 0.95, 0.99][keep]
      // 0 far speck, 1 mid soft flake, 2 near crystal, 3 lens bokeh
      const kind: Flake['kind'] = roll < 0.55 ? 0 : roll < 0.88 || !crystals ? 1 : roll < 0.985 ? 2 : 3
      const z = kind === 0 ? Math.random() * 0.3 : kind === 1 ? 0.3 + Math.random() * 0.35 : kind === 2 ? 0.65 + Math.random() * 0.3 : 1
      const img = kind === 0 ? dots[Math.random() < 0.6 ? 0 : 1] : kind === 1 ? dots[2 + Math.round(Math.random())] : kind === 2 ? xtals[Math.floor(Math.random() * xtals.length)] : bokeh
      const sz = kind === 3 ? 18 + Math.random() * 22 : kind === 2 ? img.width * .58 : img.width
      return {
        x: Math.random() * w,
        y: top ? -sz - Math.random() * 60 : Math.random() * h,
        z,
        vy: kind === 3 ? 26 + Math.random() * 20 : 10 + z * 58 + Math.random() * 10,
        ph: Math.random() * 6.28,
        fr: 0.4 + Math.random() * 1.1,
        amp: 6 + Math.random() * 22,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * (kind === 2 ? 1.4 : 0),
        img,
        size: sz,
        a: kind === 0 ? 0.35 + Math.random() * 0.3 : kind === 1 ? 0.6 + Math.random() * 0.3 : kind === 2 ? 0.68 : 0.5 + Math.random() * 0.3,
        kind,
        px: 0,
      }
    }
    const flakes = Array.from({ length: n }, () => make(false)).sort((a, b) => a.z - b.z)
    // Snow pile: heights in 6px columns along the bottom edge.
    const { heap, max: MAX, land, settle } = snowpack(w, h, depth.current)
    depth.current = heap
    const cols = heap.length
    const bounds = ctx.canvas.getBoundingClientRect()
    let gustEnd = 0
    const glints = Array.from({ length: Math.round(w / 40) }, () => ({ i: Math.floor(Math.random() * cols), ph: Math.random() * 6.28, sp: 1 + Math.random() * 2 }))
    let t = 0
    let gust = 0
    let gustTarget = 0
    let nextGust = 6 + Math.random() * 8
    let mouseWind = 0

    const heapGrad = ctx.createLinearGradient(0, h - MAX, 0, h)
    heapGrad.addColorStop(0, 'rgba(255,255,255,0.97)')
    heapGrad.addColorStop(1, 'rgba(205,222,245,0.95)')
    const drawHeap = () => {
      ctx.beginPath()
      ctx.moveTo(-COL, h + 2)
      let px = -COL
      let py = h - heap[0]
      ctx.lineTo(px, py)
      for (let i = 1; i < cols; i++) {
        const x = i * COL - COL
        const y = h - heap[i]
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2)
        px = x
        py = y
      }
      ctx.lineTo(w + COL, h + 2)
      ctx.closePath()
      ctx.fillStyle = heapGrad
      ctx.fill()
      ctx.strokeStyle = 'rgba(180,205,240,0.6)'
      ctx.lineWidth = 1
      ctx.stroke()
      for (const s of glints) {
        const v = Math.sin(t * s.sp + s.ph)
        if (v < 0.75 || heap[s.i] < 4) continue
        const x = s.i * COL - COL
        const y = h - heap[s.i] + 2
        ctx.globalAlpha = (v - 0.75) * 4
        ctx.fillStyle = '#fff'
        ctx.fillRect(x - 3, y - 0.5, 6, 1)
        ctx.fillRect(x - 0.5, y - 3, 1, 6)
        ctx.globalAlpha = 1
      }
    }

    return (dt) => {
      t += dt
      // Wind: slow swells plus the odd gust that builds, holds and dies away.
      nextGust -= dt
      if (nextGust <= 0) {
        gustTarget = (Math.random() < 0.5 ? -1 : 1) * (28 + Math.random() * 44)
        nextGust = 12 + Math.random() * 14
        gustEnd = t + 2.5 + Math.random() * 2
      }
      if (t > gustEnd) gustTarget = 0
      gust += (gustTarget - gust) * Math.min(1, dt * 0.9)
      mouseWind += ((ptr.on ? Math.max(-45, Math.min(45, ptr.vx * 4)) : 0) - mouseWind) * Math.min(1, dt * 2)
      ptr.vx *= 0.9
      const wind = Math.sin(t * 0.13) * 22 + Math.sin(t * 0.37 + 1.3) * 10 + gust + mouseWind
      const gustiness = Math.min(1, Math.abs(gust) / 150)

      ctx.clearRect(0, 0, w, h)
      sky?.(ctx, w, h, dt)
      for (const f of flakes) {
        const sway = Math.sin(t * f.fr + f.ph) * f.amp * (0.4 + f.z)
        let vx = wind * (0.25 + f.z * 0.95) + sway
        // Flakes swirl out of the cursor's way (only the closer layers).
        if (ptr.on && f.z > 0.3) {
          const dx = f.x - (ptr.x - bounds.left)
          const dy = f.y - (ptr.y - bounds.top)
          const d2 = dx * dx + dy * dy
          if (d2 < 120 * 120) {
            const k = (1 - Math.sqrt(d2) / 120) * 260 * f.z
            f.px += (dx > 0 ? 1 : -1) * k * dt * 6
            f.y += (dy / 120) * k * dt * 0.6
          }
        }
        f.px *= 1 - Math.min(1, dt * 2.2)
        vx += f.px
        f.x += vx * dt
        f.y += f.vy * (1 + gustiness * 0.35) * dt
        f.rot += f.vr * dt
        const s = f.size
        // Land on the pile.
        if (pile && f.kind !== 3 && f.z > 0.25) {
          const i = Math.floor((f.x + COL) / COL)
          if (i >= 0 && i < cols && f.y > h - heap[i] - 1) {
            land(i, f.kind === 2 ? 1.1 : .55)
            Object.assign(f, make(true, f.kind))
            continue
          }
        }
        if (f.y > h + s) Object.assign(f, make(true, f.kind))
        if (f.x > w + s) f.x = -s
        else if (f.x < -s) f.x = w + s
        ctx.globalAlpha = f.a * (.85 + .15 * Math.sin(t * 2 + f.ph))
        if (f.kind === 2) {
          ctx.save()
          ctx.translate(f.x, f.y)
          ctx.rotate(f.rot)
          ctx.scale(.8 + .2 * Math.sin(f.rot * 2), 1)
          ctx.drawImage(f.img, -s / 2, -s / 2, s, s)
          ctx.restore()
        } else ctx.drawImage(f.img, f.x - s / 2, f.y - s / 2, s, s)
      }
      ctx.globalAlpha = 1
      if (pile) {
        settle(dt)
        drawHeap()
      }
    }
  }, { maxDpr: weak ? 1 : 1.25, fps: weak ? Math.min(fps ?? 30, 30) : fps })
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />
}
