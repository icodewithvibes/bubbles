// Runs the camera's secret effects without slowing the camera down:
//   - the live camera stays a plain <video> (the browser shows it at full smoothness),
//   - hand and face tracking runs in a background worker on small frames, one at a time,
//   - a transparent canvas over the video draws only the effects (pre-painted artwork),
//   - photos and videos combine camera + effects only when you actually take them.
import { Effects } from './effects'
import { FaceMoves } from './faceMoves'
import { detectGestures, dropDoubles, GestureGate, type Hand, type Pt } from './gestures'
import { listenForHoHoHo, type AudioFrame } from './hohoho'
import { warmUpSprites } from './sprites'
import type { FromWorker, ToWorker } from './tracker.worker'

/** Width of the frames sent for tracking. Hands get more, since fingers are small. */
const TRACK_W = { hands: 640, face: 384 }
type Role = keyof typeof TRACK_W
/** Tracking rests this many times as long as it worked, so drawing and recording get the
 *  graphics chip too. While recording the trackers also take turns. */
const REST = { preview: 0.3, recording: 2.5 }
/** Longest side of recorded videos. */
const REC_MAX = 1280

/** One worker per tracker, kept between camera openings (the models are slow to load). */
let workers: Record<Role, Worker> | null = null
function getWorkers() {
  workers ??= {
    hands: new Worker(new URL('./tracker.worker.ts', import.meta.url), { type: 'module', name: 'hands' }),
    face: new Worker(new URL('./tracker.worker.ts', import.meta.url), { type: 'module', name: 'face' }),
  }
  return workers
}

/** What the tracker sees, for the webcam tester (camlab.html). */
export type CamDebug = { type: 'tracked'; role: Role; ms: number; data: FromWorker } | { type: 'audio'; frame: AudioFrame } | { type: 'fired'; kind: string }

export class CamFx {
  readonly fx: Effects
  private video: HTMLVideoElement
  private canvas: HTMLCanvasElement
  private mirrored: () => boolean
  private gate = new GestureGate()
  private faceMoves = new FaceMoves()
  private hands: Hand[] = []
  private handsAt = 0
  /** Pictures the camera has delivered so far (or a clock, in browsers that can't say). */
  private pictures = 0
  private countsPictures = false
  private room = { at: 0, ctx: null as CanvasRenderingContext2D | null }
  private raf = 0
  private stopAudio = () => {}
  private track: Record<Role, { busy: boolean; sentAt: number; frame: number; restUntil: number }> = {
    hands: { busy: false, sentAt: 0, frame: -1, restUntil: 0 },
    face: { busy: false, sentAt: 0, frame: -1, restUntil: 0 },
  }
  private debug?: (d: CamDebug) => void
  private alive = true
  private rec: { canvas: HTMLCanvasElement; raf: number } | null = null
  private onHands = (e: MessageEvent<FromWorker>) => this.receive('hands', e.data)
  private onFace = (e: MessageEvent<FromWorker>) => this.receive('face', e.data)

  /** Pass the previous one's effects to keep them (Santa stays on after a retake). */
  constructor(video: HTMLVideoElement, canvas: HTMLCanvasElement, mirrored: () => boolean, fx = new Effects(), debug?: (d: CamDebug) => void) {
    this.video = video
    this.canvas = canvas
    this.mirrored = mirrored
    this.fx = fx
    this.debug = debug
    if (debug) fx.onFire = (kind) => debug({ type: 'fired', kind })
    getWorkers().hands.addEventListener('message', this.onHands)
    getWorkers().face.addEventListener('message', this.onFace)
    this.raf = requestAnimationFrame(this.frame)
    this.countPictures()
    // Paint the artwork while the camera warms up, so the first effect doesn't stutter.
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300))
    idle(() => this.alive && warmUpSprites())
  }

  /** Call whenever the camera stream changes (first open, switching cameras). */
  listen(stream: MediaStream) {
    this.stopAudio()
    this.stopAudio = listenForHoHoHo(stream, () => this.fx.santa(performance.now()), this.debug && ((frame) => this.debug?.({ type: 'audio', frame })))
  }

  private countPictures() {
    const v = this.video
    if (!v.requestVideoFrameCallback) return
    this.countsPictures = true
    const next = () => {
      this.pictures++
      if (this.alive) v.requestVideoFrameCallback(next)
    }
    v.requestVideoFrameCallback(next)
  }

  /** The room's light, a couple of times a second, so Santa's beard isn't glowing in the dark. */
  private lookAtRoom(now: number) {
    if (this.fx.santaSince === null || now - this.room.at < 500) return
    this.room.at = now
    if (!this.room.ctx) {
      const c = document.createElement('canvas')
      c.width = c.height = 8
      this.room.ctx = c.getContext('2d', { willReadFrequently: true })
    }
    const g = this.room.ctx
    if (!g) return
    g.drawImage(this.video, 0, 0, 8, 8)
    const px = g.getImageData(0, 0, 8, 8).data
    const sum = [0, 0, 0]
    for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k]
    this.fx.setRoom(sum.map((x) => x / 64 / 255) as [number, number, number])
  }

  // ---- tracking (each worker gets the newest camera frame as soon as it's free) ----
  private async send(role: Role) {
    const v = this.video
    const t = this.track[role]
    // Webcams can be slower than the screen; never track the same picture twice.
    const picture = this.countsPictures ? this.pictures : v.currentTime
    if (t.busy || v.readyState < 2 || !v.videoWidth || picture === t.frame) return
    const other = this.track[role === 'hands' ? 'face' : 'hands']
    if (performance.now() < (this.rec ? Math.max(t.restUntil, other.restUntil) : t.restUntil)) return
    if (this.rec && (other.busy || other.sentAt < t.sentAt)) return
    t.busy = true
    t.frame = picture
    try {
      const w = Math.min(TRACK_W[role], v.videoWidth)
      const h = Math.round((w * v.videoHeight) / v.videoWidth)
      const bitmap = await createImageBitmap(v, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' })
      if (!this.alive) return bitmap.close()
      t.sentAt = performance.now()
      const msg: ToWorker = { bitmap, t: t.sentAt }
      getWorkers()[role].postMessage(msg, [bitmap])
    } catch {
      t.busy = false
    }
  }

  private receive(role: Role, m: FromWorker) {
    if (m.type === 'ready' || m.type === 'failed') {
      if (m.type === 'failed') console.warn(`camera effects: ${role} tracking unavailable`, m.error)
      return this.debug?.({ type: 'tracked', role, ms: 0, data: m })
    }
    const now = performance.now()
    this.track[role].busy = false
    this.track[role].restUntil = now + Math.min(400, (now - this.track[role].sentAt) * (this.rec ? REST.recording : REST.preview))
    if (!this.alive) return
    this.debug?.({ type: 'tracked', role, ms: now - this.track[role].sentAt, data: m })
    const flip = this.mirrored()
    const fix = (p: Pt) => (flip ? { ...p, x: 1 - p.x } : p)
    // Measure in square units: the picture is wider than tall, so raw 0..1 distances are stretched.
    const aspect = this.video.videoWidth / this.video.videoHeight || 1
    if (m.type === 'hands') {
      const hands = dropDoubles(m.hands.map((h) => ({ ...h, pts: h.pts.map(fix).map((p) => ({ x: p.x * aspect, y: p.y })) })))
      this.hands = hands.map((h) => h.pts)
      this.handsAt = now
      const back = (p: Pt) => ({ x: p.x / aspect, y: p.y })
      const found = detectGestures(hands).map((g) => ({ ...g, ...back(g), tips: g.tips?.map(back), size: g.size / Math.min(1, aspect) }))
      const { started, held } = this.gate.update(found, now)
      this.fx.onGestures(started, held, now)
    } else if (m.type === 'face') {
      const faces = m.faces.map((f) => ({ ...f, pts: f.pts.map(fix) }))
      this.fx.onFaces(faces.map((f) => f.pts), now)
      if (faces[0]) this.fx.onFaceMoves(this.faceMoves.update(faces[0], aspect, now - this.handsAt < 400 ? this.hands : [], now), now)
    }
  }

  // ---- drawing -------------------------------------------------------------
  private frame = (now: number) => {
    if (!this.alive) return
    this.raf = requestAnimationFrame(this.frame)
    void this.send('hands')
    void this.send('face')
    const v = this.video
    if (!v.videoWidth) return
    this.lookAtRoom(now)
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
    const fit = v.classList.contains('fit') ? Math.min : Math.max
    const scale = fit(W / v.videoWidth, H / v.videoHeight)
    const vw = v.videoWidth * scale
    const vh = v.videoHeight * scale
    ctx.save()
    ctx.translate((W - vw) / 2, (H - vh) / 2)
    this.fx.draw(ctx, vw, vh, now)
    ctx.restore()
  }

  /** Camera + effects into `ctx` at w×h (the whole camera frame, mirrored like the preview). */
  compose(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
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
    const ctx = cv.getContext('2d', { alpha: false, willReadFrequently: !matchMedia('(pointer: coarse)').matches })!
    this.stopRecording()
    // One drawing is one frame of the video. Draw when the camera has a new picture, or at a
    // steady 30 a second while effects are moving; anything more only slows the recording down.
    let picture = -1
    let next = 0
    const draw = (now: number) => {
      if (!this.rec) return
      this.rec.raf = requestAnimationFrame(draw)
      const latest = this.countsPictures ? this.pictures : v.currentTime
      if (now < next - 4 || (latest === picture && !this.fx.showing)) return
      next = Math.max(next + 1000 / 30, now)
      picture = latest
      this.compose(ctx, cv.width, cv.height, now)
    }
    this.compose(ctx, cv.width, cv.height, performance.now())
    this.rec = { canvas: cv, raf: requestAnimationFrame(draw) }
    const out = cap.call(cv)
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
    workers?.hands.removeEventListener('message', this.onHands)
    workers?.face.removeEventListener('message', this.onFace)
  }
}
