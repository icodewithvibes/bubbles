// Christmas: a snowy village on Christmas Eve. Twinkling sky with shooting stars,
// a big moon that a sleigh flies across, mountains, a village with flickering
// windows and chimney smoke, a decorated tree with twinkling lights, a snowman
// counting down the sleeps, and Grumble, a grumpy green gremlin who keeps trying
// to steal the presents. Everything moves in gentle parallax with the cursor.
import { useEffect, useMemo, useRef, useState } from 'react'

import { reduced, useCanvasLoop } from './ambient'
import { SnowStorm } from './snowstorm'

// Seeded random so the scene is the same every time it loads.
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

export function sleepsText() {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let xmas = new Date(now.getFullYear(), 11, 25)
  if (today > xmas) xmas = new Date(now.getFullYear() + 1, 11, 25)
  const d = Math.round((+xmas - +today) / 864e5)
  return d === 0 ? 'Merry Christmas!' : d === 1 ? '1 sleep left!' : `${d} sleeps left`
}

// ---------------------------------------------------------------------------
// Sky: stars that twinkle at their own pace, and a shooting star now and then.
// ---------------------------------------------------------------------------
function StarSky() {
  const ref = useCanvasLoop((ctx, size) => {
    const { w, h } = size()
    const r = rng(7)
    const stars = Array.from({ length: Math.round((w * h) / 4200) }, () => ({
      x: r() * w,
      y: Math.pow(r(), 1.6) * h * 0.72,
      s: r() < 0.08 ? 1.6 + r() : 0.5 + r() * 0.9,
      tw: 0.6 + r() * 2.2,
      ph: r() * 6.28,
      c: r() < 0.15 ? '#ffe9b8' : r() < 0.25 ? '#cfe2ff' : '#ffffff',
    }))
    let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null
    let next = 4 + Math.random() * 6
    let t = 0
    return (dt) => {
      t += dt
      ctx.clearRect(0, 0, w, h)
      for (const s of stars) {
        const a = 0.45 + 0.55 * Math.sin(t * s.tw + s.ph) ** 2
        ctx.globalAlpha = a
        ctx.fillStyle = s.c
        ctx.fillRect(s.x - s.s / 2, s.y - s.s / 2, s.s, s.s)
        if (s.s > 1.5) {
          // Bright stars get a little cross-shaped glint.
          ctx.globalAlpha = a * 0.5
          ctx.fillRect(s.x - s.s * 3, s.y - 0.4, s.s * 6, 0.8)
          ctx.fillRect(s.x - 0.4, s.y - s.s * 3, 0.8, s.s * 6)
        }
      }
      next -= dt
      if (!shoot && next <= 0) {
        shoot = { x: w * (0.2 + Math.random() * 0.7), y: h * Math.random() * 0.25, vx: -(380 + Math.random() * 260), vy: 160 + Math.random() * 90, life: 1 }
        next = 7 + Math.random() * 10
      }
      if (shoot) {
        shoot.x += shoot.vx * dt
        shoot.y += shoot.vy * dt
        shoot.life -= dt * 0.9
        const tail = 0.22
        const g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * tail, shoot.y - shoot.vy * tail)
        g.addColorStop(0, `rgba(255,255,255,${Math.max(0, shoot.life)})`)
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.globalAlpha = 1
        ctx.strokeStyle = g
        ctx.lineWidth = 2
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(shoot.x, shoot.y)
        ctx.lineTo(shoot.x - shoot.vx * tail, shoot.y - shoot.vy * tail)
        ctx.stroke()
        if (shoot.life <= 0) shoot = null
      }
      ctx.globalAlpha = 1
    }
  }, { maxDpr: 1, fps: 24 })
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />
}

// ---------------------------------------------------------------------------
// Sleigh with eight reindeer silhouetted against the moon.
// ---------------------------------------------------------------------------
function Reindeer({ x, lead }: { x: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`} className="xm-deer">
      <ellipse cx="0" cy="30" rx="13" ry="6" />
      <path d="M10 27 Q15 18 18 14 L22 14 Q24 17 21 19 L16 22 Z" />
      <path d="M17 14 l-2 -8 M17 10 l-4 -2 M19 14 l3 -8 M20.5 10 l4 -2" className="xm-antler" />
      <g className="xm-legs-a">
        <path d="M8 34 l4 9 M-8 34 l-6 8" />
      </g>
      <g className="xm-legs-b">
        <path d="M5 34 l-3 9 M-5 34 l3 9" />
      </g>
      {lead && <circle className="xm-nose" cx="23" cy="16" r="2.4" />}
    </g>
  )
}

function Sleigh() {
  return (
    <div className="xm-sleigh">
      <svg viewBox="-20 0 460 60" className="xm-sleigh-bob">
        <g className="xm-sil">
          {/* reins */}
          <path d="M70 26 L 400 28" className="xm-rein" />
          {[400, 360, 320, 280, 240, 200, 160, 120].map((x, i) => (
            <Reindeer key={x} x={x} lead={i === 0} />
          ))}
          {/* sleigh */}
          <path d="M-6 22 Q-10 40 6 44 L64 44 Q78 44 80 34 L74 34 Q72 39 62 39 L10 39 Q2 38 4 24 Z" />
          <path d="M-2 48 Q34 52 70 48 Q84 47 86 40" className="xm-runner" />
          <path d="M8 24 L60 24 L66 34 L6 34 Z" />
          {/* sack and the driver */}
          <circle cx="16" cy="16" r="11" />
          <circle cx="44" cy="14" r="8" />
          <path d="M38 8 Q46 -4 54 6 Z" />
          <circle cx="55" cy="5" r="2.2" className="xm-pom" />
        </g>
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mountains and the village.
// ---------------------------------------------------------------------------
function Mountains() {
  const r = rng(3)
  // Alternate peaks and valleys so every peak has two real slopes.
  const pts: [number, number][] = []
  let x = -60
  for (let i = 0; x <= 1700; i++) {
    pts.push([x, i % 2 ? 250 + r() * 50 : 90 + r() * 110])
    x += 110 + r() * 90
  }
  const ridge = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join(' ')
  const lerp = (a: [number, number], b: [number, number], u: number) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
  const caps = pts.map((p, i) => {
    if (i % 2 || i === 0 || i === pts.length - 1) return null
    const d = 0.3 + r() * 0.12
    const [lx, ly] = lerp(p, pts[i - 1], d)
    const [rx, ry] = lerp(p, pts[i + 1], d * 0.9)
    const [mx1, my1] = lerp(p, pts[i - 1], d * 0.55)
    const [mx2, my2] = lerp(p, pts[i + 1], d * 0.5)
    // Jagged lower edge where the snow gives way to rock.
    return <path key={i} d={`M${p[0]} ${p[1]} L${lx} ${ly} L${mx1 + 6} ${my1 + 10} L${p[0] - 4} ${p[1] + (ly - p[1]) * 0.75} L${mx2 - 2} ${my2 + 12} L${p[0] + 10} ${p[1] + (ry - p[1]) * 0.8} L${rx} ${ry} Z`} />
  })
  return (
    <svg className="xm-layer xm-mtn" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="xm-mtn-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b5288" />
          <stop offset="0.6" stopColor="#22355f" />
          <stop offset="1" stopColor="#16264a" />
        </linearGradient>
      </defs>
      <path d={`${ridge} L1680 420 L-40 420 Z`} fill="url(#xm-mtn-g)" />
      <g fill="#e4edff" opacity="0.85">{caps}</g>
      <path d={ridge} fill="none" stroke="#8fa6d8" strokeOpacity="0.35" strokeWidth="1.5" />
    </svg>
  )
}

function Pine({ x, y, s, c = '#0d2a26' }: { x: number; y: number; s: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -60 L16 -30 L9 -30 L22 -8 L12 -8 L26 14 L-26 14 L-12 -8 L-22 -8 L-9 -30 L-16 -30 Z" fill={c} />
      <path d="M0 -60 L8 -45 Q0 -40 -8 -45 Z M-9 -30 Q0 -25 9 -30 L13 -22 Q0 -17 -13 -22 Z M-12 -8 Q0 -3 12 -8 L17 0 Q0 5 -17 0 Z" fill="#e8f1ff" opacity="0.85" />
      <rect x="-3" y="14" width="6" height="7" fill="#2a1a10" />
    </g>
  )
}

function House({ x, w, h, roof, wall, seed }: { x: number; w: number; h: number; roof: string; wall: string; seed: number }) {
  const r = rng(seed)
  const base = 300
  const top = base - h
  const rh = w * 0.42
  const wins = Math.max(1, Math.floor(w / 34))
  const chimX = x + w * (0.6 + r() * 0.2)
  return (
    <g>
      <rect x={chimX} y={top - rh * 0.75} width="10" height={rh * 0.75} fill="#3b2a2a" />
      <rect x={chimX - 2} y={top - rh * 0.75 - 4} width="14" height="5" fill="#eef4ff" rx="2" />
      <g className="xm-smoke" style={{ animationDelay: `${-r() * 6}s` }}>
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={chimX + 5} cy={top - rh * 0.75 - 8} r={5 + i} style={{ animationDelay: `${i * 1.5 + r()}s` }} />
        ))}
      </g>
      <rect x={x} y={top} width={w} height={h} fill={wall} />
      <path d={`M${x - 8} ${top + 2} L${x + w / 2} ${top - rh} L${x + w + 8} ${top + 2} Z`} fill={roof} />
      {/* Snow on the roof, drooping over the eaves */}
      <path
        d={`M${x - 10} ${top + 3} L${x + w / 2} ${top - rh - 4} L${x + w + 10} ${top + 3} Q${x + w + 6} ${top + 10} ${x + w - 2} ${top + 6} Q${x + w * 0.75} ${top + 12} ${x + w / 2} ${top + 5} Q${x + w * 0.25} ${top + 12} ${x + 4} ${top + 6} Q${x - 6} ${top + 10} ${x - 10} ${top + 3} Z`}
        fill="#f4f8ff"
      />
      {Array.from({ length: wins }, (_, i) => {
        const wx = x + ((i + 0.5) * w) / wins - 7
        return (
          <g key={i}>
            <rect x={wx - 5} y={top + h * 0.28 - 5} width="24" height="26" rx="8" fill="#ffb84d" opacity="0.28" />
            <rect className="xm-win" x={wx} y={top + h * 0.28} width="14" height="16" rx="1.5" style={{ animationDelay: `${-r() * 9}s`, animationDuration: `${5 + r() * 7}s` }} />
            <path d={`M${wx + 7} ${top + h * 0.28} v16 M${wx} ${top + h * 0.28 + 8} h14`} stroke={wall} strokeWidth="1.5" />
            <rect x={wx - 2} y={top + h * 0.28 + 15} width="18" height="3" fill="#f4f8ff" rx="1.5" />
          </g>
        )
      })}
      <rect x={x + w / 2 - 7} y={base - 22} width="14" height="22" rx="7" fill="#5a2e1a" />
      <circle cx={x + w / 2} cy={base - 26} r="5" fill="none" stroke="#2f7a3a" strokeWidth="3" />
      <circle cx={x + w / 2} cy={base - 31} r="1.6" fill="#e23a3a" />
    </g>
  )
}

function Village() {
  const houses = useMemo(() => {
    const r = rng(11)
    const out: { x: number; w: number; h: number; roof: string; wall: string; seed: number }[] = []
    const roofs = ['#7a2430', '#3c4a6b', '#5b3b2a', '#2f5a4a', '#6b2f52']
    const walls = ['#3a2c3a', '#2d3550', '#40322a', '#2b3a36', '#3b2d40']
    for (let x = 40; x < 1560; x += 120 + r() * 110) {
      if (x > 640 && x < 900) continue
      out.push({ x, w: 60 + r() * 50, h: 42 + r() * 30, roof: roofs[Math.floor(r() * roofs.length)], wall: walls[Math.floor(r() * walls.length)], seed: Math.floor(r() * 1e6) })
    }
    return out
  }, [])
  const pines = useMemo(() => {
    const r = rng(5)
    return Array.from({ length: 26 }, () => ({ x: r() * 1600, y: 290 + r() * 18, s: 0.55 + r() * 0.6 }))
  }, [])
  return (
    <svg className="xm-layer xm-village" viewBox="0 0 1600 340" preserveAspectRatio="xMidYMax slice">
      <path d="M0 250 Q200 210 420 245 T860 236 T1260 250 T1600 232 L1600 340 L0 340 Z" fill="#c9d8f2" />
      {pines.slice(0, 12).map((p, i) => (
        <Pine key={i} x={p.x} y={p.y - 28} s={p.s * 0.8} c="#173a38" />
      ))}
      {/* Little church with a glowing rose window and a ringing bell */}
      <g>
        <rect x="740" y="210" width="80" height="90" fill="#33304a" />
        <path d="M732 212 L780 176 L828 212 Z" fill="#5a2f3a" />
        <path d="M730 213 L780 172 L830 213 Q822 220 805 214 Q780 222 756 214 Q738 220 730 213 Z" fill="#f4f8ff" />
        <rect x="764" y="110" width="32" height="70" fill="#33304a" />
        <path d="M758 112 L780 56 L802 112 Z" fill="#5a2f3a" />
        <path d="M756 113 L780 52 L804 113 Q795 118 780 113 Q765 118 756 113 Z" fill="#f4f8ff" opacity="0.9" />
        <rect x="776" y="38" width="8" height="18" fill="#ffd36b" />
        <rect x="771" y="43" width="18" height="6" fill="#ffd36b" />
        <path className="xm-bell" d="M772 132 Q772 120 780 120 Q788 120 788 132 L791 137 L769 137 Z" fill="#ffcf4a" />
        <circle className="xm-win" cx="780" cy="236" r="12" style={{ animationDuration: '9s' }} />
        <path d="M780 224 v24 M768 236 h24" stroke="#33304a" strokeWidth="2" />
        <rect x="770" y="262" width="20" height="38" rx="10" fill="#5a2e1a" />
      </g>
      {houses.map((h, i) => (
        <House key={i} {...h} />
      ))}
      {pines.slice(12).map((p, i) => (
        <Pine key={i} x={p.x} y={p.y + 4} s={p.s} />
      ))}
      <path d="M0 300 Q300 284 620 298 T1200 294 T1600 300 L1600 340 L0 340 Z" fill="#e6eefc" />
      {/* street lamps */}
      {[300, 1080, 1430].map((x) => (
        <g key={x}>
          <rect x={x - 2} y="250" width="4" height="50" fill="#1e2230" />
          <rect x={x - 7} y="240" width="14" height="12" rx="2" fill="#1e2230" />
          <rect className="xm-lamp" x={x - 5} y="242" width="10" height="8" rx="1" />
          <circle className="xm-lamp-glow" cx={x} cy="246" r="34" />
        </g>
      ))}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// The tree: snow-dusted tiers, a light garland that twinkles in waves,
// glass baubles, a glowing star and presents (one of which keeps going missing).
// ---------------------------------------------------------------------------
const BULBS = ['#ff4d4d', '#ffd23f', '#4dff88', '#4dc3ff', '#ff7ad9']
const BAUBLES = [
  ['#ff5a5a', '#9b1020'],
  ['#ffe38a', '#b07d00'],
  ['#e8f0ff', '#7f93b8'],
  ['#6fb8ff', '#1c4f9c'],
  ['#c88bff', '#5a2296'],
]

function Tree() {
  const tiers = [0, 1, 2, 3].map((i) => {
    const apex = 58 + i * 92
    const base = apex + 160
    const hw = 74 + i * 42
    const n = 6 + i * 2
    let edge = ''
    for (let k = 0; k < n; k++) {
      const x1 = 200 + hw - ((k + 1) * 2 * hw) / n
      const xm = 200 + hw - ((k + 0.5) * 2 * hw) / n
      edge += ` Q${xm} ${base + 14} ${x1} ${base}`
    }
    return { apex, base, hw, edge }
  })
  const r = rng(21)
  const lights: { x: number; y: number; c: string; d: number }[] = []
  const wires: string[] = []
  tiers.forEach((t, i) => {
    const x0 = 200 - t.hw * 0.55
    const y0 = t.apex + 70
    const x1 = 200 + t.hw * 0.92
    const y1 = t.base - 4
    const cx = 200 - t.hw * 0.1
    const cy = t.base + 26
    wires.push(`M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`)
    const n = 7 + i * 2
    for (let k = 0; k <= n; k++) {
      const u = k / n
      const x = (1 - u) ** 2 * x0 + 2 * (1 - u) * u * cx + u * u * x1
      const y = (1 - u) ** 2 * y0 + 2 * (1 - u) * u * cy + u * u * y1
      lights.push({ x, y, c: BULBS[(k + i) % BULBS.length], d: (k + i * 3) * 0.18 })
    }
  })
  const baubles: { x: number; y: number; r: number; c: string[] }[] = []
  tiers.forEach((t) => {
    for (let k = 0; k < 3 + Math.round(t.hw / 40); k++) {
      const v = 0.35 + r() * 0.6
      const y = t.apex + 30 + v * 120
      const spread = ((y - t.apex) / 160) * t.hw * 0.8
      baubles.push({ x: 200 + (r() * 2 - 1) * spread, y, r: 6 + r() * 4, c: BAUBLES[Math.floor(r() * BAUBLES.length)] })
    }
  })
  return (
    <svg className="xm-tree" viewBox="0 0 400 600">
      <defs>
        <linearGradient id="xm-needles" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2f7d4a" />
          <stop offset="0.55" stopColor="#1c5a35" />
          <stop offset="1" stopColor="#0f3a22" />
        </linearGradient>
        <radialGradient id="xm-star-glow">
          <stop offset="0" stopColor="#fff6c8" stopOpacity="0.95" />
          <stop offset="0.4" stopColor="#ffd23f" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffd23f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="xm-star-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff5b0" />
          <stop offset="1" stopColor="#f2a600" />
        </linearGradient>
        {BAUBLES.map(([a, b], i) => (
          <radialGradient key={i} id={`xm-b${i}`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.25" stopColor={a} />
            <stop offset="1" stopColor={b} />
          </radialGradient>
        ))}
      </defs>
      <rect x="182" y="510" width="36" height="52" fill="#5b3a1e" />
      <rect x="182" y="510" width="12" height="52" fill="#6f4a28" />
      {tiers
        .slice()
        .reverse()
        .map((t, i) => (
          <g key={i}>
            <path d={`M200 ${t.apex} L${200 + t.hw} ${t.base}${t.edge} Z`} fill="url(#xm-needles)" />
            {/* snow resting on each tier */}
            <path
              d={`M${200 - t.hw - 4} ${t.base + 1} Q${200 - t.hw * 0.5} ${t.base - 12} 200 ${t.base - 6} Q${200 + t.hw * 0.4} ${t.base - 2} ${200 + t.hw * 0.7} ${t.base - 6} L${200 + t.hw * 0.72} ${t.base + 2} Q${200} ${t.base + 6} ${200 - t.hw - 4} ${t.base + 1} Z`}
              fill="#f2f7ff"
              opacity="0.9"
            />
            <path d={`M200 ${t.apex} L${200 - t.hw * 0.55} ${t.apex + 90} L${200 - t.hw * 0.35} ${t.apex + 88} Z`} fill="#f2f7ff" opacity="0.55" />
          </g>
        ))}
      {wires.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="#0a1f12" strokeWidth="1.6" />
      ))}
      {baubles.map((b, i) => (
        <g key={i} className="xm-bauble" style={{ animationDelay: `${-i * 0.7}s`, transformOrigin: `${b.x}px ${b.y - b.r - 4}px` }}>
          <line x1={b.x} y1={b.y - b.r - 5} x2={b.x} y2={b.y - b.r} stroke="#c9a54a" strokeWidth="1" />
          <circle cx={b.x} cy={b.y} r={b.r} fill={`url(#xm-b${BAUBLES.indexOf(b.c as [string, string])})`} />
          <rect x={b.x - 2.5} y={b.y - b.r - 2} width="5" height="3" fill="#c9a54a" />
        </g>
      ))}
      {lights.map((l, i) => (
        <g key={i} className="xm-light" style={{ animationDelay: `${l.d}s`, color: l.c }}>
          <circle cx={l.x} cy={l.y} r="11" fill="currentColor" className="xm-light-halo" />
          <ellipse cx={l.x} cy={l.y + 2} rx="3.4" ry="4.6" fill="currentColor" />
          <rect x={l.x - 1.8} y={l.y - 4} width="3.6" height="2.4" fill="#1d2a20" />
        </g>
      ))}
      {/* star */}
      <circle cx="200" cy="44" r="60" fill="url(#xm-star-glow)" className="xm-star-glow" />
      <g className="xm-rays">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M200 44 L197 -6 L203 -6 Z" fill="#fff3b0" opacity="0.35" transform={`rotate(${i * 30} 200 44)`} />
        ))}
      </g>
      <path d="M200 16 L208 36 L230 37 L213 51 L219 72 L200 60 L181 72 L187 51 L170 37 L192 36 Z" fill="url(#xm-star-fill)" stroke="#fff6c8" strokeWidth="1.5" />
      {/* presents */}
      <g>
        <rect x="96" y="522" width="70" height="52" rx="3" fill="#c8202f" />
        <rect x="126" y="522" width="10" height="52" fill="#ffd23f" />
        <rect x="96" y="540" width="70" height="9" fill="#ffd23f" />
        <path d="M131 522 Q112 504 118 516 Q122 524 131 522 Q150 504 144 516 Q140 524 131 522" fill="#ffd23f" />
        <g className="xm-gift-stolen">
          <rect x="226" y="528" width="58" height="46" rx="3" fill="#2f6fd6" />
          <path d="M226 528 L284 528 M226 540 L284 540 M226 552 L284 552 M226 564 L284 564" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="5" />
          <rect x="250" y="528" width="9" height="46" fill="#fff" />
          <path d="M254 528 Q238 512 242 522 Q246 530 254 528 Q270 512 266 522 Q262 530 254 528" fill="#fff" />
        </g>
        <rect x="282" y="548" width="48" height="26" rx="3" fill="#2f9a55" />
        <rect x="302" y="548" width="8" height="26" fill="#e23a3a" />
        <rect x="160" y="556" width="44" height="20" rx="3" fill="#9b55e8" />
        <rect x="178" y="556" width="7" height="20" fill="#ffd23f" />
      </g>
      <path d="M40 576 Q200 556 370 576 L380 600 L30 600 Z" fill="#eef4ff" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Snowman with a waving arm, a fluttering scarf and the countdown sign.
// ---------------------------------------------------------------------------
function Snowman() {
  const [sleeps] = useState(sleepsText)
  return (
    <svg className="xm-snowman" viewBox="0 0 300 320">
      <defs>
        <radialGradient id="xm-snow-ball" cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#e6eefc" />
          <stop offset="1" stopColor="#a9bede" />
        </radialGradient>
      </defs>
      {/* sign */}
      <g transform="translate(206 150) rotate(4)">
        <rect x="26" y="20" width="8" height="140" fill="#6b4524" />
        <rect x="-18" y="0" width="96" height="44" rx="5" fill="#8a5a2e" stroke="#5a3818" strokeWidth="3" />
        <path d="M-18 6 Q30 -8 78 6 L78 0 Q30 -14 -18 0 Z" fill="#f4f8ff" />
        <text x="30" y="20" textAnchor="middle" className="xm-sign-a">
          🎄
        </text>
        <text x="30" y="36" textAnchor="middle" className="xm-sign">
          {sleeps}
        </text>
      </g>
      <ellipse cx="120" cy="300" rx="90" ry="12" fill="#b8cbe9" opacity="0.6" />
      {/* arms */}
      <g className="xm-arm-wave">
        <path d="M150 168 L206 120 M190 133 L200 114 M196 128 L214 126" stroke="#5b3a1e" strokeWidth="5" strokeLinecap="round" fill="none" />
      </g>
      <path d="M90 170 L38 150 M52 155 L40 136 M50 155 L32 162" stroke="#5b3a1e" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="120" cy="250" r="56" fill="url(#xm-snow-ball)" />
      <circle cx="120" cy="170" r="42" fill="url(#xm-snow-ball)" />
      <circle cx="120" cy="104" r="32" fill="url(#xm-snow-ball)" />
      {[150, 172, 194].map((y) => (
        <circle key={y} cx="120" cy={y} r="4.5" fill="#1d1d24" />
      ))}
      {/* scarf */}
      <path d="M88 128 Q120 142 152 128 L154 140 Q120 156 86 140 Z" fill="#d42a35" />
      <path d="M96 132 l0 12 M110 136 l0 13 M124 137 l0 13 M138 135 l0 12" stroke="#2f9a55" strokeWidth="5" />
      <g className="xm-scarf-tail">
        <path d="M134 138 L146 182 L128 186 L122 142 Z" fill="#d42a35" />
        <path d="M126 158 L144 154 M128 170 L146 167" stroke="#2f9a55" strokeWidth="5" />
        <path d="M128 186 l-2 6 M134 185 l0 7 M140 184 l2 6" stroke="#d42a35" strokeWidth="2" />
      </g>
      {/* face */}
      <circle cx="109" cy="97" r="3.6" fill="#1d1d24" />
      <circle cx="131" cy="97" r="3.6" fill="#1d1d24" />
      <circle cx="110" cy="96" r="1" fill="#fff" />
      <circle cx="132" cy="96" r="1" fill="#fff" />
      <path d="M120 104 L148 110 L120 111 Z" fill="#ff8a1f" />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={106 + i * 7} cy={118 + Math.sin((i / 4) * Math.PI) * 4} r="2" fill="#1d1d24" />
      ))}
      <circle cx="102" cy="110" r="5" fill="#ff8aa0" opacity="0.35" />
      <circle cx="138" cy="110" r="5" fill="#ff8aa0" opacity="0.35" />
      {/* hat */}
      <rect x="92" y="70" width="56" height="8" rx="3" fill="#1d1d24" />
      <rect x="100" y="34" width="40" height="40" rx="3" fill="#1d1d24" />
      <rect x="100" y="62" width="40" height="7" fill="#c8202f" />
      <circle cx="132" cy="65" r="4" fill="#2f9a55" />
      <circle cx="136" cy="62" r="2" fill="#e23a3a" />
      <path d="M98 36 Q120 26 142 36 L142 40 Q120 32 98 40 Z" fill="#f4f8ff" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Grumble: an original grumpy green gremlin who hates Christmas cheer. He peeks
// from behind the tree, then tiptoes across the snow with a stolen present.
// ---------------------------------------------------------------------------
function GrumbleArt({ sack }: { sack?: boolean }) {
  return (
    <svg viewBox="0 0 170 210" className="xm-grumble-art">
      <defs>
        <radialGradient id="xm-fur" cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#9be05a" />
          <stop offset="0.6" stopColor="#5fae2e" />
          <stop offset="1" stopColor="#3a7a1a" />
        </radialGradient>
      </defs>
      {sack && (
        <g className="xm-sack">
          <path d="M118 96 Q166 92 164 150 Q160 182 120 180 Q92 176 98 140 Q102 110 118 96 Z" fill="#8a6a42" />
          <path d="M112 100 Q124 86 134 98" stroke="#5a4226" strokeWidth="5" fill="none" />
          <rect x="116" y="76" width="26" height="22" rx="2" fill="#2f6fd6" transform="rotate(-12 129 87)" />
          <rect x="125" y="76" width="7" height="22" fill="#fff" transform="rotate(-12 129 87)" />
          <rect x="138" y="84" width="18" height="16" rx="2" fill="#c8202f" transform="rotate(14 147 92)" />
          <path d="M120 120 Q136 126 150 118" stroke="#6b5030" strokeWidth="2" fill="none" />
        </g>
      )}
      {/* legs, tiptoeing */}
      <g className="xm-g-leg-a">
        <path d="M66 168 Q60 186 52 196 Q62 202 74 196 Q74 184 78 170 Z" fill="#4f9426" />
      </g>
      <g className="xm-g-leg-b">
        <path d="M94 168 Q98 186 96 196 Q108 202 116 194 Q108 182 104 168 Z" fill="#4f9426" />
      </g>
      {/* body with ragged fur */}
      <path d="M52 110 Q46 80 70 72 L104 72 Q126 80 120 112 Q126 150 112 172 L106 166 L102 176 L96 168 L90 178 L84 168 L78 178 L72 168 L66 176 L60 166 L54 170 Q44 148 52 110 Z" fill="url(#xm-fur)" />
      <path d="M70 120 Q86 130 102 120 Q100 150 86 154 Q72 150 70 120 Z" fill="#b8e88a" opacity="0.5" />
      {/* arms: one clutching the sack, one creeping */}
      <path d="M118 100 Q136 104 132 122" stroke="#4f9426" strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M54 102 Q34 110 30 92" stroke="#4f9426" strokeWidth="11" strokeLinecap="round" fill="none" className="xm-g-sneak" />
      <path d="M26 88 l-6 -6 M30 86 l-2 -9 M34 87 l3 -8" stroke="#3a7a1a" strokeWidth="3" strokeLinecap="round" />
      {/* head */}
      <g className="xm-g-head">
        <path d="M44 40 L24 22 L50 30 Z M126 40 L148 20 L120 30 Z" fill="#5fae2e" />
        <path d="M44 38 L32 28 L48 32 Z M126 38 L140 26 L122 32 Z" fill="#ff9ab0" opacity="0.5" />
        <path d="M48 50 Q44 18 86 16 Q128 18 124 50 Q128 82 86 84 Q44 82 48 50 Z" fill="url(#xm-fur)" />
        <path d="M58 22 l-4 -8 l8 5 l2 -9 l5 8 l4 -7 l3 8" stroke="#5fae2e" strokeWidth="4" fill="none" strokeLinejoin="round" />
        {/* striped beanie with a droopy pom */}
        <path d="M52 30 Q86 -8 122 28 Q90 18 52 30 Z" fill="#e23a3a" />
        <path d="M66 18 Q86 10 108 16" stroke="#fff" strokeWidth="4" fill="none" />
        <path d="M120 26 Q138 16 146 34" stroke="#e23a3a" strokeWidth="7" fill="none" strokeLinecap="round" />
        <circle cx="147" cy="38" r="7" fill="#fff" />
        {/* sly eyes */}
        <ellipse cx="72" cy="48" rx="9" ry="7" fill="#fff36b" />
        <ellipse cx="100" cy="48" rx="9" ry="7" fill="#fff36b" />
        <g className="xm-g-eyes">
          <circle cx="75" cy="49" r="3.4" fill="#c2211c" />
          <circle cx="103" cy="49" r="3.4" fill="#c2211c" />
        </g>
        <path d="M60 38 L84 46 M112 38 L90 46" stroke="#2c5a12" strokeWidth="5" strokeLinecap="round" />
        {/* the grin */}
        <path d="M62 62 Q86 82 112 60 Q108 72 86 76 Q66 74 62 62 Z" fill="#2a1414" />
        <path d="M66 64 L70 69 L74 66 L78 71 L82 67 L86 72 L90 67 L94 71 L98 66 L102 69 L108 63" stroke="#fffbe0" strokeWidth="2.4" fill="none" strokeLinejoin="round" />
        <path d="M58 60 Q62 58 64 62 M114 58 Q110 57 108 61" stroke="#2c5a12" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function Grumble() {
  return (
    <div className="xm-grumble" aria-hidden>
      <div className="xm-grumble-bob">
        <GrumbleArt sack />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Bokeh: soft out-of-focus fairy lights drifting in the foreground.
// ---------------------------------------------------------------------------
function Bokeh() {
  const dots = useMemo(() => {
    const r = rng(41)
    return Array.from({ length: 8 }, () => ({ x: r() * 100, y: 40 + r() * 55, s: 30 + r() * 70, c: BULBS[Math.floor(r() * BULBS.length)], d: r() * 20, dur: 14 + r() * 16 }))
  }, [])
  return (
    <div className="xm-bokeh">
      {dots.map((d, i) => (
        <span key={i} style={{ left: `${d.x}%`, top: `${d.y}%`, width: d.s, height: d.s, color: d.c, animationDelay: `${-d.d}s`, animationDuration: `${d.dur}s` }} />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The whole scene.
// ---------------------------------------------------------------------------
export function ChristmasScene() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || reduced()) return
    let raf = 0
    let tx = 0
    let ty = 0
    let x = 0
    let y = 0
    const move = (e: PointerEvent) => {
      tx = (e.clientX / innerWidth) * 2 - 1
      ty = (e.clientY / innerHeight) * 2 - 1
      if (!raf) raf = requestAnimationFrame(step)
    }
    // Ease toward the cursor so the parallax glides instead of snapping.
    const step = () => {
      x += (tx - x) * 0.08
      y += (ty - y) * 0.08
      el.style.setProperty('--px', x.toFixed(4))
      el.style.setProperty('--py', y.toFixed(4))
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(step) : 0
    }
    addEventListener('pointermove', move, { passive: true })
    return () => {
      removeEventListener('pointermove', move)
      cancelAnimationFrame(raf)
    }
  }, [])
  return (
    <div ref={ref} className="xm-scene">
      <div className="xm-sky" />
      <div className="xm-p0">
        <StarSky />
      </div>
      <div className="xm-moon-wrap xm-p0">
        <div className="xm-moon" />
      </div>
      <Sleigh />
      <div className="xm-p1">
        <Mountains />
      </div>
      <div className="xm-p2">
        <Village />
      </div>
      <div className="xm-p3 xm-front">
        <div className="xm-peek" aria-hidden>
          <GrumbleArt />
        </div>
        <Tree />
        <Snowman />
        <Grumble />
      </div>
      <Bokeh />
      <SnowStorm pile density={1} />
      <div className="xm-vignette" />
    </div>
  )
}

/** Over a chat's own photo: snow plus a few soft fairy-light glows. */
export function ChristmasParticles() {
  return (
    <div className="absolute inset-0">
      <Bokeh />
      <SnowStorm density={0.7} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// String of lights hung along the top of the window (clicks pass through).
// ---------------------------------------------------------------------------
export function ChristmasLights() {
  const [w, setW] = useState(() => innerWidth)
  useEffect(() => {
    const on = () => setW(innerWidth)
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  const span = 66
  const n = Math.ceil(w / span) + 1
  let wire = 'M0 2'
  const bulbs: { x: number; y: number; c: string; i: number }[] = []
  for (let i = 0; i < n; i++) {
    const x0 = i * span
    wire += ` Q${x0 + span / 2} 14 ${x0 + span} 2`
    bulbs.push({ x: x0 + span / 2, y: 7, c: BULBS[i % BULBS.length], i })
  }
  return (
    <svg className="xm-garland" width={w} height="26" viewBox={`0 0 ${w} 26`}>
      <path d={wire} fill="none" stroke="#14301c" strokeWidth="2" />
      {bulbs.map((b) => (
        <g key={b.i} className="xm-gbulb" style={{ color: b.c, animationDelay: `${(b.i % 5) * 0.4}s`, transformOrigin: `${b.x}px ${b.y}px` }}>
          <circle cx={b.x} cy={b.y + 9} r="9" fill="currentColor" opacity="0.22" />
          <rect x={b.x - 2.5} y={b.y} width="5" height="4" rx="1" fill="#2a3a2c" />
          <ellipse cx={b.x} cy={b.y + 9} rx="3.6" ry="5.4" fill="currentColor" />
          <ellipse cx={b.x - 1.1} cy={b.y + 7.5} rx="1" ry="2" fill="#fff" opacity="0.6" />
        </g>
      ))}
    </svg>
  )
}
