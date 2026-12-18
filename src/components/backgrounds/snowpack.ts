// Leave one pixel for the icy rim and its glints. Messages have an 18px inset.
export const COLUMN = 6

export function snowpack(width: number, height: number, previous?: Float32Array) {
  const max = Math.min(11, height * .05)
  const count = Math.ceil(width / COLUMN) + 2
  const limit = Float32Array.from({ length: count }, (_, i) =>
    max * (.78 + .14 * Math.sin(i * .19) + .08 * Math.cos(i * .47)))
  const heap = limit.map((top, i) => previous
    ? Math.min(top, previous[Math.round(i * (previous.length - 1) / (count - 1))])
    : top * .21)

  function land(index: number, amount: number) {
    for (let i = Math.max(0, index - 2); i <= Math.min(count - 1, index + 2); i++) {
      heap[i] = Math.min(limit[i], heap[i] + amount * (1 - .4 * Math.abs(i - index)))
    }
  }

  function settle(dt: number) {
    // Fine powder fills the gaps between visible landings.
    for (let i = 0; i < count; i++) {
      heap[i] = Math.min(limit[i], heap[i] + .22 * dt)
    }
  }
  return { heap, max, land, settle }
}
