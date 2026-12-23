import { useRef } from 'react'

import { useLocal } from '@/lib/local'
import { useStore } from '@/store'
import village from './village.webp'
import colorful from './village-color.webp'
import reindeer from './reindeer.webp'
import sleigh from './sleigh.webp'
import { SnowStorm } from './snowstorm'
import { Grinch } from './grinch'

// Both images are small transparent WebPs, decoded once for the entire team.
let team: { deer: HTMLImageElement; santa: HTMLImageElement } | undefined
function loadTeam() {
  if (team) return
  const deer = new Image()
  const santa = new Image()
  deer.src = reindeer
  santa.src = sleigh
  team = { deer, santa }
}

// Each frame of the atlas has slightly different margins. Align the harness,
// not the hooves, to the same point through all four phases of the gallop.
const anchors = [[.54, .51], [.53, .50], [.53, .48], [.55, .51]]
export function drawFlight(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const progress = (t % 54) / 19
  if (progress >= 1 || !team?.deer.naturalWidth || !team.santa.naturalWidth) return
  const { deer, santa } = team
  const cell = deer.naturalWidth / 2
  const size = Math.min(52, h * .11, Math.max(26, w * .046))
  const width = 11.2 * size
  const x = (w + width) * progress - width
  const y = h * (.16 - .07 * progress) + Math.sin(t * 1.65) * size * .09
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.rotate(-.045 + .012 * Math.sin(t * 1.65))
  ctx.strokeStyle = '#eed098'
  ctx.lineWidth = .024
  let lastX = 1.87
  let lastY = -.08
  for (let i = 0; i < 8; i++) {
    const phase = (t * 1.55 + i * .13) % 1
    const frame = Math.floor(phase * 4)
    const [ax, ay] = anchors[frame]
    const cx = 3.02 + i * 1.075
    const cy = Math.sin(phase * 2 * Math.PI) * .046 - .04
    ctx.beginPath()
    ctx.moveTo(lastX, lastY)
    ctx.quadraticCurveTo((cx + lastX) / 2, (lastY + cy) / 2 + .16, cx, cy)
    ctx.stroke()
    ctx.drawImage(deer, (frame % 2) * cell, Math.floor(frame / 2) * cell, cell, cell, cx - ax, cy - ay, 1, 1)
    if (i === 7) {
      ctx.fillStyle = '#ff3751'
      ctx.beginPath()
      ctx.arc(cx + .92 - ax, cy + .378 - ay, .044, 0, 2 * Math.PI)
      ctx.fill()
    }
    lastX = cx
    lastY = cy
  }
  ctx.drawImage(santa, 0, -.59, 2.42, 1.21)
  ctx.restore()
}

// Pixel positions in the two village backgrounds. Keep the glow on the bulbs
// at every pane size, with the same warm star and lanterns in both modes.
const white = [
  [1073, 286], [1114, 321], [1039, 356], [1090, 397], [1003, 426],
  [1146, 454], [1049, 478], [1192, 522], [976, 557], [1096, 608],
  [1211, 655], [950, 678], [1040, 727], [1249, 753],
]
const colors = [
  [1083, 278, '#ff223a'], [1100, 297, '#00ff94'], [1046, 289, '#308eff'],
  [1128, 345, '#ffa123'], [1009, 421, '#ff2342'], [1124, 414, '#00ff94'],
  [1053, 489, '#397dff'], [1169, 462, '#ff369f'], [1035, 551, '#ff2331'],
  [1093, 556, '#18fe86'], [1169, 631, '#398cff'], [990, 574, '#ffbd32'],
  [1126, 620, '#ff3984'], [964, 706, '#00ff94'], [1071, 741, '#ff2727'],
  [1218, 741, '#3590ff'], [1189, 725, '#ff499a'], [1148, 715, '#ffc023'],
]
const lamps = [[543, 770], [797, 753], [1550, 619], [288, 695]]
// Draw the glints on the existing snow canvas. This shares its frame cap,
// reduced-motion and tab visibility handling instead of animating 23 layers.
const glows = new Map<string, HTMLCanvasElement>()
function glow(color: string) {
  const cached = glows.get(color)
  if (cached) return cached
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 96
  const ctx = sprite.getContext('2d')!
  const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  g.addColorStop(0, '#fff')
  g.addColorStop(.07, '#ffeac8')
  g.addColorStop(.23, color + 'ad')
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 96, 96)
  glows.set(color, sprite)
  return sprite
}

function lights(bulbs: (string | number)[][]) {
  return [[1075, 193], ...bulbs, ...lamps].map(([x, y, color], i) => ({
    x: Number(x), y: Number(y), color: String(color ?? '#ffb957'),
    radius: i === 0 ? 52 : 17, period: 3.4 + (i % 5) * .67, offset: i * 1.73,
  }))
}
const multiLights = lights(colors)
const warmLights = lights(white)

function drawLights(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, warm: boolean) {
  // Match the uncropped .xm-landscape, including its portrait vertical offset.
  const scale = Math.min(w / 1672, h / 941)
  const left = (w - 1672 * scale) * .5
  const top = (h - 941 * scale) * .65
  for (const light of warm ? warmLights : multiLights) {
    const phase = (t + light.offset) * 2 * Math.PI / light.period
    const pulse = (.5 - .5 * Math.cos(phase * 2)) * (.7 + .3 * Math.sin(phase))
    const r = light.radius * scale * (.7 + .45 * pulse)
    ctx.globalAlpha = .08 + .87 * pulse
    ctx.drawImage(glow(light.color), left + light.x * scale - r, top + light.y * scale - r, r * 2, r * 2)
  }
  ctx.globalAlpha = 1
}

export function ChristmasScene() {
  const warm = useLocal((s) => s.warmLights)
  const chat = useStore((s) => s.route.view === 'chat')
  const elapsed = useRef(0)
  return (
    <div className="xm-scene" style={{ backgroundImage: `url("${warm ? village : colorful}")` }}>
      <div className="xm-landscape" />
      <div className="xm-moonlight" />
      <SnowStorm key={String(warm)} density={.96} pile fps={60} sky={(ctx, w, h, dt) => {
        drawLights(ctx, w, h, elapsed.current, warm)
        if (!dt) return
        loadTeam()
        elapsed.current += dt
        drawFlight(ctx, w, h, elapsed.current)
      }} />
      {chat && <Grinch />}
    </div>
  )
}

export function ChristmasParticles() {
  return <><SnowStorm density={.58} pile fps={60} /><Grinch /></>
}
