export const LAPSE_SPEED = 8
export const LAPSE_FPS = 24
export const FRAME_MS = 1000 * LAPSE_SPEED / LAPSE_FPS
export const LAPSE_LIMIT_MS = 8 * 60_000

export const nextPlaybackRate = (rate: number) => rate === 4 ? 8 : rate === 8 ? 1 : 4

// Keep the full frame in either orientation, with even dimensions for H.264.
export function lapseSize(w: number, h: number) {
  if (w < 16 || h < 16) throw new Error('Camera is not ready')
  const scale = Math.min(1, 1280 / Math.max(w, h))
  return { width: 2 * Math.round(w * scale / 2), height: 2 * Math.round(h * scale / 2) }
}
