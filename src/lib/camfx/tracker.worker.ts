// Hand and face tracking for the camera's secret effects, off the main thread so the
// camera preview stays smooth. Gets small frames (ImageBitmaps), sends back landmarks.
import { FaceLandmarker, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

// Keep in step with the @mediapipe/tasks-vision version in package.json.
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
const MODELS = 'https://storage.googleapis.com/mediapipe-models'
const HAND_MODEL = `${MODELS}/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task`
const FACE_MODEL = `${MODELS}/face_landmarker/face_landmarker/float16/latest/face_landmarker.task`

/** `hands` / `face` say which trackers to run on this frame (they take turns to keep it quick). */
export type ToWorker = { type: 'frame'; bitmap: ImageBitmap; t: number; hands: boolean; face: boolean }
export type FromWorker =
  | { type: 'ready' }
  | { type: 'failed'; error: string }
  | { type: 'result'; t: number; hands: { x: number; y: number }[][] | null; faces: { pts: { x: number; y: number }[]; pucker: number; jaw: number }[] | null }

let models: Promise<{ hands: HandLandmarker; face: FaceLandmarker }> | null = null

async function load() {
  // The "module" build of the WebAssembly loader is the one that works inside a module worker.
  // MediaPipe reads its factory from a global it clears after each use, and a module only runs
  // once, so put the factory back before creating each tracker.
  const files = await FilesetResolver.forVisionTasks(WASM, true)
  const factory = (await import(/* @vite-ignore */ files.wasmLoaderPath)).default
  const g = self as unknown as { ModuleFactory?: unknown }
  const make = async (delegate: 'GPU' | 'CPU') => ({
    hands: await ((g.ModuleFactory = factory), HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: HAND_MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 4,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    })),
    face: await ((g.ModuleFactory = factory), FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate },
      runningMode: 'VIDEO',
      numFaces: 3,
      outputFaceBlendshapes: true,
    })),
  })
  return make('GPU').catch(() => make('CPU'))
}

const score = (cats: { categoryName: string; score: number }[] | undefined, name: string) => cats?.find((c) => c.categoryName === name)?.score ?? 0
const post = (m: FromWorker) => self.postMessage(m)
let lastT = 0

models = load()
models.then(
  () => post({ type: 'ready' }),
  (e) => post({ type: 'failed', error: String(e?.message ?? e) }),
)

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const { bitmap, t, hands: doHands, face: doFace } = e.data
  try {
    const m = await models!
    // VIDEO mode needs strictly increasing timestamps.
    const ts = Math.max(t, lastT + 1)
    lastT = ts
    const hr = doHands ? m.hands.detectForVideo(bitmap, ts) : null
    const fr = doFace ? m.face.detectForVideo(bitmap, ts) : null
    post({
      type: 'result',
      t,
      hands: hr && hr.landmarks.map((l) => l.map((p) => ({ x: p.x, y: p.y }))),
      faces: fr && fr.faceLandmarks.map((l, i) => ({
        pts: l.map((p) => ({ x: p.x, y: p.y })),
        pucker: score(fr.faceBlendshapes?.[i]?.categories, 'mouthPucker'),
        jaw: score(fr.faceBlendshapes?.[i]?.categories, 'jawOpen'),
      })),
    })
  } catch (err) {
    post({ type: 'result', t, hands: null, faces: null })
    console.warn('camera tracking', err)
  } finally {
    bitmap.close()
  }
}
