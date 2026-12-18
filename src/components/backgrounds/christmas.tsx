import village from './village.webp'
import { SnowStorm } from './snowstorm'

function Reindeer({ x, lead }: { x: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`} className="xm-deer">
      <g className="xm-stride" style={{ animationDelay: `${-x * 0.004}s` }}>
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

// Anchor the glow to actual lights in the artwork. The scene and the lights
// share one aspect ratio, including when the chat panel resizes.
const lights = [
  [1075, 193], [1073, 286], [1114, 321], [1039, 356], [1090, 397],
  [1003, 426], [1146, 454], [1049, 478], [1192, 522], [976, 557],
  [1096, 608], [1211, 655], [950, 678], [1040, 727], [1249, 753],
  [543, 770], [797, 753], [1550, 619], [288, 695],
]

export function ChristmasScene() {
  return (
    <div className="xm-scene" style={{ backgroundImage: `url("${village}")` }}>
      <div className="xm-landscape">
        {lights.map(([x, y], i) => (
          <i key={x} style={{
            left: `${x / 1672 * 100}%`, top: `${y / 941 * 100}%`,
            animationDelay: `${-i * 1.73}s`, animationDuration: `${3.4 + (i % 5) * 0.67}s`,
          }} />
        ))}
      </div>
      <div className="xm-moonlight" />
      <Sleigh />
      <SnowStorm density={0.66} crystals={false} fps={60} />
    </div>
  )
}

export function ChristmasParticles() {
  return <SnowStorm density={0.42} crystals={false} fps={60} />
}
