// Webcam tester (camlab.html, dev server only). Runs the camera's real effects code, shows
// what the tracker sees, and walks someone through each move while recording for tuning:
// tracking numbers and loudness (no sound) to <temp>/bubbles-agent/camlab.json, and photos of
// each move to camlab-shot-*.json. Every run gets its own files. Nothing starts, not
// even the camera, until Start is pressed: the dev server reloads this page on every edit.
import { CamFx, type CamDebug } from '@/lib/camfx/camfx'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const MOVES: Record<string, string> = {
  thumbsUp: '👍 Thumbs up', thumbsDown: '👎 Thumbs down', peace: '✌️ Peace sign', rock: '🤘 Rock on',
  heart: '🫶 Two-hand heart', fingerHeart: '🤏 Finger heart', wink: '😉 Wink', kiss: '😗 Blow a kiss', hohoho: '🎅 Say "ho ho ho"',
}
const HINTS: Record<string, string> = {
  thumbsUp: 'Hold it, and move it around a little', thumbsDown: 'Hold it, and move it around a little', peace: 'Hold it, and tilt it a little',
  rock: 'Index finger and pinky up', heart: 'Both hands together, in front of you', fingerHeart: 'Cross your thumb and index fingertip, other fingers folded',
  wink: 'Wink a few times', kiss: 'Do it two or three times', hohoho: 'Say it twice, with a pause in between',
}
const STEPS: { move: string; say: string; hint: string; secs: number }[] = [
  { move: 'none', say: 'Just sit normally', hint: 'Hands down, relaxed face', secs: 4 },
  ...Object.keys(MOVES).map((m) => ({ move: m, say: MOVES[m], hint: HINTS[m], secs: m === 'hohoho' ? 8 : 5 })),
  { move: 'none', say: '🖐️ Wave, then make a fist', hint: 'Nothing should pop up', secs: 5 },
  { move: 'none', say: '💬 Talk about anything', hint: 'Nothing should pop up', secs: 8 },
]
// The face points the effects use; the other ~450 would only make the file huge.
const FACE = [0, 1, 10, 13, 14, 17, 33, 61, 133, 145, 152, 159, 234, 263, 291, 362, 374, 386, 454]
const LINES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]
const r4 = (n: number) => Math.round(n * 1e4) / 1e4

const video = $<HTMLVideoElement>('v')
const dots = $<HTMLCanvasElement>('dots')
const log: unknown[] = []
const speed = { hands: [] as number[], face: [] as number[] }
const ready: Record<string, string> = {}
const rows: Record<string, HTMLLIElement> = {}
let step = 'warmup'
let seen = ''

for (const [k, name] of Object.entries(MOVES)) {
  const li = document.createElement('li')
  li.append(name, document.createElement('span'))
  $('list').append(li)
  rows[k] = li
}

function onDebug(d: CamDebug) {
  const t = Math.round(performance.now())
  if (d.type === 'fired') {
    log.push({ t, step, fired: d.kind })
    const li = rows[d.kind]
    if (!li) return
    li.classList.add('on')
    li.lastElementChild!.textContent = String(Number(li.lastElementChild!.textContent) + 1)
    setTimeout(() => li.classList.remove('on'), 900)
  } else if (d.type === 'audio') log.push({ t, step, rms: r4(d.frame.rms), hz: Math.round(d.frame.centroid) })
  else if (d.data.type === 'ready' || d.data.type === 'failed') {
    ready[d.role] = d.data.type === 'ready' ? d.data.delegate : `failed: ${d.data.error}`
    log.push({ t, role: d.role, status: ready[d.role] })
  } else if (d.data.type === 'hands') {
    speed.hands.push(t)
    log.push({ t, step, ms: Math.round(d.ms), hands: d.data.hands.map((h) => ({ label: h.label, conf: r4(h.conf ?? 0), pts: h.pts.map((p) => [r4(p.x), r4(p.y)]), world: h.world?.map((p) => [r4(p.x), r4(p.y), r4(p.z ?? 0)]) })) })
    seen = d.data.hands.map((h) => `${h.label} ${Math.round((h.conf ?? 0) * 100)}%`).join('\n') || 'no hands'
    drawHands(d.data.hands.map((h) => h.pts))
  } else if (d.data.type === 'face') {
    speed.face.push(t)
    log.push({ t, step, ms: Math.round(d.ms), faces: d.data.faces.map((f) => ({ pucker: r4(f.pucker), jaw: r4(f.jaw), blinkL: r4(f.blinkL), blinkR: r4(f.blinkR), pts: FACE.map((i) => [i, r4(f.pts[i].x), r4(f.pts[i].y)]) })) })
  }
}

function drawHands(hands: { x: number; y: number }[][]) {
  dots.width = dots.clientWidth
  dots.height = dots.clientHeight
  const g = dots.getContext('2d')!
  const k = Math.max(dots.width / video.videoWidth, dots.height / video.videoHeight)
  const w = video.videoWidth * k
  const h = video.videoHeight * k
  g.translate((dots.width - w) / 2, (dots.height - h) / 2)
  g.strokeStyle = 'rgba(52,199,89,.8)'
  g.lineWidth = 3
  for (const pts of hands)
    for (const line of LINES) {
      g.beginPath()
      for (const i of line) g.lineTo((1 - pts[i].x) * w, pts[i].y * h)
      g.stroke()
    }
}

setInterval(() => {
  const t = performance.now()
  const rate = (k: 'hands' | 'face') => (speed[k] = speed[k].filter((x) => t - x < 2000)).length / 2
  $('info').textContent = ready.hands && ready.face ? `Hands ${rate('hands')}/s (${ready.hands})\nFace ${rate('face')}/s (${ready.face})\n${seen}` : 'Loading tracking…'
}, 500)

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Smoothness over `ms`: camera pictures and screen frames a second, slowest frame, brightness. */
async function measure(name: string, ms: number) {
  let cam = 0
  let frames = 0
  let worst = 0
  let last = performance.now()
  let on = true
  const pic = () => { cam++; if (on) video.requestVideoFrameCallback(pic) }
  const tick = (t: number) => { frames++; worst = Math.max(worst, t - last); last = t; if (on) requestAnimationFrame(tick) }
  video.requestVideoFrameCallback(pic)
  requestAnimationFrame(tick)
  await wait(ms)
  on = false
  const c = new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true })!
  c.drawImage(video, 0, 0, 32, 18)
  const px = c.getImageData(0, 0, 32, 18).data
  let sum = 0
  for (let i = 0; i < px.length; i += 4) sum += (px[i] + px[i + 1] + px[i + 2]) / 3
  const out = { perf: name, camFps: r4((cam * 1000) / ms), screenFps: r4((frames * 1000) / ms), worstMs: Math.round(worst), light: Math.round(sum / (px.length / 4)) }
  log.push(out)
  return out
}

let runId = ''
let cam: CamFx | null = null
async function shot(name: string) {
  const full = cam!.still()
  const c = document.createElement('canvas')
  c.width = 960
  c.height = Math.round((960 * full.height) / full.width)
  c.getContext('2d')!.drawImage(full, 0, 0, c.width, c.height)
  await fetch(`${import.meta.env.BASE_URL}__agent/save?name=camlab-${runId}-${name}`, { method: 'POST', body: JSON.stringify({ jpg: c.toDataURL('image/jpeg', 0.85) }) }).catch(() => {})
}

async function save() {
  const body = JSON.stringify({ video: [video.videoWidth, video.videoHeight], agent: navigator.userAgent, log })
  await fetch(`${import.meta.env.BASE_URL}__agent/save?name=camlab-${runId}`, { method: 'POST', body }).catch(() => {})
}

async function run() {
  const go = $<HTMLButtonElement>('go')
  go.disabled = true
  runId = new Date().toISOString().slice(5, 19).replace(/\D/g, '')
  log.length = 0
  const bar = document.querySelector<HTMLElement>('#bar i')!
  for (const [i, s] of STEPS.entries()) {
    $('say').textContent = s.say
    $('hint').textContent = s.hint
    step = `${i}:${s.move}:ready`
    bar.style.cssText = 'width:0;transition:none'
    await wait(1500)
    step = `${i}:${s.move}`
    bar.style.cssText = `width:100%;transition:width ${s.secs}s linear`
    await Promise.all([
      measure(`step ${i} ${s.move}`, s.secs * 1000),
      ...[0.35, 0.6, 0.85].map((f, n) => wait(s.secs * 1000 * f).then(() => shot(`${String(i).padStart(2, '0')}-${s.move}-${n}`))),
    ])
    void save()
  }
  step = 'done'
  await save()
  $('say').textContent = '✅ Done! Tell Claude "done"'
  $('hint').textContent = 'You can keep playing with the moves here.'
  go.textContent = 'Run it again'
  go.disabled = false
}

async function open() {
 try {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true })
  video.srcObject = stream
  await video.play()
  cam = new CamFx(video, $<HTMLCanvasElement>('fx'), () => true, undefined, onDebug)
  cam.listen(stream)
  $('say').textContent = 'Loading tracking…'
  while (!ready.hands || !ready.face) await wait(200)
  $('say').textContent = 'Get ready!'
  $('hint').textContent = 'Copy each move as it shows up here. About 90 seconds.'
  await wait(3000)
  $('go').onclick = () => void run()
  await run()
  // Done: let go of the camera a few minutes later if nobody's playing with it.
  setTimeout(() => stream.getTracks().forEach((t) => t.stop()), 5 * 60_000)
} catch (e) {
  $('say').textContent = 'No camera'
  $('hint').textContent = String((e as Error).message ?? e)
}
}
$('go').onclick = () => {
  $<HTMLButtonElement>('go').disabled = true
  void open()
}
