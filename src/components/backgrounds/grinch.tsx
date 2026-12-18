import { useEffect, useRef } from 'react'
import { useLocal } from '@/lib/local'
import { get } from '@/store'
import grumble from './grumble.webp'
import portrait from './grinch.webp'

// Movement is confined to the non-interactive layer behind the conversation.
const peeks = [
  [[0, -115, 0, -12], [.34, -28, 1, 5], [.64, -23, -4, -5], [.85, -22, -3, -4], [1, -115, 2, -10]],
  [[0, -115, 0, 0], [.18, -44, 0, 8], [.34, -92, 3, -6], [.55, -17, -6, -7], [.86, -16, 0, 5], [1, -115, 0, 0]],
  [[0, -115, 18, 10], [.45, -26, 0, -8], [.7, -20, -16, 5], [.88, -18, -18, 9], [1, -115, -2, 0]],
].map((motion) => motion.map(([offset, x, y, angle]) => ({
  offset, transform: `translate(${x}%,${y}%) rotate(${angle}deg)`, easing: 'ease-in-out',
})))

export function Grinch() {
  const disabled = useLocal((s) => s.hideGrinch)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host || disabled) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const face = host.firstElementChild as HTMLElement
    const image = face.querySelector('img')!
    let timer = 0
    let generation = 0
    let imp = Math.random() > .5
    let previous = Math.floor(Math.random() * peeks.length)
    let active: Animation | undefined
    let retreat: Animation | undefined
    const hide = () => {
      generation++
      clearTimeout(timer)
      active?.cancel()
      retreat?.cancel()
      window.removeEventListener('pointermove', scare)
    }
    const schedule = (first = false) => {
      hide()
      if (!motion.matches && !document.hidden) timer = window.setTimeout(visit, first ? 35000 + Math.random() * 45000 : 90000 + Math.random() * 120000)
    }
    const scare = (e: PointerEvent) => {
      const r = face.getBoundingClientRect()
      if (e.clientX < r.left - 16 || e.clientX > r.right + 16 || e.clientY < r.top - 16 || e.clientY > r.bottom + 16) return
      const from = getComputedStyle(face).transform
      hide()
      retreat = face.animate([{ transform: from }, { transform: 'translateX(-115%)' }], { duration: 290, easing: 'ease-in' })
      retreat.onfinish = () => schedule()
    }
    const visit = async () => {
      if (get().modal || document.hidden || motion.matches) return schedule()
      const current = generation
      image.src = imp ? grumble : portrait
      try {
        await image.decode()
      } catch {
        if (current === generation) schedule()
        return
      }
      if (current !== generation) return
      if (get().modal) return schedule()
      // Prefer a free edge so the face doesn't disappear behind a long bubble.
      const bounds = host.parentElement!.getBoundingClientRect()
      if (bounds.height < 210) return schedule()
      const size = host.offsetWidth
      const firstRight = Math.random() > .5
      const start = Math.random()
      let best = 0
      let top = 0
      let right = firstRight
      // Sample both edges, starting at a random height. Only hit-test at
      // arrival, never during scrolling or while the animation is playing.
      for (let i = 0; i < 24; i++) {
        const side = i % 2 ? !firstRight : firstRight
        const y = bounds.height * (.2 + .6 * ((start + Math.floor(i / 2) * .382) % 1))
        const x = side ? bounds.right - size * .34 : bounds.left + size * .34
        let score = 0
        for (const offset of [0, -.12, .12, -.25, .25, -.36, .36, .48]) {
          const at = document.elementFromPoint(x, bounds.top + y + size * offset)
          if (!at || at.closest('.msg-col, .msg-av, .details, .modal, .chat-head, .composer, .search-panel')) break
          score++
        }
        if (score > best) {
          best = score
          top = y
          right = side
          if (best === 8) break
        }
      }
      if (best < 3) return schedule()
      host.style.top = (top / bounds.height) * 100 + '%'
      host.classList.toggle('right', right)
      host.classList.toggle('grumble', imp)
      imp = !imp
      previous = (previous + 1 + Math.floor(Math.random() * (peeks.length - 1))) % peeks.length
      active = face.animate(peeks[previous], { duration: 4200 + Math.random() * 1600 })
      active.onfinish = () => schedule()
      window.addEventListener('pointermove', scare, { passive: true })
    }
    const reset = () => schedule(true)
    motion.addEventListener('change', reset)
    document.addEventListener('visibilitychange', reset)
    reset()
    return () => {
      hide()
      motion.removeEventListener('change', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [disabled])
  return disabled ? null : <div ref={ref} className="xm-peek" aria-hidden>
    <div className="xm-lean">
      <img alt="" decoding="async" />
    </div>
    {/* Composite the supplied white-background portrait over the night sky.
        Key the neutral highlights while retaining the green coat and red bauble. */}
    <svg width="0" height="0" style={{ position: 'absolute', width: 0, height: 0 }}>
      <filter id="xm-key" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0.94 0 0 0 0  0 1.02 0 0 0  0 0 1 0 0  0 0 -5 4.65 0" />
      </filter>
    </svg>
  </div>
}
