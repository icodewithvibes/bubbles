// Artwork for the camera effects. The big pieces are 3D renders made by src/dev/camfx-art.html
// and loaded as pictures; glows and glints are painted here once. Either way, drawing a frame
// is only stamping finished pictures, which is far cheaper than drawing glows live.
import beardUrl from '@/assets/camfx/beard.webp'
import cloudUrl from '@/assets/camfx/cloud.webp'
import hatUrl from '@/assets/camfx/hat.webp'
import heartUrl from '@/assets/camfx/heart.webp'
import spin0Url from '@/assets/camfx/spin0.webp'
import spin1Url from '@/assets/camfx/spin1.webp'

type Canvas = HTMLCanvasElement | OffscreenCanvas
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const URLS = { beard: beardUrl, cloud: cloudUrl, hat: hatUrl, heart: heartUrl, spin0: spin0Url, spin1: spin1Url }
export type ArtName = keyof typeof URLS
const pictures = new Map<ArtName, HTMLImageElement | null>()

/** A finished picture, or null while it's still loading. */
export function art(name: ArtName): HTMLImageElement | null {
  const got = pictures.get(name)
  if (got !== undefined) return got
  pictures.set(name, null)
  const img = new Image()
  img.src = URLS[name]
  img.decode().then(
    () => pictures.set(name, img),
    () => setTimeout(() => pictures.delete(name), 2000), // offline for a moment: try again later
  )
  return null
}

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

// ---- light (drawn additively) ---------------------------------------------
/** Glow colours, as "r,g,b". */
export const GLOWS = { white: '255,255,255', gold: '255,196,84', pink: '255,70,130', blue: '96,170,255', violet: '176,110,255', mint: '90,240,200' }
export type Glow = keyof typeof GLOWS
/** A soft round light. 128px. */
export function glowSprite(c: Glow): Canvas {
  return sprite(`glow-${c}`, 128, 128, (g, w) => {
    const m = w / 2
    const gr = g.createRadialGradient(m, m, 0, m, m, m)
    for (let i = 0; i <= 10; i++) gr.addColorStop(i / 10, `rgba(${GLOWS[c]},${(Math.pow(1 - i / 10, 2.6) * 0.9).toFixed(3)})`)
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
  })
}

/** A glint of light the way a camera lens catches it: hot core, long and short rays. 256px. */
export function glintSprite(c: Glow): Canvas {
  return sprite(`glint-${c}`, 256, 256, (g, w) => {
    const m = w / 2
    g.globalCompositeOperation = 'lighter'
    const ray = (angle: number, len: number, thick: number, strength: number, color: string) => {
      g.save()
      g.translate(m, m)
      g.rotate(angle)
      g.scale(1, thick)
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, len)
      for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, `rgba(${color},${(strength * Math.pow(1 - i / 8, 2.4)).toFixed(3)})`)
      g.fillStyle = gr
      g.beginPath()
      g.arc(0, 0, len, 0, 7)
      g.fill()
      g.restore()
    }
    ray(0, m * 0.55, 1, 0.5, GLOWS[c])
    for (const [a, l, t] of [[0, 1, 0.045], [Math.PI / 2, 1, 0.045], [Math.PI / 4, 0.42, 0.07], [-Math.PI / 4, 0.42, 0.07]]) {
      ray(a, m * l, t * 1.9, 0.75, GLOWS[c])
      ray(a, m * l * 0.86, t * 0.7, 1, GLOWS.white)
    }
    ray(0, m * 0.2, 1, 1, GLOWS.white)
  })
}

/** A thin bright ring that spreads out from a burst. 256px. */
export function ringSprite(): Canvas {
  return sprite('ring', 256, 256, (g, w) => {
    const m = w / 2
    const gr = g.createRadialGradient(m, m, m * 0.6, m, m, m)
    gr.addColorStop(0, 'rgba(255,214,130,0)')
    gr.addColorStop(0.62, 'rgba(255,214,130,.28)')
    gr.addColorStop(0.82, 'rgba(255,246,220,.95)')
    gr.addColorStop(1, 'rgba(255,214,130,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
  })
}

/** A soft dark smudge, for shadows. 128px. */
export function shadowSprite(): Canvas {
  return sprite('shadow', 128, 128, (g, w) => {
    const m = w / 2
    const gr = g.createRadialGradient(m, m, 0, m, m, m)
    gr.addColorStop(0, 'rgba(20,8,12,.85)')
    gr.addColorStop(0.5, 'rgba(20,8,12,.45)')
    gr.addColorStop(1, 'rgba(20,8,12,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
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

/** Load and paint everything ahead of time, so the first effect doesn't stutter. */
export function warmUpSprites() {
  for (const n of Object.keys(URLS) as ArtName[]) art(n)
  for (const c of Object.keys(GLOWS) as Glow[]) (glowSprite(c), glintSprite(c))
  ringSprite()
  shadowSprite()
  flakeSprite()
  snowDotSprite()
}
