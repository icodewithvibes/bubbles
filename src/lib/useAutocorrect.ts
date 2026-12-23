// Wires the quiet autocorrect (./autocorrect.ts) into a textarea.
//  - Only the word you just finished (by typing a space or . , ! ? ; :) can change. Never older
//    words, never on send, never on paste, never while an IME is composing.
//  - Backspace right after a fix undoes it (like Gboard); Esc or tapping the chip undoes it and
//    keeps the space. An undone word is remembered and never changed again.
//  - Words you send twice, and everyone's names, are learned and left alone.
//  - The dictionary loads in the background after the box is first used, so the app never waits.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { atSentenceStart, prepareDict, check, foreignContext, protectedSpot, wordBefore, type Dict } from './autocorrect'

const KEY = 'bubbles.autocorrect'
const KEEP = 'bubbles.acKeep'
const SEEN = 'bubbles.acSeen'
const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k)
    return v === null ? d : (JSON.parse(v) as T)
  } catch {
    return d
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* private mode */
  }
}

export const autocorrectOn = () => read(KEY, true)
export const setAutocorrectOn = (on: boolean) => write(KEY, on)

let dict: Dict | null = null
let loading: Promise<void> | null = null
const load = () =>
  (loading ??= import('./autocorrect-words').then(async (m) => {
    dict = await prepareDict(m.TARGETS, m.KNOWN)
  }))

const keep = new Set<string>(read<string[]>(KEEP, []))
const learned = new Set(keep)
/** Everyone's names (so "gabbu" or "jonny" in lowercase are never "fixed"). */
export function learnNames(list: string[]) {
  for (const n of list) for (const w of n.toLowerCase().split(/[^a-z]+/)) if (w.length > 1) learned.add(w)
}
const learn = (w: string) => {
  keep.add(w.toLowerCase())
  learned.add(w.toLowerCase())
  write(KEEP, [...keep].slice(-2000))
}

/** Words someone sends on purpose more than once become theirs. */
export function learnFromMessage(text: string) {
  if (!dict) return
  const seen = read<Record<string, number>>(SEEN, {})
  for (const raw of text.match(/[A-Za-z]+/g) || []) {
    const w = raw.toLowerCase()
    if (w.length < 3 || keep.has(w) || dict.count.has(w) || dict.known.has(w)) continue
    seen[w] = (seen[w] || 0) + 1
    if (seen[w] >= 2) {
      learn(w)
      delete seen[w]
    }
  }
  const ks = Object.keys(seen)
  if (ks.length > 500) for (const k of ks.slice(0, ks.length - 500)) delete seen[k]
  write(SEEN, seen)
}

export interface Fix {
  start: number // where the word starts
  from: string // what they typed
  to: string // what it became
  tail: string // the space or punctuation that ended the word
  value: string // prefix through the triggering separator
  suggested?: boolean // left as typed until explicitly accepted
}

const BOUNDARY = /^[ .,!?;:\n]$/

export function useAutocorrect(ta: React.RefObject<HTMLTextAreaElement | null>, text: string, setText: (t: string) => void) {
  const [fix, setFix] = useState<Fix | null>(null)
  const caret = useRef<number | null>(null)
  const on = useRef<boolean | null>(null)
  if (on.current === null) on.current = autocorrectOn()

  useEffect(() => {
    const el = ta.current
    if (!el) return
    const warm = () => {
      if (on.current) void load()
    }
    el.addEventListener('focus', warm)
    const sync = () => {
      on.current = autocorrectOn()
      if (!on.current) setFix(null)
      if (document.activeElement === el) warm()
    }
    sync()
    addEventListener('storage', sync)
    addEventListener('bubbles:autocorrect', sync)
    return () => {
      el.removeEventListener('focus', warm)
      removeEventListener('storage', sync)
      removeEventListener('bubbles:autocorrect', sync)
    }
  }, [ta])

  // Put the caret back where it belongs after React re-renders the text (no cursor jumps).
  useLayoutEffect(() => {
    const el = ta.current
    if (el && caret.current !== null) {
      el.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  }, [text, ta])

  // The chip fades after a few quiet seconds, but Backspace right after the word still undoes it
  // (like iOS). The fix is forgotten once that word itself is edited.
  const [faded, setFaded] = useState(false)
  useEffect(() => {
    if (!fix) return
    if (!text.startsWith(fix.value) || (fix.suggested && text !== fix.value)) return setFix(null)
    setFaded(false)
    const t = setTimeout(() => setFaded(true), 4500)
    return () => clearTimeout(t)
  }, [fix, text])

  /** Call from onChange. Returns the text to store (corrected or as typed). */
  const onInput = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>): string => {
      const el = e.target
      const value = el.value
      const ne = e.nativeEvent as InputEvent
      // One key, or a chunk ending in a space (swipe typing, some Android keyboards).
      const tail = ne.data?.slice(-1) ?? ''
      if (!on.current || !dict || ne.isComposing || ne.inputType !== 'insertText' || !BOUNDARY.test(tail)) return value
      const pos = el.selectionStart
      if (pos !== el.selectionEnd || value[pos - 1] !== tail) return value
      const end = pos - 1
      const { start, word } = wordBefore(value, end)
      if (!word || /['’]/.test(word) || protectedSpot(value, start, end) || foreignContext(value.slice(0, start), dict, learned)) return value
      if (/\S/.test(value.slice(end + 1, end + 2) || '')) return value // typing in the middle of a word
      const v = check(word, dict, { learned, sentenceStart: atSentenceStart(value, start), before: value.slice(0, start) })
      if (!v.to || v.to === word) {
        if (v.suggestion && pos === value.length) {
          setFix({ start, from: word, to: v.suggestion, tail, value, suggested: true })
        }
        return value
      }
      if (el.maxLength >= 0 && value.length + v.to.length - word.length > el.maxLength) return value
      const next = value.slice(0, start) + v.to + value.slice(end)
      caret.current = pos + (v.to.length - word.length)
      setFix({ start, from: word, to: v.to, tail, value: next.slice(0, caret.current) })
      return next
    },
    [],
  )

  const accept = useCallback(() => {
    const el = ta.current
    if (!fix?.suggested || !el || !on.current || el.value !== fix.value) return
    const next = fix.value.slice(0, fix.start) + fix.to + fix.tail
    if (el.maxLength >= 0 && next.length > el.maxLength) return
    caret.current = next.length
    setText(next)
    setFix({ ...fix, suggested: false, value: next })
    el.focus()
  }, [fix, setText, ta])

  /** Put back what they typed. `dropTail` = Backspace (also removes the space, like Gboard). */
  const undo = useCallback(
    (dropTail = false) => {
      const el = ta.current
      if (!fix || fix.suggested || !el || !el.value.startsWith(fix.value)) return false
      const at = fix.start + fix.to.length
      if (el.value.slice(fix.start, at) !== fix.to) return false
      const rest = el.value.slice(at + (dropTail ? fix.tail.length : 0))
      const next = el.value.slice(0, fix.start) + fix.from + rest
      caret.current = dropTail ? fix.start + fix.from.length : Math.max(
        fix.start + fix.from.length + fix.tail.length,
        el.selectionStart + fix.from.length - fix.to.length,
      )
      learn(fix.from)
      setFix(null)
      setText(next)
      el.focus()
      return true
    },
    [fix, setText, ta],
  )

  /** Call from onKeyDown first; returns true if the key was used to undo a fix. */
  const onKey = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!fix || e.nativeEvent.isComposing) return false
      if (fix.suggested) {
        if (e.key !== 'Escape') return false
        e.preventDefault()
        setFix(null)
        return true
      }
      const el = e.currentTarget
      const right = el.selectionStart === el.selectionEnd && el.value.slice(0, el.selectionStart) === fix.value
      if (!right) return false
      if (e.key === 'Backspace' || e.key === 'Escape') {
        e.preventDefault()
        return undo(e.key === 'Backspace')
      }
      return false
    },
    [fix, undo],
  )

  return { fix, faded, onInput, onKey, undo, accept }
}
