// Hand-painted artwork for the camera effects. Each piece is painted once, in detail
// (thousands of fur strands, gradients, glows), into an offscreen canvas, and then just
// stamped every frame, which is far cheaper than drawing glows and shadows live.

type Canvas = HTMLCanvasElement | OffscreenCanvas
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function surface(w: number, h: number): [Canvas, Ctx] {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h)
    return [c, c.getContext('2d')!]
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

/** Same random numbers every time, so the art always looks the same. */
function seeded(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Rasterises a shape once so "is this point inside?" is a quick lookup. */
function mask(w: number, h: number, outline: (c: Ctx) => void) {
  const [, c] = surface(w, h)
  outline(c)
  c.fill()
  const px = c.getImageData(0, 0, w, h).data
  return (x: number, y: number) => {
    const xi = x | 0
    const yi = y | 0
    return xi >= 0 && yi >= 0 && xi < w && yi < h && px[(yi * w + xi) * 4 + 3] > 0
  }
}

const cache = new Map<string, Canvas>()
function sprite(key: string, w: number, h: number, paint: (g: Ctx, w: number, h: number) => void): Canvas {
  let c = cache.get(key)
  if (!c) {
    const [cv, g] = surface(w, h)
    paint(g, w, h)
    cache.set(key, cv)
    c = cv
  }
  return c
}

// ---- hearts ------------------------------------------------------------
function heartPath(g: Ctx, cx: number, cy: number, s: number) {
  g.beginPath()
  g.moveTo(cx, cy + s * 0.42)
  g.bezierCurveTo(cx - s * 0.12, cy + s * 0.3, cx - s * 0.5, cy + s * 0.08, cx - s * 0.5, cy - s * 0.17)
  g.bezierCurveTo(cx - s * 0.5, cy - s * 0.38, cx - s * 0.33, cy - s * 0.48, cx - s * 0.24, cy - s * 0.48)
  g.bezierCurveTo(cx - s * 0.1, cy - s * 0.48, cx - s * 0.02, cy - s * 0.4, cx, cy - s * 0.3)
  g.bezierCurveTo(cx + s * 0.02, cy - s * 0.4, cx + s * 0.1, cy - s * 0.48, cx + s * 0.24, cy - s * 0.48)
  g.bezierCurveTo(cx + s * 0.33, cy - s * 0.48, cx + s * 0.5, cy - s * 0.38, cx + s * 0.5, cy - s * 0.17)
  g.bezierCurveTo(cx + s * 0.5, cy + s * 0.08, cx + s * 0.12, cy + s * 0.3, cx, cy + s * 0.42)
  g.closePath()
}

export const HEART_HUES: [string, string, string][] = [
  ['#ff9bb0', '#ff2d55', '#9b0030'], // classic red-pink
  ['#ffc2dc', '#ff4fa3', '#a3005a'], // hot pink
  ['#ffd0d6', '#ff6b81', '#b3243c'], // soft rose
  ['#ffb4a8', '#f0283c', '#7e0617'], // deep red
]

/** A glossy, candy-like 3D heart. 256px; the heart fills the middle ~70%. */
export function heartSprite(hue = 0): Canvas {
  return sprite(`heart${hue}`, 256, 256, (g, w) => {
    const [light, mid, dark] = HEART_HUES[hue % HEART_HUES.length]
    const s = w * 0.72
    const cx = w / 2
    const cy = w / 2 + s * 0.04
    // Soft glow behind
    g.save()
    g.shadowColor = mid
    g.shadowBlur = w * 0.08
    heartPath(g, cx, cy, s)
    g.fillStyle = mid
    g.fill()
    g.restore()
    // Body: lit from the top left
    heartPath(g, cx, cy, s)
    const body = g.createRadialGradient(cx - s * 0.2, cy - s * 0.25, s * 0.02, cx, cy, s * 0.62)
    body.addColorStop(0, light)
    body.addColorStop(0.45, mid)
    body.addColorStop(1, dark)
    g.fillStyle = body
    g.fill()
    g.save()
    heartPath(g, cx, cy, s)
    g.clip()
    // Shade along the lower right edge
    g.globalCompositeOperation = 'multiply'
    const shade = g.createLinearGradient(cx - s * 0.3, cy - s * 0.3, cx + s * 0.35, cy + s * 0.45)
    shade.addColorStop(0, 'rgba(255,255,255,0)')
    shade.addColorStop(0.6, 'rgba(255,255,255,0)')
    shade.addColorStop(1, 'rgba(90,0,30,.55)')
    g.fillStyle = shade
    g.fillRect(0, 0, w, w)
    g.globalCompositeOperation = 'source-over'
    // Bounce light at the bottom
    const bounce = g.createRadialGradient(cx + s * 0.05, cy + s * 0.32, 0, cx + s * 0.05, cy + s * 0.32, s * 0.25)
    bounce.addColorStop(0, 'rgba(255,190,205,.45)')
    bounce.addColorStop(1, 'rgba(255,190,205,0)')
    g.fillStyle = bounce
    g.fillRect(0, 0, w, w)
    // Rim light along the top edge
    g.lineWidth = s * 0.035
    g.strokeStyle = 'rgba(255,255,255,.35)'
    heartPath(g, cx + s * 0.012, cy + s * 0.02, s)
    g.stroke()
    g.restore()
    // Thin dark outline for crispness
    heartPath(g, cx, cy, s)
    g.lineWidth = s * 0.008
    g.strokeStyle = 'rgba(90,0,25,.5)'
    g.stroke()
    // Big glossy highlight on the left bump, plus a sharp glint
    g.save()
    g.translate(cx - s * 0.25, cy - s * 0.27)
    g.rotate(-0.65)
    const hl = g.createLinearGradient(0, -s * 0.07, 0, s * 0.07)
    hl.addColorStop(0, 'rgba(255,255,255,.95)')
    hl.addColorStop(1, 'rgba(255,255,255,.15)')
    g.fillStyle = hl
    g.beginPath()
    g.ellipse(0, 0, s * 0.13, s * 0.055, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
    g.fillStyle = 'rgba(255,255,255,.9)'
    g.beginPath()
    g.arc(cx - s * 0.1, cy - s * 0.37, s * 0.018, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,.55)'
    g.beginPath()
    g.ellipse(cx + s * 0.27, cy - s * 0.3, s * 0.05, s * 0.025, 0.6, 0, Math.PI * 2)
    g.fill()
  })
}

// ---- sparkles ----------------------------------------------------------
export const SPARKLE_TINTS = ['#ffffff', '#ffe27a', '#bfefff', '#ffc4f0']
/** A twinkling star: glow, long thin rays, short diagonal rays and a bright core. 192px. */
export function sparkleSprite(tint = 0): Canvas {
  return sprite(`sparkle${tint}`, 192, 192, (g, w) => {
    const c = SPARKLE_TINTS[tint % SPARKLE_TINTS.length]
    const m = w / 2
    const glow = g.createRadialGradient(m, m, 0, m, m, m * 0.55)
    glow.addColorStop(0, c)
    glow.addColorStop(0.25, hexA(c, 0.5))
    glow.addColorStop(1, hexA(c, 0))
    g.fillStyle = glow
    g.fillRect(0, 0, w, w)
    const ray = (len: number, wid: number, rot: number, alpha: number) => {
      g.save()
      g.translate(m, m)
      g.rotate(rot)
      const gr = g.createLinearGradient(0, -len, 0, len)
      gr.addColorStop(0, hexA(c, 0))
      gr.addColorStop(0.5, `rgba(255,255,255,${alpha})`)
      gr.addColorStop(1, hexA(c, 0))
      g.fillStyle = gr
      g.beginPath()
      g.moveTo(0, -len)
      g.quadraticCurveTo(wid * 0.15, -wid, wid, 0)
      g.quadraticCurveTo(wid * 0.15, wid, 0, len)
      g.quadraticCurveTo(-wid * 0.15, wid, -wid, 0)
      g.quadraticCurveTo(-wid * 0.15, -wid, 0, -len)
      g.fill()
      g.restore()
    }
    ray(m * 0.98, m * 0.09, 0, 1)
    ray(m * 0.98, m * 0.09, Math.PI / 2, 1)
    ray(m * 0.45, m * 0.06, Math.PI / 4, 0.8)
    ray(m * 0.45, m * 0.06, -Math.PI / 4, 0.8)
    const core = g.createRadialGradient(m, m, 0, m, m, m * 0.12)
    core.addColorStop(0, '#fff')
    core.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = core
    g.beginPath()
    g.arc(m, m, m * 0.12, 0, Math.PI * 2)
    g.fill()
  })
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// ---- lightning -----------------------------------------------------------
/** A forked lightning bolt with an electric glow. 160x320, top-centre is where it starts. */
export function boltSprite(variant = 0): Canvas {
  return sprite(`bolt${variant}`, 160, 320, (g, w, h) => {
    const rnd = seeded(91 + variant * 17)
    const path = (x0: number, y0: number, x1: number, y1: number, rough: number, depth: number): [number, number][] => {
      if (depth === 0) return [[x0, y0], [x1, y1]]
      const mx = (x0 + x1) / 2 + (rnd() - 0.5) * rough
      const my = (y0 + y1) / 2 + (rnd() - 0.5) * rough * 0.3
      const a = path(x0, y0, mx, my, rough / 2, depth - 1)
      return [...a.slice(0, -1), ...path(mx, my, x1, y1, rough / 2, depth - 1)]
    }
    const main = path(w / 2, 6, w / 2 + (rnd() - 0.5) * w * 0.3, h - 6, w * 0.55, 6)
    const branches = [0.3, 0.55].map((f) => {
      const [bx, by] = main[Math.floor(main.length * f)]
      const dir = rnd() < 0.5 ? -1 : 1
      return path(bx, by, bx + dir * w * (0.25 + rnd() * 0.15), by + h * (0.2 + rnd() * 0.15), w * 0.25, 4)
    })
    const stroke = (pts: [number, number][], width: number, color: string, blur: number, glow: string) => {
      g.save()
      g.shadowColor = glow
      g.shadowBlur = blur
      g.strokeStyle = color
      g.lineWidth = width
      g.lineJoin = 'round'
      g.lineCap = 'round'
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
      g.restore()
    }
    for (const b of branches) {
      stroke(b, 7, 'rgba(110,190,255,.35)', 14, '#3fa9ff')
      stroke(b, 2.5, '#d9f1ff', 6, '#7fd0ff')
    }
    stroke(main, 14, 'rgba(110,190,255,.35)', 26, '#3fa9ff')
    stroke(main, 6, '#bde6ff', 12, '#7fd0ff')
    stroke(main, 2.2, '#ffffff', 4, '#ffffff')
  })
}

// ---- snow ----------------------------------------------------------------
/** A six-armed snow crystal with a soft glow. 96px. */
export function flakeSprite(): Canvas {
  return sprite('flake', 96, 96, (g, w) => {
    const m = w / 2
    const glow = g.createRadialGradient(m, m, 0, m, m, m)
    glow.addColorStop(0, 'rgba(255,255,255,.55)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, w, w)
    g.strokeStyle = '#fff'
    g.lineCap = 'round'
    g.translate(m, m)
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3)
      g.lineWidth = 3.2
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(0, -m * 0.78)
      g.stroke()
      g.lineWidth = 2.2
      for (const k of [0.38, 0.58]) {
        g.beginPath()
        g.moveTo(0, -m * k)
        g.lineTo(-m * 0.17, -m * (k + 0.14))
        g.moveTo(0, -m * k)
        g.lineTo(m * 0.17, -m * (k + 0.14))
        g.stroke()
      }
    }
  })
}
/** A soft round snowflake (most of the snow is these). 48px. */
export function snowDotSprite(): Canvas {
  return sprite('snowdot', 48, 48, (g, w) => {
    const m = w / 2
    const gr = g.createRadialGradient(m, m, 0, m, m, m)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.45, 'rgba(255,255,255,.9)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
  })
}

// ---- fur (shared by the hat and beard) ----------------------------------
const FUR = ['#ffffff', '#fbfcfd', '#f1f4f7', '#e6eaee', '#d7dde3', '#c6cdd5']
/** Paints soft fur strands inside `inside(x, y)`. `dir` gives each strand's direction. */
function fur(g: Ctx, rnd: () => number, n: number, box: [number, number, number, number], inside: (x: number, y: number) => boolean, dir: (x: number, y: number) => number, len: [number, number], width: [number, number], shade: (x: number, y: number) => number, curl = 0.6) {
  const [x0, y0, x1, y1] = box
  g.lineCap = 'round'
  for (let i = 0, tries = 0; i < n && tries < n * 20; tries++) {
    const x = x0 + rnd() * (x1 - x0)
    const y = y0 + rnd() * (y1 - y0)
    if (!inside(x, y)) continue
    i++
    const a = dir(x, y) + (rnd() - 0.5) * 0.9
    const l = len[0] + rnd() * (len[1] - len[0])
    const bend = (rnd() - 0.5) * curl * l
    const ex = x + Math.cos(a) * l
    const ey = y + Math.sin(a) * l
    const cx = (x + ex) / 2 - Math.sin(a) * bend
    const cy = (y + ey) / 2 + Math.cos(a) * bend
    // darker strands lower down / in shadow
    const d = Math.max(0, Math.min(1, shade(x, y) + (rnd() - 0.5) * 0.35))
    g.strokeStyle = FUR[Math.min(FUR.length - 1, Math.floor(d * FUR.length))]
    g.globalAlpha = 0.55 + rnd() * 0.45
    g.lineWidth = width[0] + rnd() * (width[1] - width[0])
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(cx, cy, ex, ey)
    g.stroke()
  }
  g.globalAlpha = 1
}

// ---- Santa hat --------------------------------------------------------------
/** Santa hat, 512x512. Its brim centre (256, 430) goes on the top of the forehead. */
export const HAT = { w: 512, h: 512, anchorX: 256, anchorY: 432, faceWidths: 1.55 }
export function hatSprite(): Canvas {
  return sprite('hat', HAT.w, HAT.h, (g, w) => {
    const rnd = seeded(7)
    const body = () => {
      g.beginPath()
      g.moveTo(64, 420)
      g.bezierCurveTo(60, 250, 150, 95, 300, 78)
      g.bezierCurveTo(380, 70, 432, 120, 446, 200)
      g.quadraticCurveTo(410, 168, 372, 186)
      g.bezierCurveTo(392, 260, 430, 340, 450, 420)
      g.closePath()
    }
    // Velvet body
    body()
    const vel = g.createLinearGradient(90, 120, 430, 430)
    vel.addColorStop(0, '#ff6a5f')
    vel.addColorStop(0.35, '#e3202a')
    vel.addColorStop(0.75, '#b10f19')
    vel.addColorStop(1, '#6f050d')
    g.fillStyle = vel
    g.fill()
    g.save()
    body()
    g.clip()
    // Folds: soft shadows and highlights
    const soft = (pts: number[], color: string, widths: number[]) => {
      for (const wd of widths) {
        g.strokeStyle = color
        g.lineWidth = wd
        g.beginPath()
        g.moveTo(pts[0], pts[1])
        g.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7])
        g.stroke()
      }
    }
    g.lineCap = 'round'
    soft([372, 186, 350, 260, 340, 330, 360, 420], 'rgba(60,0,5,.07)', [44, 30, 18, 9])
    soft([300, 90, 250, 180, 230, 290, 250, 420], 'rgba(60,0,5,.06)', [40, 26, 14])
    soft([330, 84, 300, 160, 290, 260, 300, 400], 'rgba(255,190,170,.05)', [24, 14, 6])
    soft([150, 200, 120, 280, 110, 350, 120, 420], 'rgba(255,200,180,.06)', [30, 18, 8])
    // Light from the top left
    const lit = g.createRadialGradient(170, 170, 10, 170, 170, 260)
    lit.addColorStop(0, 'rgba(255,220,200,.35)')
    lit.addColorStop(1, 'rgba(255,220,200,0)')
    g.fillStyle = lit
    g.fillRect(0, 0, w, w)
    // Velvet grain
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,200,190,.05)'
      g.fillRect(40 + rnd() * 420, 60 + rnd() * 370, 1.5, 1.5)
    }
    // Shadow the brim casts
    const cast = g.createLinearGradient(0, 360, 0, 410)
    cast.addColorStop(0, 'rgba(40,0,0,0)')
    cast.addColorStop(1, 'rgba(40,0,0,.55)')
    g.fillStyle = cast
    g.fillRect(0, 360, w, 60)
    g.restore()

    // Fur brim
    const bx = 22
    const by = 378
    const bw = 468
    const bh = 104
    const inBrim = (x: number, y: number) => {
      const r = bh / 2
      const cx = Math.max(bx + r, Math.min(bx + bw - r, x))
      return Math.hypot(x - cx, y - (by + r)) < r
    }
    g.fillStyle = '#e8ecf0'
    g.beginPath()
    g.roundRect(bx + 6, by + 6, bw - 12, bh - 12, bh / 2)
    g.fill()
    fur(g, rnd, 2600, [bx, by, bx + bw, by + bh], inBrim, () => -Math.PI / 2 + (rnd() - 0.5) * 2.6, [8, 20], [1.6, 3.2], (_x, y) => (y - by) / bh * 0.9 + 0.05)
    // Fluffy top edge
    fur(g, rnd, 500, [bx, by - 6, bx + bw, by + 18], inBrim, () => -Math.PI / 2 + (rnd() - 0.5) * 1.4, [10, 18], [1.4, 2.4], () => 0.05)

    // Pom-pom
    const px = 446
    const py = 196
    const pr = 52
    const ball = g.createRadialGradient(px - 18, py - 18, 4, px, py, pr)
    ball.addColorStop(0, '#ffffff')
    ball.addColorStop(1, '#cfd6dc')
    g.fillStyle = ball
    g.beginPath()
    g.arc(px, py, pr * 0.88, 0, Math.PI * 2)
    g.fill()
    fur(g, rnd, 1300, [px - pr, py - pr, px + pr, py + pr], (x, y) => Math.hypot(x - px, y - py) < pr * 0.92, (x, y) => Math.atan2(y - py, x - px), [7, 16], [1.4, 2.8], (x, y) => ((x - px) + (y - py)) / (pr * 2.4) + 0.45)
  })
}

// ---- Santa beard -------------------------------------------------------------
/**
 * Beard with a moustache, 512x600. Its mouth centre (256, 128) goes on the mouth, the top of
 * the upper lip at y 100 and the chin at y 330, so it stretches when you open your mouth.
 */
export const BEARD = { w: 512, h: 600, mouthX: 256, lipY: 100, chinY: 330, faceWidths: 1.18 }
export function beardSprite(): Canvas {
  return sprite('beard', BEARD.w, BEARD.h, (g) => {
    const rnd = seeded(23)
    const outline = (c: Ctx) => {
      c.beginPath()
      c.moveTo(28, 0)
      c.bezierCurveTo(4, 230, 110, 560, 256, 590)
      c.bezierCurveTo(402, 560, 508, 230, 484, 0)
      c.lineTo(440, 0)
      c.bezierCurveTo(446, 100, 392, 120, 336, 122)
      c.quadraticCurveTo(256, 236, 176, 122)
      c.bezierCurveTo(120, 120, 66, 100, 72, 0)
      c.closePath()
    }
    const shape = () => outline(g)
    const inBeard = mask(BEARD.w, BEARD.h, outline)
    // Base
    shape()
    const base = g.createLinearGradient(0, 0, 0, 600)
    base.addColorStop(0, '#f4f6f8')
    base.addColorStop(1, '#cdd4db')
    g.fillStyle = base
    g.fill()
    // Strands flowing down and slightly outward, curling at the ends
    fur(g, rnd, 5200, [0, 0, 512, 600], inBeard, (x) => Math.PI / 2 + ((x - 256) / 256) * 0.55, [18, 40], [1.4, 3], (x, y) => (y / 600) * 0.75 + Math.abs(x - 256) / 256 * 0.25, 1.1)
    // Curls along the bottom edge
    for (let i = 0; i < 26; i++) {
      const t = i / 25
      const a = Math.PI * (0.08 + t * 0.84)
      const x = 256 - Math.cos(a) * 225
      const y = 330 + Math.sin(a) * 250 - 20
      if (!inBeard(x, y)) continue
      g.strokeStyle = FUR[3]
      g.lineWidth = 2.2
      g.beginPath()
      g.arc(x, y, 10 + rnd() * 6, rnd() * 6, rnd() * 6 + 4)
      g.stroke()
    }
    // Shadow under the moustache and around the mouth
    g.save()
    shape()
    g.clip()
    const sh = g.createRadialGradient(256, 130, 40, 256, 130, 170)
    sh.addColorStop(0, 'rgba(70,80,95,.35)')
    sh.addColorStop(1, 'rgba(70,80,95,0)')
    g.fillStyle = sh
    g.fillRect(0, 0, 512, 320)
    g.restore()

    // Moustache: two curled lobes
    for (const side of [-1, 1]) {
      const X = (x: number) => 256 + side * x
      const lobe = (c: Ctx) => {
        c.beginPath()
        c.moveTo(X(0), 86)
        c.bezierCurveTo(X(40), 66, X(120), 70, X(168), 96)
        c.bezierCurveTo(X(196), 110, X(210), 84, X(196), 70)
        c.bezierCurveTo(X(222), 80, X(222), 126, X(180), 132)
        c.bezierCurveTo(X(130), 140, X(60), 132, X(0), 118)
        c.closePath()
      }
      g.save()
      g.shadowColor = 'rgba(40,50,60,.45)'
      g.shadowBlur = 14
      g.shadowOffsetY = 6
      lobe(g)
      const mgr = g.createLinearGradient(0, 66, 0, 138)
      mgr.addColorStop(0, '#ffffff')
      mgr.addColorStop(1, '#d5dbe1')
      g.fillStyle = mgr
      g.fill()
      g.restore()
      const inLobe = mask(BEARD.w, BEARD.h, lobe)
      fur(g, rnd, 900, [side < 0 ? 30 : 256, 60, side < 0 ? 256 : 482, 140], inLobe, () => (side > 0 ? 0 : Math.PI) + 0.12 * side, [14, 30], [1.3, 2.6], (_x, y) => (y - 66) / 80 * 0.7, 0.8)
    }
  })
}

// ---- rain cloud (thumbs down) ----------------------------------------------
/** A grumpy little storm cloud. 320x200. */
export function cloudSprite(): Canvas {
  return sprite('cloud', 320, 200, (g, w, h) => {
    const puffs: [number, number, number][] = [
      [80, 120, 52], [130, 88, 62], [195, 80, 58], [245, 112, 50], [165, 128, 58], [110, 140, 44], [225, 140, 42],
    ]
    const outline = (c: Ctx) => {
      c.beginPath()
      for (const [x, y, r] of puffs) {
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, Math.PI * 2)
      }
    }
    g.save()
    g.shadowColor = 'rgba(0,0,0,.35)'
    g.shadowBlur = 18
    g.shadowOffsetY = 8
    outline(g)
    g.fillStyle = '#6d7785'
    g.fill()
    g.restore()
    // Each puff shaded on its own for a lumpy 3D look
    for (const [x, y, r] of puffs) {
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r)
      gr.addColorStop(0, '#c9d1db')
      gr.addColorStop(0.6, '#8a95a3')
      gr.addColorStop(1, '#5a6472')
      g.fillStyle = gr
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    // Darker flat underside
    g.save()
    outline(g)
    g.clip()
    const under = g.createLinearGradient(0, 120, 0, h)
    under.addColorStop(0, 'rgba(40,46,56,0)')
    under.addColorStop(1, 'rgba(40,46,56,.7)')
    g.fillStyle = under
    g.fillRect(0, 0, w, h)
    g.restore()
  })
}

/** Paint everything ahead of time (a fraction of a second, once) so nothing hitches later. */
export function warmUpSprites() {
  for (let i = 0; i < HEART_HUES.length; i++) heartSprite(i)
  for (let i = 0; i < SPARKLE_TINTS.length; i++) sparkleSprite(i)
  for (let i = 0; i < 3; i++) boltSprite(i)
  flakeSprite()
  snowDotSprite()
  cloudSprite()
  hatSprite()
  beardSprite()
}
