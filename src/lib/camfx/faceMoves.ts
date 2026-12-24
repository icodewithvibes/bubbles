// Winks and blown kisses, worked out from the face tracker's numbers. Everyone's resting face
// is different (some people's relaxed lips already read as "puckered", some eyes are narrow),
// so both are judged against how this face has looked over the last few seconds.
import { dist, straightness, type Hand, type Pt } from './gestures.ts'

export interface FaceReading {
  /** 478 face mesh points, 0..1. */
  pts: Pt[]
  /** 0..1 each: puckered lips, open jaw, and how shut each eye is. */
  pucker: number
  jaw: number
  blinkL: number
  blinkR: number
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0

export class FaceMoves {
  private past: { t: number; pucker: number; mouth: number; eyes: [number, number] }[] = []
  private winkSince = 0
  private winkCool = 0
  private lipsSince = 0
  private kissUntil = 0
  private handAt = -1e9
  private busyAt = -1e9
  private handSince = -1e9

  /**
   * Feed every tracked frame. `hands` are in square units (x times `aspect`), as in gestures.ts.
   * `wink` is set once per wink, to the outer and inner corner of the shut eye.
   */
  update(f: FaceReading, aspect: number, hands: Hand[], now: number): { wink: [number, number] | null; kissing: boolean } {
    const P = (i: number) => ({ x: f.pts[i].x * aspect, y: f.pts[i].y })
    const d = (a: number, b: number) => dist(P(a), P(b))
    const fw = d(234, 454) || 1e-6
    const eyes: [number, number] = [d(159, 145) / (d(33, 133) || 1), d(386, 374) / (d(362, 263) || 1)]
    this.past = this.past.filter((x) => now - x.t < 4000)
    const calm = this.past.filter((x) => now - x.t > 500)

    // ---- wink: one eye nearly shut while the other stays open, compared with both a moment ago.
    // Blinks shut both. Looking down or away narrows both, or makes the far eye unreliable.
    let wink: [number, number] | null = null
    const open = Math.max(0.2, median(calm.map((x) => Math.max(...x.eyes))))
    const side = eyes[0] < eyes[1] ? 0 : 1
    const shut = eyes[side]
    const other = eyes[1 - side]
    // The tracker's left/right are the person's own, so its "left" is our second eye.
    const lean = side === 0 ? f.blinkR - f.blinkL : f.blinkL - f.blinkR
    const turn = d(1, 234) / (d(1, 454) || 1e-6)
    const facing = turn > 0.45 && turn < 2.2
    const clear = shut < open * 0.36 && other > shut * 1.8 && other > open * 0.62 && lean > 0.2
    // A squinty wink never shuts the eye all the way, but the tracker leans hard to one side.
    const squinty = shut < other * 0.62 && other > 0.2 && other > open * 0.8 && lean > 0.4
    const winking = facing && f.jaw < 0.3 && (clear || squinty)
    if (!winking) this.winkSince = 0
    else {
      this.winkSince ||= now
      if (now - this.winkSince >= 90 && now > this.winkCool) {
        this.winkCool = now + 1200
        wink = side === 0 ? [33, 133] : [263, 362]
      }
    }

    // ---- kiss: either blown (a flat open hand over the lips that then moves away, which hides
    // the mouth, so the lips can't be judged), or lips pushed out that were relaxed until just
    // now. Talking, resting lips and hands passing by do neither.
    const mouth = { x: (P(13).x + P(14).x) / 2, y: (P(13).y + P(14).y) / 2 }
    const covering = hands.some((h) => {
      const palm = { x: (h[0].x + h[5].x + h[17].x) / 3, y: (h[0].y + h[5].y + h[17].y) / 3 }
      const below = (palm.y - mouth.y) / fw
      return [8, 12, 16].some((i) => dist(h[i], mouth) < fw * 0.32) && Math.abs(palm.x - mouth.x) < fw * 0.4 && below > 0.4 && below < 1.3 && [5, 9, 13, 17].every((k) => straightness(h, k) > 0.88)
    })
    if (covering) {
      if (now - this.handAt > 400) this.handSince = now
      this.handAt = now
    } else if (this.handAt - this.handSince >= 150 && now - this.handAt < 700) {
      this.kissUntil = now + 900
      this.handSince = this.handAt
    }
    // Pursed lips count when they were relaxed a moment ago, so lips that always rest that way
    // never do. They also make the mouth narrower; a pout or a stretched face doesn't. Hands up
    // means another move is going on, and people purse their lips concentrating on those.
    const wide = d(61, 291) / fw
    const loose = this.past.filter((x) => x.pucker < 0.4)
    const relaxed = loose.filter((x) => now - x.t < 1500).length >= 2
    const narrow = wide < median(loose.map((x) => x.mouth)) * 0.93
    if (hands.length) this.busyAt = now
    if (f.pucker < 0.85 || f.jaw > 0.12 || !narrow || now - this.busyAt < 500) this.lipsSince = 0
    else if (relaxed || this.lipsSince) this.lipsSince ||= now
    if (this.lipsSince && loose.length > 5 && now - this.lipsSince >= 180) this.kissUntil = now + 350
    this.past.push({ t: now, pucker: f.pucker, mouth: wide, eyes })
    return { wink, kissing: now < this.kissUntil }
  }
}
