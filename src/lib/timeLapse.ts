// Dynamically imported only for camera time-lapses. Feed the encoder one
// canvas at a time, without saving the full-speed footage or microphone audio.
import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny'
import type { CamFx } from './camfx/camfx'
import { FRAME_MS, LAPSE_FPS as FPS, lapseSize } from './videoTiming'

export async function recordTimeLapse(
  video: HTMLVideoElement, mirrored: boolean, fx: () => CamFx | null, signal: AbortSignal, onStart: () => void,
) {
  const { width, height } = lapseSize(video.videoWidth, video.videoHeight)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })!
  const bitrate = 2_000_000
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp8'], { width, height, bitrate, frameRate: FPS })
  if (!codec) throw new Error('No video encoder')
  if (signal.aborted) return null
  const format = codec === 'avc' ? new Mp4OutputFormat() : new WebMOutputFormat()
  const target = new BufferTarget()
  const output = new Output({ format, target })
  const source = new CanvasSource(canvas, { codec, bitrate })
  output.addVideoTrack(source, { frameRate: FPS })
  let frames = 0
  let timer = 0
  let wake: (() => void) | undefined
  const interrupt = () => { clearTimeout(timer); wake?.() }
  signal.addEventListener('abort', interrupt)
  try {
    await output.start()
    if (signal.aborted) return null
    onStart()
    let next = performance.now()
    while (!signal.aborted) {
      if (video.readyState < 2 || video.srcObject === null) break
      const now = performance.now()
      const effects = fx()
      if (effects) effects.compose(ctx, width, height, now)
      else {
        ctx.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? width : 0, 0)
        ctx.drawImage(video, 0, 0, width, height)
      }
      await source.add(frames / FPS, 1 / FPS)
      frames++
      if (signal.aborted) break
      // Skip missed capture slots instead of enqueuing bursts of duplicate frames.
      next += FRAME_MS
      const after = performance.now()
      if (next < after) next = after + FRAME_MS
      await new Promise<void>((resolve) => {
        wake = resolve
        timer = window.setTimeout(resolve, next - after)
      })
    }
    if (signal.reason === 'discard' || !frames) return null
    await output.finalize()
    const file = new File([target.buffer!], `time-lapse-${Date.now()}${format.fileExtension}`, { type: format.mimeType })
    return { file, dur: frames / FPS }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', interrupt)
    if (output.state === 'started') await output.cancel()
  }
}
