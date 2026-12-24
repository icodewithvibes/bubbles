// Tracking for the camera's secret effects, off the main thread so the preview stays smooth.
// Runs as two workers, named "hands" and "face", so neither waits for the other.
import { FaceLandmarker, FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision'
import type { HandInfo, Pt } from './gestures'

// Keep in step with the @mediapipe/tasks-vision version in package.json.
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
const MODELS = 'https://storage.googleapis.com/mediapipe-models'
const HAND_MODEL = `${MODELS}/gesture_recognizer/gesture_recognizer/float16/latest/gesture_recognizer.task`
const FACE_MODEL = `${MODELS}/face_landmarker/face_landmarker/float16/latest/face_landmarker.task`

export interface TrackedFace {
  pts: Pt[]
  pucker: number
  jaw: number
  blinkL: number
  blinkR: number
}
export type ToWorker = { bitmap: ImageBitmap; t: number }
export type FromWorker =
  | { type: 'ready'; delegate: string }
  | { type: 'failed'; error: string }
  | { type: 'hands'; hands: HandInfo[] }
  | { type: 'face'; faces: TrackedFace[] }
  | { type: 'skipped' }

const role = self.name as 'hands' | 'face'
type Tracker = (frame: ImageBitmap, t: number) => FromWorker

async function load(): Promise<{ track: Tracker; delegate: string }> {
  // The "module" build of the WebAssembly loader is the one that works inside a module worker.
  // MediaPipe reads its factory from a global it clears after each use, and a module only runs
  // once, so put the factory back before creating a tracker.
  const files = await FilesetResolver.forVisionTasks(WASM, true)
  const factory = (await import(/* @vite-ignore */ files.wasmLoaderPath)).default
  const g = self as unknown as { ModuleFactory?: unknown }
  const make = async (delegate: 'GPU' | 'CPU'): Promise<{ track: Tracker; delegate: string }> => {
    g.ModuleFactory = factory
    if (role === 'hands') {
      const m = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: HAND_MODEL, delegate },
        runningMode: 'VIDEO',
        numHands: 4,
        // Measured on a real, dim, grainy webcam: at 0.55 and up, folded hands (a finger heart)
        // flicker in and out or vanish for seconds; at these, they hold and empty rooms stay empty.
        minHandDetectionConfidence: 0.3,
        minHandPresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      })
      return {
        delegate,
        track: (frame, t) => {
          const r = m.recognizeForVideo(frame, t)
          return {
            type: 'hands',
            hands: r.landmarks.map((l, i) => ({
              pts: l.map((p) => ({ x: p.x, y: p.y })),
              world: r.worldLandmarks[i]?.map((p) => ({ x: p.x, y: p.y, z: p.z })),
              label: r.gestures[i]?.[0]?.categoryName,
              conf: r.gestures[i]?.[0]?.score,
            })),
          }
        },
      }
    }
    const m = await FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate },
      runningMode: 'VIDEO',
      numFaces: 3,
      outputFaceBlendshapes: true,
    })
    return {
      delegate,
      track: (frame, t) => {
        const r = m.detectForVideo(frame, t)
        return {
          type: 'face',
          faces: r.faceLandmarks.map((l, i) => {
            const c = r.faceBlendshapes?.[i]?.categories
            return { pts: l.map((p) => ({ x: p.x, y: p.y })), pucker: score(c, 'mouthPucker'), jaw: score(c, 'jawOpen'), blinkL: score(c, 'eyeBlinkLeft'), blinkR: score(c, 'eyeBlinkRight') }
          }),
        }
      },
    }
  }
  return make('GPU').catch(() => make('CPU'))
}

const score = (cats: { categoryName: string; score: number }[] | undefined, name: string) => cats?.find((c) => c.categoryName === name)?.score ?? 0
const post = (m: FromWorker) => self.postMessage(m)
let lastT = 0

const model = load()
model.then(
  (m) => post({ type: 'ready', delegate: m.delegate }),
  (e) => post({ type: 'failed', error: String(e?.message ?? e) }),
)

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const { bitmap, t } = e.data
  try {
    const m = await model
    // VIDEO mode needs strictly increasing timestamps.
    lastT = Math.max(t, lastT + 1)
    post(m.track(bitmap, lastT))
  } catch (err) {
    post({ type: 'skipped' })
    console.warn('camera tracking', err)
  } finally {
    bitmap.close()
  }
}
