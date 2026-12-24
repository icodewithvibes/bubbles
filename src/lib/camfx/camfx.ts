// Runs the camera's secret effects without slowing the camera down:
//   - the live camera stays a plain <video> (the browser shows it at full smoothness),
//   - hand and face tracking runs in a background worker on small frames, one at a time,
//   - a transparent canvas over the video draws only the effects (pre-painted artwork),
//   - photos and videos combine camera + effects only when you actually take them.
import { Effects, type Face } from './effects'
import { detectGestures, GestureGate } from './gestures'
import { listenForHoHoHo } from './hohoho'
import { warmUpSprites } from './sprites'
import type { FromWorker, ToWorker } from './tracker.worker'

/** Width of the frames sent for tracking. Small is fast and plenty for hands and faces. */
const TRACK_W = 384
/** Longest side of recorded videos. */
const REC_MAX = 1280

let worker: Worker | null = null
function getWorker() {
  worker ??= new Worker(new URL('./tracker.worker.ts', import.meta.url), { type: 'module' })
  return worker
}

export class CamFx {
  readonly fx: Effects
  private video: HTMLVideoElement
  private canvas: HTMLCanvasElement
  private mirrored: () => boolean
  private gate = new GestureGate(3)
  private raf = 0
  private stopAudio = () => {}
  private busy = false
  private turn = 0
  private sentAt = 0
  /** Dev-only numbers for checking speed: tracking passes done and their average time. */
  readonly stats = { passes: 0, totalMs: 0, maxMs: 0 }
  private alive = true
  private rec: { canvas: HTMLCanvasElement; raf: number } | null = null
  private onMessage = (e: MessageEvent<FromWorker>) => this.receive(e.data)

  /** Pass the previous one's effects to keep them (Santa stays on after a retake). */
  constructor(video: HTMLVideoElement, canvas: HTMLCanvasElement, mirrored: () => boolean, fx = new Effects()) {
    this.video = video
    this.canvas = canvas
    this.mirrored = mirrored
    this.fx = fx
    getWorker().addEventListener('message', this.onMessage)
    this.raf = requestAnimationFrame(this.frame)
    if (import.meta.env.DEV) (window as unknown as { __camfx?: CamFx }).__camfx = this
    // Paint the artwork while the camera warms up, so the first effect doesn't stutter.
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300))
    idle(() => this.alive && warmUpSprites())
  }

  /** Call whenever the camera stream changes (first open, switching cameras). */
  listen(stream: MediaStream) {
    this.stopAudio()
    this.stopAudio = listenForHoHoHo(stream, () => this.fx.santa(performance.now()))
  }

  // ---- tracking (one frame in flight at a time; the worker sets the pace) ----
  private async send() {
    const v = this.video
    if (this.busy || v.readyState < 2 || !v.videoWidth) return
    this.busy = true
    try {
      const h = Math.round((TRACK_W * v.videoHeight) / v.videoWidth)
      const bitmap = await createImageBitmap(v, { resizeWidth: TRACK_W, resizeHeight: h, resizeQuality: 'low' })
      if (!this.alive) return bitmap.close()
      // Hands and face take turns. Once Santa is on, the face goes twice as often so the hat keeps up.
      const n = this.turn++
      const santa = this.fx.santaSince !== null
      const face = santa ? n % 3 !== 0 : n % 2 === 1
      const msg: ToWorker = { type: 'frame', bitmap, t: performance.now(), hands: !face, face }
      this.sentAt = performance.now()
      getWorker().postMessage(msg, [bitmap])
    } catch {
      this.busy = false
    }
  }

  private receive(m: FromWorker) {
    if (m.type !== 'result') return
    this.busy = false
    if (!this.alive) return
    const now = performance.now()
    const took = now - this.sentAt
    this.stats.passes++
    this.stats.totalMs += took
    this.stats.maxMs = Math.max(this.stats.maxMs, took)
    const flip = this.mirrored()
    const fix = (p: { x: number; y: number }) => (flip ? { x: 1 - p.x, y: p.y } : p)
    if (m.hands) {
      const { started, held } = this.gate.update(detectGestures(m.hands.map((h) => h.map(fix))))
      this.fx.onGestures(started, held, now)
    }
    if (m.faces) {
      const faces: Face[] = m.faces.map((f) => ({ pts: f.pts.map(fix), pucker: f.pucker, jaw: f.jaw }))
      this.fx.onFaces(faces, now)
    }
  }

  // ---- drawing -------------------------------------------------------------
  private frame = (now: number) => {
    if (!this.alive) return
    this.raf = requestAnimationFrame(this.frame)
    void this.send()
    const v = this.video
    if (!v.videoWidth) return
    this.fx.update(now, v.videoWidth / v.videoHeight)
    // Match the overlay to how the video is shown (object-fit: cover crops it).
    const cw = this.canvas.clientWidth
    const ch = this.canvas.clientHeight
    if (!cw || !ch) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = Math.round(cw * dpr)
    const H = Math.round(ch * dpr)
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W
      this.canvas.height = H
    }
    const ctx = this.canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, W, H)
    const scale = Math.max(W / v.videoWidth, H / v.videoHeight)
    const vw = v.videoWidth * scale
    const vh = v.videoHeight * scale
    ctx.save()
    ctx.translate((W - vw) / 2, (H - vh) / 2)
    this.fx.draw(ctx, vw, vh, now)
    ctx.restore()
  }

  /** Camera + effects into `ctx` at w×h (the whole camera frame, mirrored like the preview). */
  private compose(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
    ctx.save()
    if (this.mirrored()) {
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(this.video, 0, 0, w, h)
    ctx.restore()
    this.fx.draw(ctx, w, h, now)
  }

  /** The current moment at the camera's full resolution, effects included, for a photo. */
  still(): HTMLCanvasElement {
    const v = this.video
    const cv = document.createElement('canvas')
    cv.width = v.videoWidth
    cv.height = v.videoHeight
    this.compose(cv.getContext('2d')!, cv.width, cv.height, performance.now())
    return cv
  }

  /**
   * A stream of camera + effects with the microphone, for recording video. Combining only
   * runs while recording. Returns null if this browser can't record a canvas.
   */
  recordingStream(stream: MediaStream): MediaStream | null {
    const v = this.video
    const cv = document.createElement('canvas')
    const cap = (cv as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream
    if (!cap || !v.videoWidth) return null
    const k = Math.min(1, REC_MAX / Math.max(v.videoWidth, v.videoHeight))
    cv.width = Math.round(v.videoWidth * k)
    cv.height = Math.round(v.videoHeight * k)
    const ctx = cv.getContext('2d')!
    this.stopRecording()
    const draw = (now: number) => {
      if (!this.rec) return
      this.rec.raf = requestAnimationFrame(draw)
      this.compose(ctx, cv.width, cv.height, now)
    }
    this.rec = { canvas: cv, raf: requestAnimationFrame(draw) }
    const out = cap.call(cv, 30)
    return new MediaStream([...out.getVideoTracks(), ...stream.getAudioTracks()])
  }

  stopRecording() {
    if (this.rec) cancelAnimationFrame(this.rec.raf)
    this.rec = null
  }

  stop() {
    this.alive = false
    cancelAnimationFrame(this.raf)
    this.stopRecording()
    this.stopAudio()
    worker?.removeEventListener('message', this.onMessage)
  }
}
