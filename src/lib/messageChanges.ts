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
