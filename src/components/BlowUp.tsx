// The end of Christmas: 3, 2, 1, and the whole app blows apart. The village breaks
// into shards, the real buttons and chats are thrown off the screen, gold sparks
// spell the year, and everything lands back in the New Year's theme.
import { closeModal, get, openModal } from '@/store'
import { countdown } from '@/lib/newyear'
import { useLocal } from '@/lib/local'
import { applyTheme } from '@/themes'
import { drawShell, glowSprite, makeShell, shellDone, type Shell } from './backgrounds/fireworks'
import lantern from './backgrounds/lantern.webp'
import { textDots } from './backgrounds/newyear'
import sleighUrl from './backgrounds/sleigh.webp'
import colorful from './backgrounds/village-color.webp'
import village from './backgrounds/village.webp'
import { openSettings } from './Dialogs'

const BOOM = 2.1
const SPELL = BOOM + 0.9
const BURST = SPELL + 2.3
const END = BURST + 1.7

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image()
    im.onload = () => done(im)
    im.onerror = () => done(null)
    im.src = src
  })

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

interface Chunk {
  img: CanvasImageSource
  w: number
  h: number
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vr: number
  /** Tumbling toward and away from you. */
  flip: number
  vf: number
}

function sprite(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w * 2
  c.height = h * 2
  const g = c.getContext('2d')!
  g.scale(2, 2)
  draw(g)
  return { img: c, w, h }
}

function ornament(color: string, dark: string) {
  return sprite(44, 52, (g) => {
    g.fillStyle = '#e9c56c'
    g.fillRect(17, 3, 10, 8)
    const b = g.createRadialGradient(15, 22, 2, 22, 30, 21)
    b.addColorStop(0, '#ffffff')
    b.addColorStop(0.22, color)
    b.addColorStop(1, dark)
    g.fillStyle = b
    g.beginPath()
    g.arc(22, 30, 20, 0, 6.3)
    g.fill()
    g.strokeStyle = '#ffffff70'
    g.lineWidth = 2
    g.beginPath()
    g.ellipse(22, 31, 19, 5, 0, 0.1, 3.04)
    g.stroke()
  })
}

const cane = () =>
  sprite(40, 70, (g) => {
    const path = () => {
      g.beginPath()
      g.moveTo(28, 64)
      g.lineTo(28, 20)
      g.arc(18, 20, 10, 0, Math.PI, true)
      g.lineTo(8, 27)
    }
    g.lineCap = 'round'
    g.lineWidth = 9
    g.strokeStyle = '#fff'
    path()
    g.stroke()
    g.strokeStyle = '#e02646'
    g.lineCap = 'butt'
    g.setLineDash([7, 7])
    path()
    g.stroke()
  })

const gift = (paper: string, ribbon: string) =>
  sprite(48, 52, (g) => {
    g.fillStyle = paper
    g.fillRect(5, 18, 38, 31)
    g.fillStyle = '#0003'
    g.fillRect(5, 18, 38, 5)
    g.fillStyle = paper
    g.fillRect(2, 11, 44, 9)
    g.fillStyle = ribbon
    g.fillRect(20, 11, 8, 38)
    g.strokeStyle = ribbon
    g.lineWidth = 4
    g.beginPath()
    g.ellipse(16, 8, 7, 4, 0.5, 0, 6.3)
    g.ellipse(32, 8, 7, 4, -0.5, 0, 6.3)
    g.stroke()
  })

const star = () =>
  sprite(56, 56, (g) => {
    const f = g.createLinearGradient(0, 0, 56, 56)
    f.addColorStop(0, '#fffbe0')
    f.addColorStop(1, '#ffb52e')
    g.fillStyle = f
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 11 : 27
      g.lineTo(28 + r * Math.sin((i * Math.PI) / 5), 28 - r * Math.cos((i * Math.PI) / 5))
    }
    g.fill()
  })

/** Cut a picture (placed at `r` on screen, cropped to fill it) into jagged pieces. */
function shatter(im: HTMLImageElement, r: DOMRect, ox: number, oy: number): Chunk[] {
  const nx = Math.max(3, Math.min(11, Math.round(r.width / 115)))
  const ny = Math.max(3, Math.min(8, Math.round(r.height / 115)))
  const cw = r.width / nx
  const ch = r.height / ny
  const pts: [number, number][][] = []
  for (let j = 0; j <= ny; j++) {
    pts.push([])
    for (let i = 0; i <= nx; i++) pts[j].push([i * cw + (i % nx ? rnd(-0.32, 0.32) * cw : 0), j * ch + (j % ny ? rnd(-0.32, 0.32) * ch : 0)])
  }
  const fit = Math.max(r.width / im.naturalWidth, r.height / im.naturalHeight)
  const iw = im.naturalWidth * fit
  const ih = im.naturalHeight * fit
  const out: Chunk[] = []
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i]
      // Two triangles per cell, split either way.
      for (const tri of Math.random() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        const x0 = Math.min(...tri.map((p) => p[0])) - 2
        const y0 = Math.min(...tri.map((p) => p[1])) - 2
        const w = Math.max(...tri.map((p) => p[0])) + 2 - x0
        const h = Math.max(...tri.map((p) => p[1])) + 2 - y0
        const cv = document.createElement('canvas')
        cv.width = Math.ceil(w)
        cv.height = Math.ceil(h)
        const g = cv.getContext('2d')!
        g.beginPath()
        for (const p of tri) g.lineTo(p[0] - x0, p[1] - y0)
        g.closePath()
        g.save()
        g.clip()
        g.drawImage(im, (r.width - iw) / 2 - x0, (r.height - ih) / 2 - y0, iw, ih)
        g.restore()
        // A bright edge, like broken glass.
        g.strokeStyle = '#e8f3ffb0'
        g.lineWidth = 1.4
        g.stroke()
        const x = r.left + x0 + w / 2
        const y = r.top + y0 + h / 2
        const dx = x - ox
        const dy = y - oy
        const dist = Math.hypot(dx, dy) || 1
        const push = rnd(420, 980) * (0.55 + 260 / (dist + 260))
        out.push({ img: cv, w, h, x, y, vx: (dx / dist) * push + rnd(-90, 90), vy: (dy / dist) * push - rnd(80, 360), rot: 0, vr: rnd(-6, 6), flip: 0, vf: rnd(-9, 9) })
      }
    }
  return out
}

const PIECES = '.rail > *, .sb-head > *, .sb-search, .sidebar .banner, .nav-row, .chat-row, .user-panel > *, .chat-head > *, .msg, .composer, .fr-head > *, .fr-row, .fr-empty > *, .an-card, .details > *'

/** Throw the real interface away from the blast, then spring it back in. */
function fling(ox: number, oy: number) {
  const list = [...document.querySelectorAll<HTMLElement>(PIECES)]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth)
    .slice(0, 60)
  const total = (BURST - BOOM + 0.95) * 1000
  return list.map(({ el, r }, i) => {
    const dx = r.left + r.width / 2 - ox
    const dy = r.top + r.height / 2 - oy
    const d = Math.hypot(dx, dy) || 1
    const far = rnd(380, 760)
    const gone = `translate(${(dx / d) * far + rnd(-80, 80)}px, ${(dy / d) * far + rnd(-60, 160)}px) rotate(${rnd(-160, 160)}deg) scale(${rnd(0.5, 1.5)})`
    const back = (BURST - BOOM - 0.05 + (i % 12) * 0.025) * 1000
    return el.animate(
      [
        { transform: 'none', opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' },
        { transform: gone, opacity: 0, offset: 0.17 },
        { transform: 'translateY(46px) scale(.8)', opacity: 0, offset: back / total, easing: 'cubic-bezier(.2,1.5,.4,1)' },
        { transform: 'none', opacity: 1 },
      ],
      { duration: total },
    )
  })
}

/** Jagged light leaking out of the tree before it goes. */
function crack(ox: number, oy: number, a: number, len: number) {
  const pts: [number, number][] = [[ox, oy]]
  let ang = a
  for (let d = 0; d < len;) {
    const s = rnd(18, 52)
    d += s
    ang = a + rnd(-0.55, 0.55)
    const p = pts[pts.length - 1]
    pts.push([p[0] + Math.cos(ang) * s, p[1] + Math.sin(ang) * s])
  }
  return pts
}

function Card() {
  const c = countdown()
  return (
    <div className="ny-card" role="dialog" aria-modal="true" aria-label="New Year's theme" data-agent="modal">
      <div className="ny-rays" aria-hidden />
      <b className="ny-year">{c.year}</b>
      <h2>{c.left ? 'Christmas went out with a bang' : 'Happy New Year!'}</h2>
      <p>
        {c.left ? <>Bubbles is dressed up for New Year’s Eve now. The sign in the city counts down to midnight.</> : <>Bubbles is dressed up for the new year.</>} You can change your theme any time in Settings.
      </p>
      <button className="btn btn-primary" onClick={closeModal} data-agent="modal-close">
        {c.left ? `Bring on ${c.year}` : 'Let’s go'}
      </button>
      <button className="link" onClick={() => openSettings()}>
        Choose another theme
      </button>
    </div>
  )
}

/** Plays once. `swapped` runs at the moment the theme changes; resolves when the card is up. */
export async function blowUpChristmas(swapped: () => void) {
  const showCard = () => {
    if (!get().modal) openModal(<Card />)
  }
  const swap = () => {
    applyTheme('newyear')
    swapped()
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    swap()
    return showCard()
  }
  const [pic, narrow, sleigh] = await Promise.all([load(useLocal.getState().warmLights ? village : colorful), load(lantern), load(sleighUrl)])

  const cv = document.createElement('canvas')
  cv.className = 'blowup'
  const dpr = Math.min(devicePixelRatio || 1, 1.5)
  // Not innerWidth: on phones that grows when anything pokes past the edge, as the shaking app does.
  const page = document.documentElement
  const w = page.clientWidth
  const h = page.clientHeight
  page.classList.add('blowing-up')
  cv.width = w * dpr
  cv.height = h * dpr
  document.body.append(cv)
  const ctx = cv.getContext('2d')!

  // Start from the star on top of the tree when the village is showing.
  const land = [...document.querySelectorAll('.xm-landscape')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 80 && r.right > 0 && r.left < w - 40)
  const list = document.querySelector('.sidebar')?.getBoundingClientRect()
  const ox = land ? land.left + (land.width * 1075) / 1672 : w / 2
  const oy = land ? Math.max(40, land.top + (land.height * 193) / 941) : h * 0.42

  const cracks = Array.from({ length: 13 }, (_, i) => crack(ox, oy, (i / 13) * 6.283 + rnd(-0.15, 0.15), Math.hypot(w, h) * rnd(0.35, 0.7)))
  const unit = Math.min(w, h, 900)
  const chunks: Chunk[] = []
  if (pic && land) chunks.push(...shatter(pic, land, ox, oy))
  if (narrow && list && list.width && list.right > 0) chunks.push(...shatter(narrow, list, ox, oy))
  if (!chunks.length && pic) chunks.push(...shatter(pic, new DOMRect(0, 0, w, h), ox, oy))
  const bits = [ornament('#ff3f5f', '#7d0420'), ornament('#2fd08a', '#054a31'), ornament('#ffcb52', '#8b5207'), ornament('#58a6ff', '#0a2f78'), cane(), gift('#d32446', '#ffe08a'), gift('#1c8f62', '#fff'), star()]
  const small = Math.max(0.62, Math.min(1, unit / 760))
  for (let i = 0; i < Math.round(80 * small); i++) {
    const b = bits[i % bits.length]
    const a = rnd(0, 6.283)
    const v = rnd(260, 1150)
    const s = rnd(0.55, 1.35) * small
    chunks.push({ img: b.img, w: b.w * s, h: b.h * s, x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 330, rot: rnd(0, 6), vr: rnd(-9, 9), flip: 0, vf: 0 })
  }
  // He's fine. He's been through worse.
  if (sleigh) chunks.push({ img: sleigh, w: 230 * small, h: 115 * small, x: ox, y: oy, vx: ox > w / 2 ? -330 : 330, vy: -720, rot: 0, vr: 5.5, flip: 0, vf: 0 })

  // Sparks: straight from their age, one stroke per color.
  const sparks = ['#ffffff', '#ffd77a', '#ff8d4a', '#ff4d6d'].map((color) => ({ color, p: Array.from({ length: 70 }, () => [rnd(0, 6.283), rnd(0.15, 1) ** 0.7] as const) }))
  const smoke = Array.from({ length: 22 }, () => ({ a: rnd(0, 6.283), v: rnd(0.15, 1), r: rnd(0.1, 0.24) * unit }))
  const puff = glowSprite('#d8a48c')

  const year = String(countdown().year)
  const px = Math.min(w * 0.33, h * 0.34, 330)
  const { dots } = textDots(year, px, Math.max(5, px / 34))
  const cx = w / 2
  const cy = h * 0.44
  const gold = dots.map(([x, y]) => ({ x: cx + x, y: cy + y, a: rnd(0, 6.283), v: rnd(0.3, 1) * Math.max(w, h) * 0.6, delay: rnd(0, 0.45), ph: rnd(0, 6.283) }))
  const spark = glowSprite('#ffc04a')

  const quake = [document.getElementById('app'), document.querySelector<HTMLElement>('.theme-bg')].filter((e): e is HTMLElement => !!e)
  let flung: Animation[] = []
  let shells: Shell[] = []
  let nextShell = SPELL - 0.2
  let boomed = false
  let burst = false
  let t = 0
  let skipped = false

  return new Promise<void>((done) => {
    const boom = () => {
      boomed = true
      for (const e of quake) e.style.transform = ''
      flung = fling(ox, oy)
      swap()
    }
    const finish = () => {
      window.removeEventListener('resize', turned)
      window.removeEventListener('keydown', key)
      cv.remove()
      page.classList.remove('blowing-up')
      showCard()
      done()
    }
    // Tap, Esc or turning the phone jumps to the end, never leaving Christmas half gone.
    const skip = () => {
      skipped = true
    }
    // Only a real change: phone address bars and keyboards resize the height all the time.
    const turned = () => Math.abs(page.clientWidth - w) > 60 && skip()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && skip()
    cv.addEventListener('pointerdown', skip)
    window.addEventListener('resize', turned)
    window.addEventListener('keydown', key)

    const charge = () => {
      const k = t / BOOM
      const amp = 1 + 13 * k * k
      const jolt = `translate(${rnd(-amp, amp)}px, ${rnd(-amp, amp)}px) rotate(${rnd(-0.05, 0.05) * amp}deg)`
      for (const e of quake) e.style.transform = jolt
      ctx.fillStyle = '#04030f'
      ctx.globalAlpha = 0.5 * k
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      const r = unit * (0.12 + 0.75 * k * k) * (1 + 0.1 * Math.sin(t * 40))
      ctx.globalAlpha = 0.35 + 0.65 * k
      ctx.drawImage(glowSprite('#ff9d45'), ox - r, oy - r, r * 2, r * 2)
      ctx.lineJoin = 'round'
      for (const [i, c] of cracks.entries()) {
        const grow = Math.max(0, Math.min(1, (k - 0.18 - (i % 5) * 0.06) / 0.55))
        const n = grow * (c.length - 1)
        if (n <= 0) continue
        ctx.beginPath()
        ctx.moveTo(c[0][0], c[0][1])
        for (let j = 1; j <= Math.floor(n); j++) ctx.lineTo(c[j][0], c[j][1])
        const f = Math.floor(n)
        if (f < c.length - 1) ctx.lineTo(c[f][0] + (c[f + 1][0] - c[f][0]) * (n - f), c[f][1] + (c[f + 1][1] - c[f][1]) * (n - f))
        for (const [lw, a, col] of [[16, 0.13, '#ff7a2e'], [6, 0.35, '#ffb14d'], [1.8, 1, '#fffbe6']] as const) {
          ctx.lineWidth = lw * (0.6 + k)
          ctx.globalAlpha = a * (0.7 + 0.3 * Math.random())
          ctx.strokeStyle = col
          ctx.stroke()
        }
      }
      ctx.globalCompositeOperation = 'source-over'
      // 3, 2, 1
      const beat = BOOM / 3
      const n = 3 - Math.floor(t / beat)
      const p = (t % beat) / beat
      if (n > 0) {
        ctx.save()
        ctx.translate(w / 2, h / 2)
        const s = 1 + 0.9 * (1 - Math.min(1, p * 4)) ** 2 + p * 0.08
        ctx.scale(s, s)
        ctx.globalAlpha = Math.min(1, p * 7) * (p > 0.8 ? (1 - p) / 0.2 : 1)
        ctx.font = `900 ${unit * 0.42}px "Inter Variable", Inter, system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        ctx.lineWidth = unit * 0.022
        ctx.strokeStyle = '#2a0a12'
        ctx.strokeText(String(n), 0, 0)
        const f = ctx.createLinearGradient(0, -unit * 0.2, 0, unit * 0.2)
        f.addColorStop(0, '#fff8dc')
        f.addColorStop(1, '#ffb43a')
        ctx.fillStyle = f
        ctx.fillText(String(n), 0, 0)
        ctx.restore()
      }
    }

    const aftermath = (dt: number) => {
      const b = t - BOOM
      // Dim the city while the year is being spelled out.
      const dim = Math.min(1, Math.max(0, (t - SPELL + 0.4) / 0.6)) * (1 - Math.min(1, Math.max(0, (t - BURST) / 0.8)))
      ctx.globalAlpha = 0.62 * dim
      ctx.fillStyle = '#050418'
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      if (b < 2.4) {
        for (const s of smoke) {
          const d = unit * 0.85 * s.v * (1 - Math.exp(-2.6 * b))
          const r = s.r * (1 + b * 1.5)
          ctx.globalAlpha = 0.2 * (1 - b / 2.4)
          ctx.drawImage(puff, ox + Math.cos(s.a) * d - r, oy + Math.sin(s.a) * d - b * 34 - r, r * 2, r * 2)
        }
      }
      if (b < 1.5) {
        ctx.lineCap = 'round'
        const reach = Math.max(w, h) * 0.95
        for (const g of sparks) {
          ctx.beginPath()
          for (const [a, v] of g.p) {
            const at = (q: number) => [ox + Math.cos(a) * v * reach * (1 - Math.exp(-2.8 * q)), oy + Math.sin(a) * v * reach * (1 - Math.exp(-2.8 * q)) + 260 * q * q]
            const p1 = at(b)
            const p0 = at(Math.max(0, b - 0.07))
            ctx.moveTo(p0[0], p0[1])
            ctx.lineTo(p1[0], p1[1])
          }
          ctx.globalAlpha = (1 - b / 1.5) ** 0.8
          ctx.lineWidth = 3.2 * small
          ctx.strokeStyle = g.color
          ctx.stroke()
        }
      }
      for (const [delay, col] of [[0, '#ffffff'], [0.12, '#ffb35c']] as const) {
        const q = (b - delay) / 0.95
        if (q <= 0 || q >= 1) continue
        ctx.globalAlpha = (1 - q) ** 1.5
        ctx.strokeStyle = col
        ctx.lineWidth = 34 * (1 - q) + 1
        ctx.beginPath()
        ctx.arc(ox, oy, Math.hypot(w, h) * (1 - (1 - q) ** 2.4), 0, 6.3)
        ctx.stroke()
      }
      ctx.globalCompositeOperation = 'source-over'
      const slow = Math.exp(-0.55 * dt)
      for (const c of chunks) {
        c.vy += 1050 * dt
        c.vx *= slow
        c.x += c.vx * dt
        c.y += c.vy * dt
        c.rot += c.vr * dt
        c.flip += c.vf * dt
        if (c.y > h + 200) continue
        ctx.setTransform(dpr, 0, 0, dpr, c.x * dpr, c.y * dpr)
        ctx.rotate(c.rot)
        ctx.scale(Math.cos(c.flip), 1)
        ctx.globalAlpha = 1
        ctx.drawImage(c.img, -c.w / 2, -c.h / 2, c.w, c.h)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      ctx.globalCompositeOperation = 'lighter'
      if (t > nextShell && t < BURST) {
        const s = unit * rnd(0.14, 0.24)
        shells.push(makeShell(rnd(0.08, 0.92) * w, rnd(0.1, 0.34) * h, h, s, { rise: 0.55 }))
        nextShell = t + rnd(0.16, 0.36)
      }
      for (const s of shells) {
        s.t += dt
        ctx.globalAlpha = 1 - Math.max(0, (t - BURST - 0.6) / (END - BURST - 0.6))
        if (ctx.globalAlpha > 0) drawShell(ctx, s)
      }
      shells = shells.filter((s) => !shellDone(s))

      // Gold sparks fly in, hold the year, then burst.
      if (t > SPELL) {
        const q = px / 34
        for (const g of gold) {
          const inn = Math.min(1, Math.max(0, (t - SPELL - g.delay) / 0.85))
          if (!inn) continue
          const e = 1 - (1 - inn) ** 3
          let x = g.x + Math.cos(g.a + (1 - e) * 1.6) * g.v * (1 - e)
          let y = g.y + Math.sin(g.a + (1 - e) * 1.6) * g.v * (1 - e)
          let a = inn
          if (t > BURST) {
            const o = t - BURST
            const f = (1 - Math.exp(-3 * o)) * g.v * 0.75
            x = g.x + (g.x - cx) * 0.5 * (1 - Math.exp(-3 * o)) + Math.cos(g.a) * f
            y = g.y + Math.sin(g.a) * f + 240 * o * o
            a = Math.max(0, 1 - o / 1.25)
          }
          if (!a) continue
          const tw = 0.72 + 0.28 * Math.sin(t * 11 + g.ph)
          // Loose sparks glow; packed into the numbers they shrink, or it all turns white.
          const tight = t > BURST ? 0 : e ** 6
          const r = q * (2.1 + tw * 0.9) * (1 - 0.32 * tight)
          ctx.globalAlpha = a * tw * (1 - 0.05 * tight)
          ctx.drawImage(spark, x - r, y - r, r * 2, r * 2)
        }
        if (t > BURST && !burst) {
          burst = true
          for (const [x, kind] of [[0.2, 'willow'], [0.5, 'peony'], [0.8, 'willow']] as const) shells.push(makeShell(w * x, h * 0.32, h, unit * 0.36, { kind, rise: 0 }))
        }
      }
      ctx.globalCompositeOperation = 'source-over'
      const flash = b < 0.1 ? 1 : Math.max(0, 1 - (b - 0.1) / 0.6) ** 1.6
      if (flash > 0) {
        ctx.globalAlpha = flash
        ctx.fillStyle = '#fffaf0'
        ctx.fillRect(0, 0, w, h)
      }
    }

    let last = performance.now()
    const frame = (now: number) => {
      // Slow frames stretch the show instead of skipping parts of it.
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      t += dt
      if (skipped) {
        if (!boomed) swap()
        for (const e of quake) e.style.transform = ''
        for (const a of flung) a.cancel()
        return finish()
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1
      ctx.clearRect(0, 0, w, h)
      if (t < BOOM) charge()
      else {
        if (!boomed) boom()
        aftermath(dt)
      }
      if (t >= END) return finish()
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
}
