// Tiny hand-animated characters that play where you tap a heartbeat.
// Each is a small SVG whose parts are animated in stepped frames (wing flaps,
// blinks, puckers) so it reads like frame-by-frame animation, not a fade.
import type { BeatKind } from '@/lib/beats'

const HEART = 'M50 88S8 62 4 34C1 16 14 4 28 4c10 0 18 6 22 14C54 10 62 4 72 4c14 0 27 12 24 30C92 62 50 88 50 88z'
const face = (cx: number, cy: number, s = 1, ink = '#6b1030') => `
  <g class="mb-blink" style="transform-origin:${cx}px ${cy}px">
    <ellipse cx="${cx - 7 * s}" cy="${cy}" rx="${2 * s}" ry="${2.6 * s}" fill="${ink}"/>
    <ellipse cx="${cx + 7 * s}" cy="${cy}" rx="${2 * s}" ry="${2.6 * s}" fill="${ink}"/>
  </g>
  <circle cx="${cx - 6.4 * s}" cy="${cy - 1 * s}" r="${0.8 * s}" fill="#fff"/>
  <circle cx="${cx + 7.6 * s}" cy="${cy - 1 * s}" r="${0.8 * s}" fill="#fff"/>
  <ellipse cx="${cx - 12 * s}" cy="${cy + 5 * s}" rx="${3.4 * s}" ry="${2 * s}" fill="#ff5c8a" opacity=".5"/>
  <ellipse cx="${cx + 12 * s}" cy="${cy + 5 * s}" rx="${3.4 * s}" ry="${2 * s}" fill="#ff5c8a" opacity=".5"/>
  <path d="M${cx - 3 * s} ${cy + 5 * s} q${3 * s} ${3 * s} ${6 * s} 0" stroke="${ink}" stroke-width="${1.6 * s}" fill="none" stroke-linecap="round"/>`

const sparkle = (x: number, y: number, d: number, c = '#ffe27a') =>
  `<path class="mb-spark" style="animation-delay:${d}s;transform-origin:${x}px ${y}px" d="M${x} ${y - 6}L${x + 1.6} ${y - 1.6}L${x + 6} ${y}L${x + 1.6} ${y + 1.6}L${x} ${y + 6}L${x - 1.6} ${y + 1.6}L${x - 6} ${y}L${x - 1.6} ${y - 1.6}Z" fill="${c}"/>`

const ART: Record<BeatKind, string> = {
  // A little heart with wings that flaps away.
  miss: `<svg viewBox="0 0 100 90" class="mb-art">
    <defs><radialGradient id="mbh" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffd1e3"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset="1" stop-color="#d4145a"/></radialGradient></defs>
    <g class="mb-wing mb-wl" style="transform-origin:34px 40px"><path d="M34 40C16 18 2 28 8 40C0 46 14 56 30 48Z" fill="#fff" stroke="#ffc2d9" stroke-width="2"/><path d="M14 38q8 2 16 6M12 46q8 0 16 0" stroke="#ffc2d9" stroke-width="1.5" fill="none"/></g>
    <g class="mb-wing mb-wr" style="transform-origin:66px 40px"><path d="M66 40C84 18 98 28 92 40C100 46 86 56 70 48Z" fill="#fff" stroke="#ffc2d9" stroke-width="2"/><path d="M86 38q-8 2 -16 6M88 46q-8 0 -16 0" stroke="#ffc2d9" stroke-width="1.5" fill="none"/></g>
    <path d="${HEART}" transform="translate(28 22) scale(.44)" fill="url(#mbh)"/>
    <path d="M38 30c-3 1-5 4-5 7" stroke="#fff" stroke-opacity=".8" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${face(50, 41, 0.62)}
    ${sparkle(12, 14, 0.3)}${sparkle(88, 18, 0.5)}${sparkle(80, 80, 0.7, '#ffc2d9')}
  </svg>`,
  // Two blobs scoot together and squeeze; a heart pops out.
  hug: `<svg viewBox="0 0 120 90" class="mb-art">
    <g class="mb-hug-l"><g class="mb-hug-sq" style="transform-origin:46px 80px"><ellipse cx="46" cy="58" rx="24" ry="24" fill="#ff9fc2"/><path d="M38 52q3-3 6 0M52 52q3-3 6 0" stroke="#5a2a3a" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="36" cy="60" rx="4" ry="2.4" fill="#ff5c8a" opacity=".55"/><ellipse cx="60" cy="60" rx="4" ry="2.4" fill="#ff5c8a" opacity=".55"/><path d="M45 61q3 3 6 0" stroke="#5a2a3a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M66 62q10-2 14-10" stroke="#ff9fc2" stroke-width="9" stroke-linecap="round" fill="none"/></g></g>
    <g class="mb-hug-r"><g class="mb-hug-sq" style="transform-origin:76px 80px"><ellipse cx="76" cy="60" rx="22" ry="22" fill="#9fc4ff"/><path d="M68 55q3-3 6 0M80 55q3-3 6 0" stroke="#22324f" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="66" cy="62" rx="4" ry="2.4" fill="#ff5c8a" opacity=".5"/><ellipse cx="88" cy="62" rx="4" ry="2.4" fill="#ff5c8a" opacity=".5"/><path d="M75 63q3 3 6 0" stroke="#22324f" stroke-width="2" fill="none" stroke-linecap="round"/></g></g>
    <path class="mb-pop" d="${HEART}" transform="translate(50 6) scale(.2)" fill="#ff3d7f"/>
    ${sparkle(18, 22, 0.55)}${sparkle(104, 26, 0.7)}
  </svg>`,
  // Lips pucker in steps, then blow a heart.
  kiss: `<svg viewBox="0 0 100 90" class="mb-art">
    <defs><linearGradient id="mbl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4d8d"/><stop offset="1" stop-color="#b80f4a"/></linearGradient></defs>
    <g class="mb-pucker" style="transform-origin:40px 58px">
      <path d="M14 56Q26 40 38 46Q42 40 46 46Q58 40 66 56Q52 55 40 57Q28 55 14 56Z" fill="url(#mbl)"/>
      <path d="M15 58Q28 60 40 59Q52 60 65 58Q56 76 40 76Q24 76 15 58Z" fill="url(#mbl)"/>
      <path d="M26 66q8 5 16 4" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </g>
    <path class="mb-blow" d="${HEART}" transform="translate(56 30) scale(.2)" fill="#ff3d7f"/>
    <path class="mb-blow b2" d="${HEART}" transform="translate(70 16) scale(.14)" fill="#ff8fb8"/>
    ${sparkle(84, 70, 0.8, '#ffc2d9')}
  </svg>`,
  // Thought bubbles appear one by one, then a heart beats inside the cloud.
  think: `<svg viewBox="0 0 100 90" class="mb-art">
    <circle class="mb-th t1" cx="22" cy="80" r="4" fill="#fff"/>
    <circle class="mb-th t2" cx="32" cy="68" r="6.5" fill="#fff"/>
    <g class="mb-th t3"><path d="M30 46c-8 0-12-10-4-15-2-9 9-14 15-9 4-8 18-8 21 1 9-3 17 6 12 13 8 3 6 15-3 15-3 6-13 7-17 2-6 5-17 3-19-3-2 0-3-2-5-4z" fill="#fff" stroke="#e7d9ff" stroke-width="2"/>
      <path class="mb-beat" d="${HEART}" transform="translate(42 26) scale(.2)" fill="#ff5c9a"/></g>
    ${sparkle(86, 14, 1.1, '#c9b8ff')}
  </svg>`,
  // A sleepy moon in a nightcap rocks and yawns out z's.
  night: `<svg viewBox="0 0 100 90" class="mb-art">
    <defs><radialGradient id="mbm" cx=".4" cy=".4" r=".7"><stop offset="0" stop-color="#fffbe0"/><stop offset="1" stop-color="#ffd66b"/></radialGradient></defs>
    <g class="mb-rock" style="transform-origin:40px 80px">
      <path d="M50 18A30 30 0 1 0 66 70A25 25 0 1 1 50 18Z" fill="url(#mbm)"/>
      <path d="M30 46q3 2.6 6 0" stroke="#8a6a20" stroke-width="2" fill="none" stroke-linecap="round"/>
      <ellipse class="mb-yawn" cx="30" cy="56" rx="3" ry="3" fill="#8a4a20" style="transform-origin:30px 56px"/>
      <ellipse cx="24" cy="50" rx="3.4" ry="2" fill="#ff9aa8" opacity=".5"/>
      <path d="M38 22Q52 4 70 16Q60 15 52 24Z" fill="#6b7cff"/><path d="M36 24Q46 19 54 26" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="71" cy="17" r="4" fill="#fff"/>
    </g>
    <text class="mb-z z1" x="64" y="44">z</text><text class="mb-z z2" x="72" y="32">z</text><text class="mb-z z3" x="82" y="20">Z</text>
  </svg>`,
}

/** Play a kind's little animation rising from an element. */
export function miniBeat(from: Element, kind: BeatKind) {
  const r = from.getBoundingClientRect()
  const el = document.createElement('div')
  el.className = `mb mb-${kind}`
  el.innerHTML = ART[kind]
  el.style.left = `${r.left + r.width / 2}px`
  el.style.top = `${r.top + r.height / 2}px`
  // Each one drifts a slightly different way so a burst doesn't stack up.
  el.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`)
  el.style.setProperty('--tilt', `${(Math.random() - 0.5) * 16}deg`)
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 1900)
}

// ---------------------------------------------------------------------------
// The flight: a little winged heart leaves your finger and flies, in a soft
// arc, into their profile picture in the chat header, which squishes and
// sparkles when it lands.
// ---------------------------------------------------------------------------
const FLY_COLOR: Record<BeatKind, [string, string]> = {
  miss: ['#ffd1e3', '#ff3d84'],
  hug: ['#ffe2b8', '#ff8a3d'],
  kiss: ['#ffc2d6', '#e0105a'],
  think: ['#e6dcff', '#8f6bff'],
  night: ['#e6dcff', '#6b7cff'],
}
let lastFly = 0
let flyN = 0

function flyer(kind: BeatKind) {
  const [a, b] = FLY_COLOR[kind]
  const id = `mbf${flyN++ % 20}`
  return `<svg viewBox="0 0 100 90" class="mb-art">
    <defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs>
    <g class="mb-wing mb-wl" style="transform-origin:34px 40px"><path d="M34 40C16 18 2 28 8 40C0 46 14 56 30 48Z" fill="#fff" stroke="${a}" stroke-width="2"/></g>
    <g class="mb-wing mb-wr" style="transform-origin:66px 40px"><path d="M66 40C84 18 98 28 92 40C100 46 86 56 70 48Z" fill="#fff" stroke="${a}" stroke-width="2"/></g>
    <path d="${HEART}" transform="translate(28 22) scale(.44)" fill="url(#${id})"/>
    <path d="M38 30c-3 1-5 4-5 7" stroke="#fff" stroke-opacity=".85" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${face(50, 41, 0.62)}
  </svg>`
}

function burstAt(x: number, y: number, kind: BeatKind) {
  const [a, b] = FLY_COLOR[kind]
  for (let i = 0; i < 8; i++) {
    const p = document.createElement('div')
    p.className = 'mb-land'
    const ang = (i / 8) * Math.PI * 2
    p.style.left = `${x}px`
    p.style.top = `${y}px`
    p.style.setProperty('--x', `${Math.cos(ang) * 34}px`)
    p.style.setProperty('--y', `${Math.sin(ang) * 34}px`)
    p.style.background = i % 2 ? a : b
    document.body.appendChild(p)
    setTimeout(() => p.remove(), 800)
  }
  const ring = document.createElement('div')
  ring.className = 'mb-ring'
  ring.style.left = `${x}px`
  ring.style.top = `${y}px`
  ring.style.borderColor = b
  document.body.appendChild(ring)
  setTimeout(() => ring.remove(), 700)
}

/** Fly a heart from an element to their photo in the chat header (if it's on screen). */
export function flyBeat(from: Element, kind: BeatKind) {
  const now = performance.now()
  if (now - lastFly < 110 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  lastFly = now
  const target = document.querySelector('.chat-head .ch-who > :first-child')
  if (!target) return
  const r0 = from.getBoundingClientRect()
  const r1 = target.getBoundingClientRect()
  const x0 = r0.left + r0.width / 2
  const y0 = r0.top + r0.height / 2
  const x1 = r1.left + r1.width / 2
  const y1 = r1.top + r1.height / 2
  // A control point off to one side makes each flight a different arc.
  const side = Math.random() < 0.5 ? -1 : 1
  const cx = (x0 + x1) / 2 + side * (60 + Math.random() * 90)
  const cy = Math.min(y0, y1) - 40 - Math.random() * 60
  const el = document.createElement('div')
  el.className = 'mb-flyer'
  el.innerHTML = flyer(kind)
  document.body.appendChild(el)
  const frames: Keyframe[] = []
  const N = 14
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1
    const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1
    const s = i === 0 ? 0.3 : t < 0.2 ? 1.15 : 1 - t * 0.55
    frames.push({ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s}) rotate(${Math.sin(t * Math.PI * 3) * 14 * side}deg)`, opacity: i === 0 ? 0 : 1 })
  }
  const anim = el.animate(frames, { duration: 900 + Math.random() * 250, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' })
  anim.onfinish = () => {
    el.remove()
    burstAt(x1, y1, kind)
    ;(target as HTMLElement).animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.28, .82)' }, { transform: 'scale(.9, 1.12)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
      { duration: 520, easing: 'ease-out' },
    )
  }
}

// ---------------------------------------------------------------------------
// Live: you're already in their chat when their hearts arrive, so instead of
// a big popup, the hearts fly out of their photo right into the chat.
// ---------------------------------------------------------------------------
export function liveHearts(kinds: BeatKind[], text: string) {
  const src = document.querySelector('.chat-head .ch-who > :first-child')
  const area = document.querySelector('.main') ?? document.body
  if (!src) return
  const r0 = src.getBoundingClientRect()
  const ra = area.getBoundingClientRect()
  const x0 = r0.left + r0.width / 2
  const y0 = r0.top + r0.height / 2
  const list = kinds.slice(0, 14)
  list.forEach((kind, i) => {
    setTimeout(() => {
      const el = document.createElement('div')
      el.className = 'mb-flyer'
      el.innerHTML = flyer(kind)
      document.body.appendChild(el)
      const x1 = ra.left + ra.width * (0.2 + Math.random() * 0.6)
      const y1 = ra.top + ra.height * (0.3 + Math.random() * 0.35)
      const cx = (x0 + x1) / 2 + (Math.random() - 0.5) * 160
      const cy = y0 + 30
      const frames: Keyframe[] = []
      for (let k = 0; k <= 12; k++) {
        const t = k / 12
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1
        const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1
        frames.push({ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${0.3 + t * 0.9}) rotate(${Math.sin(t * 9) * 12}deg)`, opacity: k === 0 ? 0 : 1 })
      }
      el.animate(frames, { duration: 1000, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'forwards' }).onfinish = () => {
        el.remove()
        burstAt(x1, y1, kind)
      }
    }, i * 140)
  })
  ;(src as HTMLElement).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 400, iterations: Math.min(list.length, 4) })
  const pill = document.createElement('div')
  pill.className = 'mb-pill'
  pill.textContent = text
  pill.style.left = `${ra.left + ra.width / 2}px`
  pill.style.top = `${r0.bottom + 44}px`
  document.body.appendChild(pill)
  setTimeout(() => pill.remove(), 3600)
}

// ---------------------------------------------------------------------------
// Same time! You both sent each other a heartbeat within a minute and a half.
// Two hearts rush in from each side, bump, and melt into one.
// ---------------------------------------------------------------------------
export function sameTime(name: string) {
  if (document.querySelector('.mb-same')) return
  const el = document.createElement('div')
  el.className = 'mb-same'
  el.innerHTML = `
    <div class="mb-same-hearts">
      <svg viewBox="0 0 100 92" class="l"><path d="${HEART}" fill="#ff5c9a"/></svg>
      <svg viewBox="0 0 100 92" class="r"><path d="${HEART}" fill="#c86bff"/></svg>
      <svg viewBox="0 0 100 92" class="one"><defs><linearGradient id="mbs" x1="0" x2="1"><stop offset="0" stop-color="#ff5c9a"/><stop offset="1" stop-color="#c86bff"/></linearGradient></defs><path d="${HEART}" fill="url(#mbs)"/><path d="M22 16c-6 2-10 8-9 15" stroke="#fff" stroke-opacity=".75" stroke-width="5" stroke-linecap="round" fill="none"/></svg>
    </div>
    <b>Same time! 💞</b>
    <span></span>`
  el.querySelector('span')!.textContent = `You and ${name} were thinking of each other at the same moment.`
  document.body.appendChild(el)
  for (let i = 0; i < 16; i++) {
    setTimeout(() => {
      const r = el.querySelector('.one')!.getBoundingClientRect()
      burstAt(r.left + r.width / 2 + (Math.random() - 0.5) * 120, r.top + r.height / 2 + (Math.random() - 0.5) * 80, i % 2 ? 'miss' : 'think')
    }, 900 + i * 60)
  }
  navigator.vibrate?.([30, 60, 30])
  el.addEventListener('click', () => el.remove())
  setTimeout(() => el.remove(), 4200)
}
