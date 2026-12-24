// Santa: a hat and beard fitted to the face mesh, with real swing and bounce.
import { type Pt } from './gestures'
import { drawMesh, SoftMesh } from './softbody'
import { art, shadowSprite } from './sprites'

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Spots in the artwork (1024 px wide drawings).
const BEARD = { w: 1024, h: 1200, mouthX: 512, lip: 262, chin: 560, faceWidths: 1.46 }
const HAT = { w: 1024, h: 1024, x: 474, y: 838, faceWidths: 2.08 }
/** The middle line of the hat, from the brim up over the bend and down to the pom-pom. */
const SPINE: [number, number][] = [[474, 815], [457, 646], [462, 472], [522, 312], [636, 217], [760, 247], [845, 377], [875, 500], [875, 580]]

/** How far along the hat a spot is: 0 at the brim, 1 at the pom-pom. */
function alongHat(x: number, y: number) {
  let sum = 0
  let weight = 0
  for (let i = 0; i < SPINE.length - 1; i++)
    for (let s = 0; s < 6; s++) {
      const t = s / 6
      const d = Math.hypot(SPINE[i][0] + (SPINE[i + 1][0] - SPINE[i][0]) * t - x, SPINE[i][1] + (SPINE[i + 1][1] - SPINE[i][1]) * t - y)
      const w = Math.exp(-((d / 70) ** 2)) + 1e-9 / (1 + d)
      sum += (w * (i + t)) / (SPINE.length - 1)
      weight += w
    }
  return sum / weight
}
// The brim is stuck to the head; the fur right of it is close to the pom-pom, so keep them apart.
const hatFlex = (u: number, v: number) => smooth(0.18, 1, alongHat(u * HAT.w, v * HAT.h)) * (1 - smooth(625, 700, v * HAT.h))
const beardFlex = (_u: number, v: number) => smooth(430, 1230, v * BEARD.h)

export class Santa {
  private hat = new SoftMesh(16, 16, hatFlex)
  private beard = new SoftMesh(12, 16, beardFlex)
  private fit = { x: 0, y: 0, fw: 0, ang: 0 }

  /** `pts` is the face mesh in square units; `pop` grows it in when it first appears. */
  update(pts: Pt[], pop: number, dt: number, now: number) {
    const [l, r] = pts[234].x < pts[454].x ? [pts[234], pts[454]] : [pts[454], pts[234]]
    const fw = Math.hypot(r.x - l.x, r.y - l.y)
    if (!(fw > 0.01)) return
    const ang = Math.atan2(r.y - l.y, r.x - l.x)
    const cos = Math.cos(ang)
    const sin = Math.sin(ang)
    const size = Math.max(0.02, pop)
    const breeze = Math.sin(now / 900) * 1.3 + Math.sin(now / 370) * 0.6
    // How far the nose is off centre says which way the head is turned; lean the art with it.
    const mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 }
    const turn = Math.max(-0.5, Math.min(0.5, ((pts[1].x - mid.x) * cos + (pts[1].y - mid.y) * sin) / fw))

    // ---- beard: sits from the upper lip to the chin and stretches when the mouth opens. The
    // free part hangs straight down (gravity) even when the head tilts.
    const lipX = (pts[61].x + pts[291].x) / 2
    const lipY = (pts[61].y + pts[291].y) / 2
    const local = (p: Pt) => ({ x: (p.x - lipX) * cos + (p.y - lipY) * sin, y: -(p.x - lipX) * sin + (p.y - lipY) * cos })
    const lip = local(pts[0])
    const chin = local(pts[152])
    const k = (fw * BEARD.faceWidths) / BEARD.w
    const span = Math.max(k * 0.72, Math.min(k * 1.7, (chin.y - lip.y) / (BEARD.chin - BEARD.lip)))
    this.beard.step(dt, fw, (i) => {
      const v = this.beard.uv[i * 2 + 1] * BEARD.h
      const f = this.beard.flex[i]
      const bx = (this.beard.uv[i * 2] * BEARD.w - BEARD.mouthX) * k * (1 - Math.abs(turn) * 0.25)
      const above = Math.min(0, v - BEARD.lip) * k
      const between = Math.max(0, Math.min(BEARD.chin, v) - BEARD.lip) * span
      const below = Math.max(0, v - BEARD.chin) * k
      // Down to the chin it follows the head; past it, gravity takes over.
      const cx = lip.x + bx + turn * fw * 0.12
      const cy = lip.y + above + between
      const hang = ang * (1 - 0.85 * smooth(0, 1, f * 1.4))
      return [lipX + (cx * cos - cy * sin - below * Math.sin(hang)) * size, lipY + (cx * sin + cy * cos + below * Math.cos(hang)) * size]
    }, breeze)

    // ---- hat: brim on the top of the forehead, the rest flops.
    const top = pts[10]
    const up = fw * 0.02
    const hx = top.x + sin * up
    const hy = top.y - cos * up
    const hk = (fw * HAT.faceWidths * size) / HAT.w
    this.hat.step(dt, fw, (i) => {
      const f = this.hat.flex[i]
      const x = (this.hat.uv[i * 2] * HAT.w - HAT.x) * hk
      const y = (this.hat.uv[i * 2 + 1] * HAT.h - HAT.y) * hk
      // The tip droops back toward straight down when the head tips over.
      const a = ang + Math.max(-0.5, Math.min(0.5, -ang * 0.55)) * f
      return [hx + x * Math.cos(a) - y * Math.sin(a), hy + x * Math.sin(a) + y * Math.cos(a)]
    }, breeze * 0.8)
    this.fit = { x: hx, y: hy, fw: fw * size, ang }
  }

  draw(ctx: CanvasRenderingContext2D, scale: number, light: [number, number, number], alpha = 1) {
    const { x, y, fw, ang } = this.fit
    if (!fw) return
    ctx.globalAlpha = alpha * 0.5
    // A soft shadow under the brim makes it sit on the head instead of floating over it.
    ctx.save()
    ctx.translate(x * scale, (y + fw * 0.16) * scale)
    ctx.rotate(ang)
    ctx.drawImage(shadowSprite(), -fw * 0.62 * scale, -fw * 0.13 * scale, fw * 1.24 * scale, fw * 0.3 * scale)
    ctx.restore()
    ctx.globalAlpha = alpha
    const beard = art('beard')
    const hat = art('hat')
    if (beard) drawMesh(ctx, beard, this.beard, scale, light)
    if (hat) drawMesh(ctx, hat, this.hat, scale, light)
    ctx.globalAlpha = 1
  }
}
