import type { Message } from './types'

interface Change<T> {
  doc: T
  oldIndex: number
  newIndex: number
}

// Firestore supplies sequential indices in newest-first order. The UI displays
// oldest first. Reuse untouched message objects so memoized rows stay mounted
// without reformatting their contents on every acknowledgement or reaction.
export function updateMessages<T>(previous: Message[], changes: Change<T>[], decode: (doc: T) => Message): Message[] {
  if (!changes.length) return previous
  const next = previous.slice()
  for (const { doc, oldIndex, newIndex } of changes) {
    if (oldIndex === newIndex) {
      next[next.length - 1 - oldIndex] = decode(doc)
      continue
    }
    if (oldIndex >= 0) next.splice(next.length - 1 - oldIndex, 1)
    if (newIndex >= 0) next.splice(next.length - newIndex, 0, decode(doc))
  }
  return next
}

// Same message content? Firestore hands back new objects on every snapshot, even when
// nothing changed. Comparing the plain data lets us keep the old object, so its memoized
// row doesn't re-render (and re-parse markdown, links, media) for no reason.
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  // Firestore Timestamps (and Dates): equal when they point at the same moment.
  const ta = a as { toMillis?: () => number; getTime?: () => number }
  const tb = b as { toMillis?: () => number; getTime?: () => number }
  if (typeof ta.toMillis === 'function' && typeof tb.toMillis === 'function') return ta.toMillis() === tb.toMillis()
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  for (const k of ka) if (!sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false
  return true
}

/** `fresh`, but with any message whose content is unchanged swapped for its old object. */
export function reuseUnchanged(previous: Message[], fresh: Message[]): Message[] {
  if (!previous.length) return fresh
  const byId = new Map(previous.map((m) => [m.id, m]))
  let same = previous.length === fresh.length
  const out = fresh.map((m, i) => {
    const old = byId.get(m.id)
    const keep = old && sameData(old, m) ? old : m
    if (keep !== previous[i]) same = false
    return keep
  })
  // Nothing changed at all: hand back the very same array so nothing downstream updates.
  return same ? previous : out
}
