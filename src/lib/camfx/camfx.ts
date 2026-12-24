// Runs the camera's secret effects: draws the live camera into a canvas, tracks hands and
// faces with MediaPipe (on the device, nothing is uploaded), listens for "ho ho ho", and draws
// the effects on top. Photos and videos are taken from this canvas, so the effects are saved.
import type { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import { Effects, type Face } from './effects'
import { detectGestures, GestureGate, type Hand } from './gestures'
import { listenForHoHoHo } from './hohoho'

// Keep in step with the @mediapipe/tasks-vision version in package.json.
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
const MODELS = 'https://storage.googleapis.com/mediapipe-models'
const HAND_MODEL = `${MODELS}/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task`
const FACE_MODEL = `${MODELS}/face_landmarker/face_landmarker/float16/latest/face_landmarker.task`
/** Longest side of the live canvas (and of recorded videos). Photos use the full camera size. */
const LIVE_MAX = 1280

interface Models {
  hands: HandLandmarker
  face: FaceLandmarker
}
let loading: Promise<Models | null> | null = null

/** Loads the trackers once per visit (about 12 MB, cached by the browser afterwards). */
function loadModels(): Promise<Models | null> {
  loading ??= (async () => {
    try {
      const { FilesetResolver, HandLandmarker, FaceLandmarker } = await import('@mediapipe/tasks-vision')
      const files = await FilesetResolver.forVisionTasks(WASM)
      const make = async (delegate: 'GPU' | 'CPU') => ({
        hands: await HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: HAND_MODEL, delegate },
          runningMode: 'VIDEO',
          numHands: 4,
          minHandDetectionConfidence: 0.6,
          minTrackingConfidence: 0.5,
        }),
        face: await FaceLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate },
          runningMode: 'VIDEO',
          numFaces: 3,
          outputFaceBlendshapes: true,
        }),
      })
      return await make('GPU').catch(() => make('CPU'))
    } catch (e) {
      console.warn('camera effects unavailable', e)
      loading = null
      return null
    }
  })()
  return loading
}

export class CamFx {
  private gate = new GestureGate(3)
  private models: Models | null = null
  private raf = 0
  private stopAudio = () => {}
  private lastHands = 0
  private lastFace = 0
  private lastVideoTime = -1
  private alive = true

  private video: HTMLVideoElement
  private canvas: HTMLCanvasElement
  private mirrored: () => boolean
  readonly fx: Effects

  /** Pass the previous one's effects to keep them (Santa stays on after a retake). */
  constructor(video: HTMLVideoElement, canvas: HTMLCanvasElement, mirrored: () => boolean, fx = new Effects()) {
    this.video = video
    this.canvas = canvas
    this.mirrored = mirrored
    this.fx = fx
    void loadModels().then((m) => {
      if (this.alive) this.models = m
    })
    this.raf = requestAnimationFrame(this.frame)
  }

  /** Call whenever the camera stream changes (first open, switching cameras). */
  listen(stream: MediaStream) {
    this.stopAudio()
    this.stopAudio = listenForHoHoHo(stream, () => this.fx.santa(performance.now()))
  }

  private frame = (now: number) => {
    if (!this.alive) return
    this.raf = requestAnimationFrame(this.frame)
    const v = this.video
    if (v.readyState < 2 || !v.videoWidth) return
    const k = Math.min(1, LIVE_MAX / Math.max(v.videoWidth, v.videoHeight))
    const w = Math.round(v.videoWidth * k)
    const h = Math.round(v.videoHeight * k)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    if (this.models && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime
      this.track(now)
    }
    this.fx.update(now, w / h)
    const ctx = this.canvas.getContext('2d')
    if (ctx) this.paint(ctx, w, h, now)
  }

  private track(now: number) {
    const m = this.models!
    const flip = this.mirrored()
    const fix = <T extends { x: number }>(p: T) => (flip ? { ...p, x: 1 - p.x } : p)
    // Faces matter every frame once Santa is on (so the hat keeps up); otherwise ~12 times a second.
    const faceGap = this.fx.santaSince !== null ? 0 : 80
    try {
      if (now - this.lastHands >= 45) {
        this.lastHands = now
        const r = m.hands.detectForVideo(this.video, now)
        const hands: Hand[] = r.landmarks.map((l) => l.map(fix))
        const { started, held } = this.gate.update(detectGestures(hands))
        this.fx.onGestures(started, held, now)
      }
      if (now - this.lastFace >= faceGap) {
        this.lastFace = now
        const r = m.face.detectForVideo(this.video, now + 0.001)
        const faces: Face[] = r.faceLandmarks.map((l, i) => ({
          pts: l.map(fix),
          pucker: r.faceBlendshapes?.[i]?.categories.find((c) => c.categoryName === 'mouthPucker')?.score ?? 0,
        }))
        this.fx.onFaces(faces, now)
      }
    } catch (e) {
      // A tracker hiccup shouldn't break the camera.
      console.warn('camera effects', e)
    }
  }

  private paint(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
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
    this.paint(cv.getContext('2d')!, cv.width, cv.height, performance.now())
    return cv
  }

  /** A stream of the canvas (effects included) with the microphone, for recording video. */
  recordingStream(stream: MediaStream): MediaStream | null {
    const cap = (this.canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream
    if (!cap) return null
    const vid = cap.call(this.canvas, 30)
    return new MediaStream([...vid.getVideoTracks(), ...stream.getAudioTracks()])
  }

  stop() {
    this.alive = false
    cancelAnimationFrame(this.raf)
    this.stopAudio()
  }
}
