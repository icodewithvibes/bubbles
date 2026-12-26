// New Year's Eve: a city on the water at midnight, fireworks over the skyline and
// the year up in lights, counting down. The city is painted once per size; each
// frame only copies it and draws the fireworks.
import { countdown } from '@/lib/newyear'
import { useCanvasLoop } from './ambient'
import { drawShell, glowSprite, makeShell, shellDone, type Shell } from './fireworks'

const layer = (w: number, h: number, dpr: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * dpr))
  c.height = Math.max(1, Math.round(h * dpr))
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  return [c, g] as const
}

/** The same city every time, so it doesn't reshuffle when the window changes. */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

function paintSky(g: CanvasRenderingContext2D, w: number, h: number, sea: number) {
  const sky = g.createLinearGradient(0, 0, 0, sea)
  sky.addColorStop(0, '#04061a')
  sky.addColorStop(0.45, '#10103a')
  sky.addColorStop(0.78, '#38205c')
  sky.addColorStop(1, '#8a4660')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const r = random(7)
  for (let i = 0; i < Math.min(240, (w * sea) / 3600); i++) {
    const y = r() ** 1.5 * sea * 0.8
    g.globalAlpha = (0.2 + r() * 0.7) * (1 - y / sea)
    g.fillStyle = r() < 0.2 ? '#ffe3b3' : '#e4ecff'
    const q = r() < 0.08 ? 1.7 : 0.9
    g.fillRect(r() * w, y, q, q)
  }
  g.globalAlpha = 1
}

interface Tower { x: number; w: number; top: number }

function paintRow(g: CanvasRenderingContext2D, w: number, sea: number, u: number, opt: { seed: number; low: number; high: number; body: [string, string]; lit: number; rim: string; keepClear?: [number, number, number] }) {
  const r = random(opt.seed)
  const towers: Tower[] = []
  for (let x = -20; x < w + 20;) {
    const bw = u * (0.045 + r() * 0.06)
    let tall = u * (opt.low + r() ** 1.7 * (opt.high - opt.low))
    // Lower roofs in front of the sign.
    if (opt.keepClear && x + bw > opt.keepClear[0] && x < opt.keepClear[1]) tall = Math.min(tall, opt.keepClear[2] * (0.6 + r() * 0.35))
    const top = sea - tall
    const fill = g.createLinearGradient(0, top, 0, sea)
    fill.addColorStop(0, opt.body[0])
    fill.addColorStop(1, opt.body[1])
    g.fillStyle = fill
    g.fillRect(x, top, bw, tall + 1)
    const roof = r()
    if (roof < 0.28) g.fillRect(x + bw * 0.2, top - u * 0.018, bw * 0.6, u * 0.02)
    else if (roof < 0.42) {
      g.beginPath()
      g.moveTo(x, top)
      g.lineTo(x + bw / 2, top - u * 0.05)
      g.lineTo(x + bw, top)
      g.fill()
      g.fillRect(x + bw / 2 - 0.7, top - u * 0.09, 1.4, u * 0.05)
    } else if (roof < 0.55) g.fillRect(x + bw * 0.6, top - u * 0.05, 1.4, u * 0.05)
    g.fillStyle = opt.rim
    g.fillRect(x, top, bw, 1)
    g.fillRect(x, top, 1, tall)
    // Windows, in lit floors and dark ones.
    const cell = Math.max(4.2, u * 0.0092)
    const cols = Math.floor((bw - 5) / cell)
    const pad = (bw - cols * cell) / 2
    for (let yy = top + cell; yy < sea - cell; yy += cell * 1.35) {
      const floor = r()
      for (let i = 0; i < cols; i++) {
        if (r() > opt.lit * (floor < 0.2 ? 2 : floor > 0.7 ? 0.35 : 1)) continue
        g.globalAlpha = 0.35 + r() * 0.6
        g.fillStyle = r() < 0.76 ? '#ffd38a' : r() < 0.6 ? '#ffefd2' : '#9cc4ff'
        g.fillRect(x + pad + i * cell, yy, cell * 0.56, cell * 0.72)
      }
    }
    g.globalAlpha = 1
    towers.push({ x, w: bw, top })
    x += bw + (r() < 0.25 ? u * 0.012 : 0)
  }
  return towers
}

/** Points along the outlines of some text: one light bulb each. */
export function textDots(text: string, px: number, gap: number, font = '900') {
  const c = document.createElement('canvas')
  const g = c.getContext('2d', { willReadFrequently: true })!
  const f = `${font} ${px}px "Inter Variable", Inter, system-ui, sans-serif`
  g.font = f
  const w = Math.ceil(g.measureText(text).width) + 4
  c.width = w
  c.height = Math.ceil(px * 1.1)
  g.font = f
  g.textBaseline = 'middle'
  g.fillText(text, 2, c.height / 2)
  const d = g.getImageData(0, 0, c.width, c.height).data
  const dots: [number, number][] = []
  for (let y = gap / 2; y < c.height; y += gap) for (let x = gap / 2; x < w; x += gap) if (d[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 120) dots.push([x - w / 2, y - c.height / 2])
  return { dots, w }
}

export function NewYearScene() {
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)').matches
  const weak = (navigator.hardwareConcurrency || 4) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4
  const light = weak || compact
  const ref = useCanvasLoop((ctx, size) => {
    const { w, h } = size()
    const dpr = ctx.canvas.width / w
    const sea = h * 0.8
    // One unit fits both a tall phone and a wide monitor.
    const u = Math.min(h, w * 1.25, 1100)
    // Center on the part of the app you look at: right of the chat list on wide screens.
    const mid = w > 760 ? 392 + (w - 392) / 2 : w / 2
    const signPx = Math.min(u * 0.15, (w > 760 ? w - 392 : w) * 0.2)

    const [sky, sg] = layer(w, h, dpr)
    paintSky(sg, w, h, sea)
    const [city, cg] = layer(w, h, dpr)
    const roof = u * 0.2
    const signW = signPx * 2.75
    // Haze between the rows gives the skyline depth.
    paintRow(cg, w, sea, u, { seed: 21, low: 0.12, high: 0.42, body: ['#33265a', '#6b3f62'], lit: 0.1, rim: '#a880b52e' })
    const haze = cg.createLinearGradient(0, sea - u * 0.3, 0, sea)
    haze.addColorStop(0, '#d0708000')
    haze.addColorStop(1, '#e08a7a40')
    cg.fillStyle = haze
    cg.fillRect(0, sea - u * 0.3, w, u * 0.3)
    paintRow(cg, w, sea, u, { seed: 90, low: 0.07, high: 0.33, body: ['#15133a', '#2b1d48'], lit: 0.27, rim: '#c79bd02e', keepClear: [mid - signW * 0.62, mid + signW * 0.62, roof * 0.9] })
    paintRow(cg, w, sea, u, { seed: 5, low: 0.025, high: 0.1, body: ['#0a0a24', '#0d0b26'], lit: 0.2, rim: '#8f7bc022' })

    // The sign stands on its own roof, held up by scaffolding.
    const signY = sea - roof - signPx * 0.62
    cg.fillStyle = '#0e0d2c'
    cg.fillRect(mid - signW * 0.56, sea - roof, signW * 1.12, roof)
    const lit = random(33)
    const cell = Math.max(5, u * 0.012)
    for (let y = sea - roof + signPx * 0.5; y < sea - cell * 1.5; y += cell * 1.6)
      for (let x = mid - signW * 0.53; x < mid + signW * 0.53 - cell; x += cell * 1.25) {
        if (lit() > 0.3) continue
        cg.globalAlpha = 0.3 + lit() * 0.6
        cg.fillStyle = lit() < 0.8 ? '#ffcf82' : '#a9c8ff'
        cg.fillRect(x, y, cell * 0.72, cell * 0.85)
      }
    cg.globalAlpha = 1
    cg.fillStyle = '#d9a95a55'
    cg.fillRect(mid - signW * 0.56, sea - roof, signW * 1.12, 1.5)
    cg.strokeStyle = '#2b2752'
    cg.lineWidth = Math.max(1, signPx * 0.022)
    cg.beginPath()
    for (let i = 0; i <= 8; i++) {
      const x = mid - signW * 0.5 + (signW * i) / 8
      cg.moveTo(x, sea - roof)
      cg.lineTo(x, signY - signPx * 0.3)
      if (i < 8) {
        cg.moveTo(x, sea - roof)
        cg.lineTo(x + signW / 8, sea - roof - signPx * 0.5)
      }
    }
    cg.stroke()
    // The bulbs' own light is baked in; only the twinkle is drawn live.
    let bulbs: [number, number][] = []
    let paintedYear = 0
    const [sign, ng] = layer(w, sea, dpr)
    const paintSign = (year: number) => {
      paintedYear = year
      bulbs = textDots(String(year), signPx, Math.max(3.4, signPx * 0.052)).dots
      ng.clearRect(0, 0, w, h)
      ng.save()
      ng.translate(mid, signY)
      ng.globalAlpha = 0.5
      ng.drawImage(glowSprite('#ffb347'), -signW * 0.85, -signPx * 1.25, signW * 1.7, signPx * 2.5)
      ng.globalAlpha = 1
      ng.font = `900 ${signPx}px "Inter Variable", Inter, system-ui, sans-serif`
      ng.textAlign = 'center'
      ng.textBaseline = 'middle'
      ng.lineWidth = signPx * 0.09
      ng.lineJoin = 'round'
      ng.strokeStyle = '#1b1130'
      ng.strokeText(String(year), 0, 0)
      ng.fillStyle = '#7a4513'
      ng.fillText(String(year), 0, 0)
      const q = Math.max(1.05, signPx * 0.0165)
      for (const [x, y] of bulbs) {
        ng.fillStyle = '#ffc561'
        ng.beginPath()
        ng.arc(x, y, q * 1.25, 0, 6.3)
        ng.fill()
        ng.fillStyle = '#fff6dc'
        ng.beginPath()
        ng.arc(x, y, q * 0.7, 0, 6.3)
        ng.fill()
      }
      ng.restore()
    }

    // Water: dark, with the city's lights smeared down it.
    const [water, wg] = layer(w, h - sea, dpr)
    const paintWater = () => {
      const deep = wg.createLinearGradient(0, 0, 0, h - sea)
      deep.addColorStop(0, '#4d2b50')
      deep.addColorStop(0.35, '#1b1539')
      deep.addColorStop(1, '#070819')
      wg.fillStyle = deep
      wg.fillRect(0, 0, w, h - sea)
      const strip = 3
      for (let y = 0; y < h - sea; y += strip) {
        const k = y / (h - sea)
        const from = sea - (y + strip) * 1.7
        if (from < 0) break
        wg.globalAlpha = 0.5 * (1 - k) ** 1.1
        const shift = Math.sin(y * 0.55) * (1 + k * 7)
        for (const src of [city, sign]) wg.drawImage(src, 0, from * dpr, w * dpr, strip * 1.7 * dpr, shift, y, w, strip)
      }
      wg.globalAlpha = 1
    }

    let t = 0
    let shells: Shell[] = []
    let next = 0.4
    let state = countdown()
    let checked = 0
    let popped = !state.left
    paintSign(state.year)
    paintWater()

    const launch = (big = false) => {
      const s = u * (0.13 + Math.random() * 0.1) * (big ? 1.35 : 1)
      // Mostly either side of the sign, where they're easy to see.
      const x = w * (0.06 + Math.random() * 0.88)
      const y = Math.max(s * 0.7, sea * (0.12 + Math.random() * 0.33))
      shells.push(makeShell(x, y, sea - u * 0.05, s))
    }

    return (dt) => {
      t += dt
      if (t - checked > 0.2 || !dt) {
        checked = t
        state = countdown()
        if (state.year !== paintedYear) {
          paintSign(state.year)
          paintWater()
        }
        // Midnight, live: everything goes up at once.
        if (!state.left && !popped) {
          popped = true
          for (let i = 0; i < (light ? 5 : 12); i++) launch(true)
        }
      }
      if (!dt && !shells.length) {
        // Reduced motion: one still picture with two bursts already open.
        for (const [x, y, kind] of [[0.24, 0.26, 'willow'], [0.8, 0.2, 'peony']] as const) {
          const s = makeShell(w * x, sea * y, sea, u * 0.2, { kind })
          s.t = s.rise + 0.9
          shells.push(s)
        }
      }
      next -= dt
      if (next <= 0 && shells.length < (light ? 4 : 9)) {
        launch()
        if (Math.random() < 0.25 && shells.length < (light ? 4 : 9)) launch()
        next = state.party ? 0.35 + Math.random() * 0.7 : 1.3 + Math.random() * 2.2
      }
      for (const s of shells) s.t += dt
      if (dt) shells = shells.filter((s) => !shellDone(s))

      ctx.globalAlpha = 1
      ctx.drawImage(sky, 0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      for (const s of shells) drawShell(ctx, s)
      ctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(city, 0, 0, w, h)
      ctx.drawImage(water, 0, sea, w, h - sea)

      // Fireworks in the water, and their light on the rooftops.
      ctx.globalCompositeOperation = 'lighter'
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, sea, w, h - sea)
      ctx.clip()
      ctx.translate(Math.sin(t * 1.7) * 1.5, sea * 1.32)
      ctx.scale(1, -0.32)
      ctx.globalAlpha = 0.3
      for (const s of shells) {
        if (!light) drawShell(ctx, s, false)
        else if (s.t >= s.rise) {
          // A reflected glow instead of tracing every spark twice on phones.
          ctx.globalAlpha = .38 * (1 - (s.t - s.rise) / s.life)
          ctx.drawImage(glowSprite(s.color), s.x - s.size, s.y - s.size, s.size * 2, s.size * 2)
        }
      }
      ctx.restore()
      for (const s of shells) {
        const age = s.t - s.rise
        if (age < 0 || age > 0.9) continue
        ctx.globalAlpha = 0.16 * (1 - age / 0.9)
        const r = u * 0.55
        ctx.drawImage(glowSprite(s.color), s.x - r, sea - r * 0.55, r * 2, r * 1.1)
      }
      // Slow glints on the water.
      ctx.fillStyle = '#ffd9a0'
      for (let i = 0; i < 34; i++) {
        const v = Math.sin(t * (0.7 + (i % 5) * 0.23) + i * 2.4)
        if (v < 0.25) continue
        ctx.globalAlpha = (v - 0.25) * 0.42
        ctx.fillRect(((i * 0.6180339) % 1) * w, sea + 3 + (((i * 0.7548) % 1) ** 1.4) * (h - sea) * 0.9, 9 + (i % 4) * 6, 1.1)
      }
      ctx.globalCompositeOperation = 'source-over'

      ctx.globalAlpha = 0.93 + 0.07 * Math.sin(t * 2.1)
      ctx.drawImage(sign, 0, 0, w, sea)
      // A band of brighter bulbs chases across the year.
      ctx.globalCompositeOperation = 'lighter'
      const glow = glowSprite('#ffcf70')
      const sweep = ((t * 0.28) % 1.6) * signW * 1.4 - signW * 0.9
      for (let i = 0; i < bulbs.length; i += light ? 2 : 1) {
        const [x, y] = bulbs[i]
        const band = Math.max(0, 1 - Math.abs(x + y * 0.4 - sweep) / (signPx * 0.45))
        const spark = (i * 37) % 23 === Math.floor(t * 4) % 23 ? 0.5 : 0
        const a = Math.max(band * 0.75, spark)
        if (a < 0.05) continue
        ctx.globalAlpha = a
        const r = signPx * 0.055
        ctx.drawImage(glow, mid + x - r, signY + y - r, r * 2, r * 2)
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.font = `800 ${Math.max(10, signPx * 0.2)}px "Inter Variable", Inter, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#ffdf9f'
      ctx.fillText(state.label.split('').join('\u200a'), mid, sea - roof + signPx * 0.24)
    }
  }, { maxDpr: weak ? 1 : compact ? 1.25 : 1.5, fps: light ? 30 : 60 })
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />
}
