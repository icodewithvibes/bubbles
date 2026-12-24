// Hears "ho ho ho" in the camera's microphone, on the phone itself (no speech service).
// A "ho ho ho" is three short, loud, round-vowel bursts in a steady rhythm, then a pause:
//   - each "ho" lasts 90..550 ms and the gaps between them 50..600 ms,
//   - the three are about as loud as each other and evenly spaced,
//   - "o" is a dark vowel, so most of its sound sits low (spectral centroid under ~1.6 kHz),
//     which tells it apart from "ha ha ha" or claps,
//   - then 300 ms of quiet, so it isn't just three syllables in the middle of a sentence.

export interface AudioFrame {
  /** ms */
  t: number
  /** RMS loudness of this frame, 0..1 */
  rms: number
  /** Spectral centroid in Hz (where the "middle" of the sound's pitch content is) */
  centroid: number
}

interface Burst {
  start: number
  end: number
  peak: number
  centroid: number
}

export class HoHoHoDetector {
  private floor = 0.004
  private inBurst: { start: number; peak: number; cSum: number; cN: number; lastLoud: number } | null = null
  private bursts: Burst[] = []
  private cooldownUntil = 0

  /** Feed one frame (~every 20 ms). Returns true once, right after a "ho ho ho". */
  push(f: AudioFrame): boolean {
    // Background noise level, tracking down fast and up slowly.
    if (!this.inBurst) this.floor = f.rms < this.floor ? f.rms * 0.3 + this.floor * 0.7 : f.rms * 0.01 + this.floor * 0.99
    const loud = f.rms > Math.max(this.floor * 3.5, 0.012)
    const b = this.inBurst
    if (loud) {
      if (!b) this.inBurst = { start: f.t, peak: f.rms, cSum: f.centroid, cN: 1, lastLoud: f.t }
      else {
        b.peak = Math.max(b.peak, f.rms)
        b.cSum += f.centroid
        b.cN++
        b.lastLoud = f.t
      }
    } else if (b && f.t - b.lastLoud > 45) {
      // A burst ends after ~45 ms of quiet (short dips inside a word don't split it).
      this.bursts.push({ start: b.start, end: b.lastLoud, peak: b.peak, centroid: b.cSum / b.cN })
      this.inBurst = null
      if (this.bursts.length > 6) this.bursts.shift()
    }
    // Forget bursts from long ago.
    this.bursts = this.bursts.filter((x) => f.t - x.end < 3000)

    if (this.inBurst || f.t < this.cooldownUntil || this.bursts.length < 3) return false
    const last = this.bursts[this.bursts.length - 1]
    if (f.t - last.end < 300) return false // wait for the pause after it
    const three = this.bursts.slice(-3)
    const before = this.bursts[this.bursts.length - 4]
    // Exactly three: the burst before them must be well separated.
    if (before && three[0].start - before.end < 700) return this.reset(f.t, false)
    if (!isHoHoHo(three)) return this.reset(f.t, false)
    return this.reset(f.t, true)
  }

  private reset(t: number, hit: boolean) {
    this.bursts = []
    if (hit) this.cooldownUntil = t + 1500
    return hit
  }
}

export function isHoHoHo(b: Burst[]): boolean {
  if (b.length !== 3) return false
  for (const x of b) {
    const len = x.end - x.start
    if (len < 90 || len > 550) return false
    if (x.centroid > 1600) return false
  }
  const gaps = [b[1].start - b[0].end, b[2].start - b[1].end]
  if (gaps.some((g) => g < 50 || g > 600)) return false
  // Steady rhythm: the two beats (start to start) within 45% of each other.
  const beat1 = b[1].start - b[0].start
  const beat2 = b[2].start - b[1].start
  if (Math.abs(beat1 - beat2) > 0.45 * Math.max(beat1, beat2)) return false
  // Similar loudness: none less than a third of the loudest.
  const peaks = b.map((x) => x.peak)
  if (Math.min(...peaks) < Math.max(...peaks) / 3) return false
  return true
}

/** Reads the microphone track and calls `onHoHoHo` when someone says it. Returns a stop function. */
export function listenForHoHoHo(stream: MediaStream, onHoHoHo: () => void): () => void {
  const track = stream.getAudioTracks()[0]
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!track || !AC) return () => {}
  let ac: AudioContext
  try {
    ac = new AC()
  } catch {
    return () => {}
  }
  const src = ac.createMediaStreamSource(new MediaStream([track]))
  const an = ac.createAnalyser()
  an.fftSize = 1024
  an.smoothingTimeConstant = 0
  src.connect(an)
  const time = new Float32Array(an.fftSize)
  const freq = new Float32Array(an.frequencyBinCount)
  const hz = ac.sampleRate / an.fftSize
  const det = new HoHoHoDetector()
  // iOS starts audio contexts suspended until a tap; the camera button tap usually counts.
  void ac.resume().catch(() => {})
  const id = setInterval(() => {
    if (ac.state !== 'running') return void ac.resume().catch(() => {})
    an.getFloatTimeDomainData(time)
    let sum = 0
    for (const v of time) sum += v * v
    const rms = Math.sqrt(sum / time.length)
    an.getFloatFrequencyData(freq)
    let num = 0
    let den = 0
    // 80 Hz .. 8 kHz is where a voice lives.
    for (let i = Math.ceil(80 / hz); i < Math.min(freq.length, 8000 / hz); i++) {
      const p = Math.pow(10, freq[i] / 10)
      num += p * i * hz
      den += p
    }
    if (det.push({ t: performance.now(), rms, centroid: den ? num / den : 0 })) onHoHoHo()
  }, 20)
  return () => {
    clearInterval(id)
    src.disconnect()
    void ac.close().catch(() => {})
  }
}
