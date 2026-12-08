// Hand-drawn SVG art for the games: a thumbnail scene per game (picker tiles
// and chat cards) and shared pieces used on the boards.
import type { ReactNode } from 'react'

const HEART = 'M50 88S8 62 4 34C1 16 14 4 28 4c10 0 18 6 22 14C54 10 62 4 72 4c14 0 27 12 24 30C92 62 50 88 50 88z'

function Frame({ id, from, to, children }: { id: string; from: string; to: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 160 110" className="g-thumb" aria-hidden>
      <defs>
        <linearGradient id={`th-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <radialGradient id={`th-${id}-shine`} cx="0.25" cy="0" r="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="160" height="110" rx="16" fill={`url(#th-${id})`} />
      {children}
      <rect width="160" height="110" rx="16" fill={`url(#th-${id}-shine)`} />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------
export function XMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" style={{ width: size, height: size }} className="g-x">
      <XMarkG />
    </svg>
  )
}
export function XMarkG() {
  return (
    <g>
      <defs>
        <linearGradient id="g-xg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7a6e" />
          <stop offset="1" stopColor="#e0241b" />
        </linearGradient>
      </defs>
      <path d="M10 10l20 20M30 10L10 30" stroke="#8f120c" strokeWidth="8" strokeLinecap="round" transform="translate(0 1.5)" opacity="0.35" />
      <path d="M10 10l20 20M30 10L10 30" stroke="url(#g-xg)" strokeWidth="7" strokeLinecap="round" />
      <path d="M11 9.5l6 6" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
    </g>
  )
}
export function OMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" style={{ width: size, height: size }} className="g-o">
      <OMarkG />
    </svg>
  )
}
export function OMarkG() {
  return (
    <g>
      <defs>
        <linearGradient id="g-og" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7cc4ff" />
          <stop offset="1" stopColor="#0a64ff" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="21.5" r="11" stroke="#04318a" strokeWidth="7.5" fill="none" opacity="0.3" />
      <circle cx="20" cy="20" r="11" stroke="url(#g-og)" strokeWidth="7" fill="none" />
      <path d="M12 15a10 10 0 0 1 6-5" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
  )
}

/** A checkers piece: rim, grooves and an optional gold crown. */
export function CheckerPiece({ side, king }: { side: 'r' | 'b'; king?: boolean }) {
  const [a, b, rim] = side === 'r' ? ['#ff8a80', '#d81e14', '#7a0d08'] : ['#6a6a72', '#1f1f24', '#000']
  return (
    <svg viewBox="0 0 40 40" className="ck-svg">
      <defs>
        <radialGradient id={`ckp-${side}`} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </radialGradient>
      </defs>
      <circle cx="20" cy="22" r="17" fill={rim} />
      <circle cx="20" cy="20" r="17" fill={`url(#ckp-${side})`} />
      <circle cx="20" cy="20" r="12.5" fill="none" stroke={rim} strokeOpacity="0.45" strokeWidth="1.4" />
      <circle cx="20" cy="20" r="9" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="1.2" />
      <path d="M8 14a14 14 0 0 1 9-8" stroke="#fff" strokeOpacity="0.45" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      {king && (
        <g>
          <path d="M11 25 L12 14 L16.5 19 L20 11 L23.5 19 L28 14 L29 25 Z" fill="#ffd23f" stroke="#a87600" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="11" y="24.5" width="18" height="3.5" rx="1" fill="#f2b400" stroke="#a87600" strokeWidth="1" />
          <circle cx="20" cy="11" r="1.6" fill="#ff4d4d" />
          <circle cx="12" cy="14" r="1.3" fill="#4dc3ff" />
          <circle cx="28" cy="14" r="1.3" fill="#4dc3ff" />
        </g>
      )}
    </svg>
  )
}

export function RockArt({ w }: { w?: number }) {
  return (
    <svg viewBox="0 0 60 50" className="rps-art" style={w ? { width: w, height: (w * 5) / 6 } : undefined}>
      <RockArtG />
    </svg>
  )
}
export function RockArtG() {
  return (
    <g>
      <defs>
        <radialGradient id="rk" cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#d9d4cc" />
          <stop offset="0.6" stopColor="#8f877c" />
          <stop offset="1" stopColor="#5a534a" />
        </radialGradient>
      </defs>
      <ellipse cx="30" cy="46" rx="22" ry="3.5" fill="#000" opacity="0.2" />
      <path d="M8 38 Q4 24 14 14 Q22 4 36 8 Q52 10 55 26 Q58 40 46 44 Q28 48 14 45 Q9 43 8 38Z" fill="url(#rk)" />
      <path d="M18 16 Q26 10 34 12" stroke="#fff" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M38 22 l6 5 M30 34 l7 -3 M20 28 l4 4" stroke="#4a443c" strokeOpacity="0.5" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="44" cy="36" r="2" fill="#4a443c" opacity="0.35" />
    </g>
  )
}
export function PaperArt({ w }: { w?: number }) {
  return (
    <svg viewBox="0 0 60 50" className="rps-art" style={w ? { width: w, height: (w * 5) / 6 } : undefined}>
      <PaperArtG />
    </svg>
  )
}
export function PaperArtG() {
  return (
    <g>
      <ellipse cx="30" cy="47" rx="20" ry="3" fill="#000" opacity="0.18" />
      <path d="M14 4 L40 4 L50 14 L50 44 L14 44 Z" fill="#fffdf6" stroke="#d6cfbf" strokeWidth="1.2" />
      <path d="M40 4 L40 14 L50 14 Z" fill="#e8e0cc" />
      {[14, 20, 26, 32, 38].map((y) => (
        <path key={y} d={`M19 ${y + 2} H${y < 15 ? 36 : 45}`} stroke="#9ec5ff" strokeWidth="1" />
      ))}
      <path d="M17 6 V42" stroke="#ff8a9a" strokeWidth="1" />
    </g>
  )
}
export function ScissorsArt({ w }: { w?: number }) {
  return (
    <svg viewBox="0 0 60 50" className="rps-art" style={w ? { width: w, height: (w * 5) / 6 } : undefined}>
      <ScissorsArtG />
    </svg>
  )
}
export function ScissorsArtG() {
  return (
    <g>
      <ellipse cx="30" cy="47" rx="20" ry="3" fill="#000" opacity="0.18" />
      <path d="M30 26 L56 8 L58 11 Z" fill="#d7dde6" stroke="#8a93a3" strokeWidth="1" />
      <path d="M30 26 L56 40 L54 43 Z" fill="#c4ccd8" stroke="#8a93a3" strokeWidth="1" />
      <path d="M33 24 L54 10" stroke="#fff" strokeWidth="1" strokeOpacity="0.8" />
      <circle cx="30" cy="26" r="2.4" fill="#5a6272" />
      <circle cx="15" cy="16" r="9" fill="none" stroke="#ff5c8a" strokeWidth="5" />
      <circle cx="15" cy="36" r="9" fill="none" stroke="#ff5c8a" strokeWidth="5" />
      <path d="M22 20 L29 25 M22 32 L29 27" stroke="#ff5c8a" strokeWidth="5" strokeLinecap="round" />
      <path d="M9 11a8 8 0 0 1 6-3" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </g>
  )
}

// Pairs card faces: little icons, each its own colour.
export const PAIR_ICONS: Record<string, { c: string; node: ReactNode }> = {
  heart: { c: '#ff5c9a', node: <path d={HEART} transform="translate(9 10) scale(.22)" fill="#ff5c9a" /> },
  star: { c: '#ffc93c', node: <path d="M20 7l3.8 8 8.7 1-6.4 6 1.7 8.6L20 26.4l-7.8 4.2 1.7-8.6-6.4-6 8.7-1z" fill="#ffc93c" stroke="#d99a00" strokeWidth="1" /> },
  moon: {
    c: '#8f8cff',
    node: (
      <g>
        <path d="M24 8a12 12 0 1 0 8 18A10 10 0 1 1 24 8z" fill="#ffe08a" />
        <circle cx="30" cy="11" r="1.4" fill="#fff" />
        <circle cx="10" cy="12" r="1" fill="#fff" />
      </g>
    ),
  },
  cat: {
    c: '#ff9f43',
    node: (
      <g>
        <path d="M9 14 L12 6 L17 12 L23 12 L28 6 L31 14 Q34 30 20 32 Q6 30 9 14Z" fill="#ff9f43" />
        <circle cx="15.5" cy="19" r="1.8" fill="#3b2410" />
        <circle cx="24.5" cy="19" r="1.8" fill="#3b2410" />
        <path d="M18.5 23 L20 24.5 L21.5 23" stroke="#3b2410" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d="M6 22 H13 M6 25 H13 M27 22 H34 M27 25 H34" stroke="#3b2410" strokeWidth="0.8" />
      </g>
    ),
  },
  flower: {
    c: '#ff7ad9',
    node: (
      <g>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="20" cy="12" rx="5" ry="7" fill="#ff9fe2" transform={`rotate(${a} 20 20)`} />
        ))}
        <circle cx="20" cy="20" r="5" fill="#ffd23f" />
      </g>
    ),
  },
  cherry: {
    c: '#e0244b',
    node: (
      <g>
        <path d="M20 6 Q16 16 13 24 M20 6 Q24 16 28 22" stroke="#3f8f3a" strokeWidth="1.8" fill="none" />
        <path d="M20 6 Q28 4 30 10 Q24 10 20 6Z" fill="#4caf50" />
        <circle cx="13" cy="27" r="6" fill="#e0244b" />
        <circle cx="28" cy="25" r="6" fill="#e0244b" />
        <circle cx="11" cy="25" r="1.6" fill="#fff" opacity="0.7" />
        <circle cx="26" cy="23" r="1.6" fill="#fff" opacity="0.7" />
      </g>
    ),
  },
  cupcake: {
    c: '#c86bff',
    node: (
      <g>
        <path d="M11 20 H29 L26 33 H14 Z" fill="#ffb3c7" />
        <path d="M14 20 L15 33 M18 20 L18.5 33 M22 20 L21.5 33 M26 20 L25 33" stroke="#ff8aa8" strokeWidth="1" />
        <path d="M9 21 Q9 12 20 10 Q31 12 31 21 Z" fill="#f5e6ff" />
        <circle cx="20" cy="8.5" r="3" fill="#e0244b" />
        {[13, 18, 24, 27].map((x, i) => (
          <rect key={i} x={x} y={14 + (i % 2) * 3} width="2.4" height="1" rx="0.5" fill={['#4dc3ff', '#ffd23f', '#4dff88', '#ff5c9a'][i]} transform={`rotate(${i * 30} ${x} 15)`} />
        ))}
      </g>
    ),
  },
  planet: {
    c: '#4dc3ff',
    node: (
      <g>
        <circle cx="20" cy="20" r="9" fill="#4dc3ff" />
        <path d="M13 17 Q20 14 27 18" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" fill="none" />
        <ellipse cx="20" cy="21" rx="17" ry="5" fill="none" stroke="#ffd23f" strokeWidth="2" transform="rotate(-18 20 21)" />
        <circle cx="33" cy="9" r="1.2" fill="#fff" />
      </g>
    ),
  },
}

// ---------------------------------------------------------------------------
// Thumbnails
// ---------------------------------------------------------------------------
export const TttThumb = () => (
  <Frame id="ttt" from="#1e3c72" to="#2a5298">
    <g stroke="#e8f0ff" strokeOpacity="0.85" strokeWidth="3" strokeLinecap="round">
      <path d="M62 18 V92 M98 18 V92 M34 44 H126 M34 68 H126" />
    </g>
    <g transform="translate(34 18)">
      <g transform="scale(.65)"><XMarkG /></g>
    </g>
    <g transform="translate(67 44)">
      <g transform="scale(.65)"><OMarkG /></g>
    </g>
    <g transform="translate(102 68)">
      <g transform="scale(.65)"><XMarkG /></g>
    </g>
    <g transform="translate(102 18)">
      <g transform="scale(.65)"><OMarkG /></g>
    </g>
    <g transform="translate(67 68)">
      <g transform="scale(.65)"><XMarkG /></g>
    </g>
    <path d="M40 98 L124 14" stroke="#ffd23f" strokeWidth="4" strokeLinecap="round" opacity="0.9" strokeDasharray="4 6" />
  </Frame>
)

export const FourThumb = () => (
  <Frame id="four" from="#0f2b8c" to="#2a5cff">
    <rect x="22" y="26" width="116" height="78" rx="10" fill="#1f49e0" stroke="#0d2a99" strokeWidth="3" />
    {Array.from({ length: 20 }, (_, i) => {
      const c = i % 5
      const r = Math.floor(i / 5)
      const v = [0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 1, 2, 2, 0, 1, 1, 2, 1, 1][i]
      const fill = v === 1 ? 'url(#d1)' : v === 2 ? 'url(#d2)' : '#0b1440'
      return <circle key={i} cx={36 + c * 22} cy={40 + r * 19} r="8" fill={fill} />
    })}
    <defs>
      <radialGradient id="d1" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#ff8a80" />
        <stop offset="1" stopColor="#c01d14" />
      </radialGradient>
      <radialGradient id="d2" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#fff3a0" />
        <stop offset="1" stopColor="#c9a200" />
      </radialGradient>
    </defs>
    <circle cx="80" cy="12" r="8" fill="url(#d1)" />
    <path d="M80 22 V30" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="2 3" />
  </Frame>
)

export const DotsThumb = () => (
  <Frame id="dots" from="#3a1c71" to="#7f53ac">
    <rect x="44" y="22" width="24" height="24" rx="3" fill="#ff375f" opacity="0.55" />
    <rect x="68" y="46" width="24" height="24" rx="3" fill="#0a84ff" opacity="0.55" />
    <rect x="44" y="46" width="24" height="24" rx="3" fill="#ff375f" opacity="0.55" />
    <g strokeWidth="4" strokeLinecap="round">
      <path d="M44 22 H68 V46 M44 22 V70 H68 M68 46 V70" stroke="#ff375f" />
      <path d="M68 46 H92 V70 H68 M92 22 V46 M92 70 H116" stroke="#4da6ff" />
    </g>
    {Array.from({ length: 16 }, (_, i) => (
      <circle key={i} cx={44 + (i % 4) * 24} cy={22 + Math.floor(i / 4) * 24} r="3.5" fill="#fff" />
    ))}
  </Frame>
)

export const CheckersThumb = () => (
  <Frame id="ck" from="#4a2511" to="#8a4a22">
    <g transform="translate(30 8)">
      {Array.from({ length: 20 }, (_, i) => (
        <rect key={i} x={(i % 5) * 20} y={Math.floor(i / 5) * 24} width="20" height="24" fill={(i + Math.floor(i / 5)) % 2 ? '#a8693d' : '#f0d9b5'} />
      ))}
    </g>
    <g transform="translate(30 30)">
      <CheckerSmall side="r" />
    </g>
    <g transform="translate(70 54)">
      <CheckerSmall side="r" king />
    </g>
    <g transform="translate(90 6)">
      <CheckerSmall side="b" />
    </g>
    <g transform="translate(50 6)">
      <CheckerSmall side="b" />
    </g>
    <path d="M60 46 Q72 30 86 22" stroke="#30d158" strokeWidth="3" fill="none" strokeDasharray="3 4" strokeLinecap="round" />
  </Frame>
)
function CheckerSmall({ side, king }: { side: 'r' | 'b'; king?: boolean }) {
  return (
    <g transform="translate(-1 1) scale(.55)">
      <CheckerPieceInner side={side} king={king} />
    </g>
  )
}
function CheckerPieceInner({ side, king }: { side: 'r' | 'b'; king?: boolean }) {
  const [a, b, rim] = side === 'r' ? ['#ff8a80', '#d81e14', '#7a0d08'] : ['#6a6a72', '#1f1f24', '#000']
  return (
    <>
      <circle cx="20" cy="23" r="17" fill={rim} />
      <circle cx="20" cy="20" r="17" fill={b} />
      <circle cx="16" cy="15" r="9" fill={a} opacity="0.5" />
      <circle cx="20" cy="20" r="12" fill="none" stroke={rim} strokeOpacity="0.5" strokeWidth="1.6" />
      {king && <path d="M11 25 L12 14 L16.5 19 L20 11 L23.5 19 L28 14 L29 25 Z" fill="#ffd23f" stroke="#a87600" strokeWidth="1.2" />}
    </>
  )
}

export const RpsThumb = () => (
  <Frame id="rps" from="#0f5132" to="#2fb36a">
    <g transform="translate(8 34) scale(0.9)">
      <RockArtG />
    </g>
    <g transform="translate(56 18) scale(0.9) rotate(-8 30 25)">
      <PaperArtG />
    </g>
    <g transform="translate(102 40) scale(0.9)">
      <ScissorsArtG />
    </g>
    <text x="80" y="100" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800" opacity="0.85">
      VS
    </text>
  </Frame>
)

export const FlipThumb = () => (
  <Frame id="flip" from="#0b5d3b" to="#14905c">
    <g stroke="#0a4a2f" strokeWidth="1.5">
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${30 + i * 25} 10 V100 M30 ${10 + i * 22.5} H130`} />
      ))}
    </g>
    {[
      [42, 32, 'w'],
      [67, 32, 'b'],
      [67, 55, 'w'],
      [92, 55, 'b'],
      [42, 55, 'b'],
      [92, 78, 'w'],
      [117, 32, 'w'],
    ].map(([x, y, c], i) => (
      <g key={i}>
        <ellipse cx={x as number} cy={(y as number) + 2.5} rx="10" ry="9" fill="#000" opacity="0.3" />
        <circle cx={x as number} cy={y as number} r="10" fill={c === 'w' ? '#f4f4f0' : '#1b1b1f'} />
        <circle cx={(x as number) - 3} cy={(y as number) - 3} r="3.5" fill="#fff" opacity={c === 'w' ? 0.9 : 0.2} />
      </g>
    ))}
    {/* a disc mid-flip */}
    <ellipse cx="117" cy="78" rx="10" ry="3.5" fill="#f4f4f0" />
    <ellipse cx="117" cy="80" rx="10" ry="3.5" fill="#1b1b1f" />
    <path d="M104 70 q13 -10 26 0" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.5" fill="none" strokeDasharray="2 3" />
  </Frame>
)

export const PebblesThumb = () => (
  <Frame id="pebbles" from="#5b3a1e" to="#9b6a3c">
    <rect x="8" y="22" width="144" height="66" rx="33" fill="#7a4d27" stroke="#4a2c12" strokeWidth="3" />
    <ellipse cx="26" cy="55" rx="12" ry="24" fill="#4a2c12" />
    <ellipse cx="134" cy="55" rx="12" ry="24" fill="#4a2c12" />
    {[0, 1, 2, 3].map((i) =>
      [0, 1].map((r) => <ellipse key={`${i}${r}`} cx={52 + i * 19} cy={40 + r * 30} rx="8" ry="9" fill="#4a2c12" />),
    )}
    {[
      [52, 40, '#ff5c9a'],
      [55, 43, '#4dc3ff'],
      [71, 70, '#ffd23f'],
      [90, 40, '#4dff88'],
      [87, 37, '#c86bff'],
      [109, 70, '#ff5c9a'],
      [130, 50, '#4dc3ff'],
      [136, 58, '#ffd23f'],
      [24, 60, '#4dff88'],
      [28, 50, '#ff9f43'],
    ].map(([x, y, c], i) => (
      <g key={i}>
        <ellipse cx={x as number} cy={y as number} rx="4" ry="3.4" fill={c as string} />
        <circle cx={(x as number) - 1.3} cy={(y as number) - 1.2} r="1.1" fill="#fff" opacity="0.7" />
      </g>
    ))}
  </Frame>
)

export const PairsThumb = () => (
  <Frame id="pairs" from="#8e2de2" to="#ff6fb5">
    {[
      [26, 30, -14, false, ''],
      [52, 22, -5, true, 'heart'],
      [80, 20, 5, false, ''],
      [106, 26, 14, true, 'heart'],
    ].map(([x, y, rot, up, ic], i) => (
      <g key={i} transform={`rotate(${rot} ${(x as number) + 14} ${(y as number) + 38})`}>
        <rect x={(x as number) + 1} y={(y as number) + 3} width="30" height="42" rx="5" fill="#000" opacity="0.2" />
        <rect x={x as number} y={y as number} width="30" height="42" rx="5" fill={up ? '#fff' : '#5b2bd6'} stroke="#fff" strokeWidth="2" />
        {up ? (
          <g transform={`translate(${(x as number) - 3} ${(y as number) + 4}) scale(.9)`}>{PAIR_ICONS[ic as string].node}</g>
        ) : (
          <path d={`M${(x as number) + 15} ${(y as number) + 13} l5 8 -5 8 -5 -8z`} fill="#ff9fe2" opacity="0.8" />
        )}
      </g>
    ))}
    <path d="M62 82 q20 10 42 0" stroke="#ffd23f" strokeWidth="3" fill="none" strokeLinecap="round" />
  </Frame>
)

export const DartsThumb = () => (
  <Frame id="darts" from="#1a1a2e" to="#3a2a5e">
    <circle cx="70" cy="56" r="42" fill="#2a2a2a" />
    <DartBoardRings cx={70} cy={56} r={38} />
    <g transform="translate(76 46) rotate(-35)">
      <DartShape />
    </g>
    <g transform="translate(62 62) rotate(-20)">
      <DartShape c="#4dc3ff" />
    </g>
    <text x="134" y="34" textAnchor="middle" fill="#ffd23f" fontSize="16" fontWeight="900">
      180
    </text>
    <path d="M122 40 l24 0" stroke="#ffd23f" strokeWidth="2" />
  </Frame>
)

// Board rings, reused by the thumbnail (simplified: 20 wedges).
export function DartBoardRings({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const wedge = (i: number, r0: number, r1: number, fill: string) => {
    const a0 = ((i - 0.5) * 18 - 90) * (Math.PI / 180)
    const a1 = ((i + 0.5) * 18 - 90) * (Math.PI / 180)
    const p = (rr: number, a: number) => `${cx + rr * Math.cos(a)} ${cy + rr * Math.sin(a)}`
    return <path key={`${i}-${r0}`} d={`M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)} Z`} fill={fill} />
  }
  const out: ReactNode[] = []
  for (let i = 0; i < 20; i++) {
    const dark = i % 2 === 0
    out.push(wedge(i, r * 0.1, r * 0.55, dark ? '#1c1c1c' : '#f1e6c8'))
    out.push(wedge(i, r * 0.55, r * 0.62, dark ? '#d42a35' : '#1f9a55'))
    out.push(wedge(i, r * 0.62, r * 0.93, dark ? '#1c1c1c' : '#f1e6c8'))
    out.push(wedge(i, r * 0.93, r, dark ? '#d42a35' : '#1f9a55'))
  }
  return (
    <g>
      {out}
      <circle cx={cx} cy={cy} r={r * 0.1} fill="#1f9a55" />
      <circle cx={cx} cy={cy} r={r * 0.045} fill="#d42a35" />
    </g>
  )
}

export function DartShape({ c = '#ff5c9a' }: { c?: string }) {
  return (
    <g>
      <path d="M0 0 L-4 -1.2 L-4 1.2 Z" fill="#c9ced6" />
      <rect x="-14" y="-2" width="10" height="4" rx="1.5" fill="#8a93a3" />
      <rect x="-12" y="-2" width="1" height="4" fill="#5a6272" />
      <rect x="-9" y="-2" width="1" height="4" fill="#5a6272" />
      <rect x="-20" y="-1" width="6" height="2" fill="#5a6272" />
      <path d="M-20 0 L-30 -8 L-27 0 L-30 8 Z" fill={c} />
    </g>
  )
}

/** The games button: a chunky little controller. */
export function GamesIcon() {
  return (
    <svg viewBox="0 0 32 32" className="games-ico" aria-hidden>
      <defs>
        <linearGradient id="gi-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b98cff" />
          <stop offset="1" stopColor="#7a3df0" />
        </linearGradient>
      </defs>
      <path d="M9 8.5h14c4.2 0 6.6 3 7.3 8.2.6 4.4-.2 7.3-2.6 7.3-2 0-3.1-1.6-4.4-3.4-.6-.8-1.3-1.1-2.3-1.1h-10c-1 0-1.7.3-2.3 1.1C7.4 22.4 6.3 24 4.3 24c-2.4 0-3.2-2.9-2.6-7.3C2.4 11.5 4.8 8.5 9 8.5z" fill="url(#gi-body)" />
      <path d="M6 11.5c1-1.3 2.2-1.8 3.6-1.8" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <path d="M8.2 12.6h2v2.2h2.2v2h-2.2V19h-2v-2.2H6v-2h2.2z" fill="#fff" />
      <circle cx="22.6" cy="13.4" r="1.55" fill="#ffd23f" />
      <circle cx="25.6" cy="16.2" r="1.55" fill="#ff5c9a" />
      <circle cx="19.6" cy="16.2" r="1.55" fill="#4dc3ff" />
      <circle cx="22.6" cy="19" r="1.55" fill="#4dff88" />
      <rect x="14" y="12.2" width="4" height="1.4" rx=".7" fill="#fff" opacity=".6" />
    </svg>
  )
}
