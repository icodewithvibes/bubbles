// Hears "ho ho ho" in the camera's microphone, on the phone itself (no speech service).
// A "ho ho ho" is three short round-vowel bursts in a roughly steady rhythm, then a pause:
//   - each "ho" lasts 70..700 ms with at most 800 ms between them (none if said fast),
//   - roughly as loud as each other and roughly evenly spaced,
//   - "o" is a dark vowel, so most of its sound sits low (spectral centroid under ~2.2 kHz),
//     which tells it apart from "ha ha ha", "hee hee" or claps,
//   - then a short pause. A run of 3 to 5 bursts counts if any three in a row match
//     ("oh, ho ho ho" works); a longer run is just talking.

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
  private inBurst: { start: number; peak: number; cSum: number; cN: number; lastLoud: number; dip: number; dipAt: number } | null = null
  private bursts: Burst[] = []
  private cooldownUntil = 0

  /** Feed one frame (~every 20 ms). Returns true once, right after a "ho ho ho". */
  push(f: AudioFrame): boolean {
    // Background noise level: drops fast, rises slowly (even during a burst, so steady noise
    // like a fan or music can't pass for one endless "ho").
    const up = this.inBurst ? 0.004 : 0.01
    this.floor = f.rms < this.floor ? f.rms * 0.3 + this.floor * 0.7 : f.rms * up + this.floor * (1 - up)
    // Said quickly, the "h" only dips the voice instead of silencing it, so also split there.
    const loud = f.rms > Math.max(this.floor * 2.5, 0.006, (this.inBurst?.peak ?? 0) * 0.35)
    const b = this.inBurst
    if (loud) {
      if (!b) this.inBurst = { start: f.t, peak: f.rms, cSum: f.centroid, cN: 1, lastLoud: f.t, dip: f.rms, dipAt: f.t }
      else {
        // Said fast, "hohoho" never goes quiet: it swells three times. A clear dip and rise
        // starts a new "ho".
        if (f.rms > b.dip * 1.7 && b.dip < b.peak * 0.55 && b.dipAt - b.start >= 70) {
          this.bursts.push({ start: b.start, end: b.dipAt, peak: b.peak, centroid: b.cSum / b.cN })
          if (this.bursts.length > 6) this.bursts.shift()
          this.inBurst = { start: b.dipAt, peak: f.rms, cSum: f.centroid, cN: 1, lastLoud: f.t, dip: f.rms, dipAt: f.t }
          return false
        }
        if (f.rms >= b.peak) {
          b.peak = b.dip = f.rms
          b.dipAt = f.t
        } else if (f.rms < b.dip) {
          b.dip = f.rms
          b.dipAt = f.t
        }
        b.cSum += f.centroid
        b.cN++
        b.lastLoud = f.t
      }
    } else if (b && f.t - b.lastLoud > 35) {
      // A burst ends after ~40 ms of quiet (short dips inside a word don't split it).
      this.bursts.push({ start: b.start, end: b.lastLoud, peak: b.peak, centroid: b.cSum / b.cN })
      this.inBurst = null
      if (this.bursts.length > 6) this.bursts.shift()
    }
    // Forget bursts from long ago.
    this.bursts = this.bursts.filter((x) => f.t - x.end < 3000)

    if (this.inBurst || f.t < this.cooldownUntil || this.bursts.length < 3) return false
    const last = this.bursts[this.bursts.length - 1]
    if (f.t - last.end < 250) return false // wait for the pause after it
    // The run: bursts that follow each other closely, ending with the last one.
    let start = this.bursts.length - 1
    while (start > 0 && this.bursts[start].start - this.bursts[start - 1].end < 800) start--
    const run = this.bursts.slice(start)
    if (run.length > 5) return this.reset(f.t, false)
    // Run-together ones only count on their own: inside a longer stretch it's just talking.
    const fast = run.some((x, i) => i > 0 && x.start - run[i - 1].end < 40)
    if (fast && run.length > 3) return this.reset(f.t, false)
    for (let i = 0; i + 3 <= run.length; i++) if (isHoHoHo(run.slice(i, i + 3))) return this.reset(f.t, true)
    return this.reset(f.t, false)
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
    if (len < 70 || len > 700) return false
    if (x.centroid > 2200) return false
  }
  const gaps = [b[1].start - b[0].end, b[2].start - b[1].end]
  if (gaps.some((g) => g > 800)) return false
  // Roughly steady rhythm: the two beats (start to start) within half of each other.
  const beat1 = b[1].start - b[0].start
  const beat2 = b[2].start - b[1].start
  if (Math.min(beat1, beat2) < 110) return false
  if (Math.abs(beat1 - beat2) > 0.5 * Math.max(beat1, beat2)) return false
  // Similar lengths: talking mixes long words with short ones.
  const lens = b.map((x) => x.end - x.start)
  if (Math.max(...lens) > Math.min(...lens) * 3.7) return false
  // Run together, it has to be the same deep vowel three times: talking swells like that too,
  // but changes vowels as it goes.
  if (gaps.some((g) => g < 40)) {
    const tones = b.map((x) => x.centroid)
    if (Math.max(...tones) > Math.min(...tones) * 1.4 || (tones[0] + tones[1] + tones[2]) / 3 > 600) return false
  }
  // Similar loudness: none less than a quarter of the loudest.
  const peaks = b.map((x) => x.peak)
  if (Math.min(...peaks) < Math.max(...peaks) / 4) return false
  return true
}

/** Reads the microphone track and calls `onHoHoHo` when someone says it. Returns a stop function. */
export function listenForHoHoHo(stream: MediaStream, onHoHoHo: () => void, onFrame?: (f: AudioFrame) => void): () => void {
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
    const frame = { t: performance.now(), rms, centroid: den ? num / den : 0 }
    onFrame?.(frame)
    if (det.push(frame)) onHoHoHo()
  }, 20)
  return () => {
    clearInterval(id)
    src.disconnect()
    void ac.close().catch(() => {})
  }
}
