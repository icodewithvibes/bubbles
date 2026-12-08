// App-wide extras: Ctrl/Cmd+K quick switcher, and an offline banner.
import { useEffect, useState } from 'react'

import { useLocal } from '@/lib/local'
import { chatTitle, isUnread, previewText, sortedChats } from '@/lib/select'
import { closeModal, get, openModal } from '@/store'
import { ChatAvatar, Ic } from './ui'

function QuickSwitcher() {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const pins = useLocal((s) => s.pins)
  const query = q.trim().toLowerCase()
  const current = get().route
  const all = sortedChats().filter((c) => c.lastMessage || c.type === 'group')
  // Empty box: unread first, then pinned, then recent (minus the one you're in).
  const list = query
    ? all.filter((c) => chatTitle(c).toLowerCase().includes(query)).sort((a, b) => +chatTitle(b).toLowerCase().startsWith(query) - +chatTitle(a).toLowerCase().startsWith(query))
    : [...all]
        .filter((c) => !(current.view === 'chat' && current.id === c.id))
        .sort((a, b) => +isUnread(b) - +isUnread(a) || +pins.includes(b.id) - +pins.includes(a.id))
  const shown = list.slice(0, 8)
  const go = (id: string) => {
    closeModal()
    location.hash = `#/chat/${id}`
  }
  return (
    <div className="modal quick-switch" role="dialog" aria-modal="true" aria-label="Jump to a conversation">
      <div className="qs-field">
        <Ic name="search" />
        <input
          autoFocus
          placeholder="Jump to a conversation…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setI(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setI((x) => Math.min(shown.length - 1, x + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setI((x) => Math.max(0, x - 1))
            } else if (e.key === 'Enter' && shown[i]) {
              e.preventDefault()
              go(shown[i].id)
            }
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div className="qs-list" role="listbox">
        {shown.map((c, k) => (
          <button key={c.id} role="option" aria-selected={k === i} className={`qs-row ${k === i ? 'on' : ''} ${isUnread(c) ? 'unread' : ''}`} onMouseEnter={() => setI(k)} onClick={() => go(c.id)}>
            <ChatAvatar c={c} size={32} withPresence={false} />
            <span className="qs-text">
              <b>{chatTitle(c)}</b>
              <small>{previewText(c)}</small>
            </span>
            {isUnread(c) && <i className="qs-dot" />}
          </button>
        ))}
        {!shown.length && <p className="qs-empty">No conversations match “{q}”.</p>}
      </div>
      <p className="qs-hint">
        <kbd>↑</kbd>
        <kbd>↓</kbd> to choose · <kbd>Enter</kbd> to open
      </p>
    </div>
  )
}

/** Ctrl/Cmd+K anywhere opens the switcher; pressing it again closes it. */
export function useQuickSwitcher() {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const open = !!document.querySelector('.quick-switch')
        if (open) closeModal()
        else if (!get().modal) openModal(<QuickSwitcher />)
      }
    }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [])
}

/** A slim banner while the device is offline. Messages still queue and send on reconnect. */
export function OfflineBanner() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    addEventListener('online', on)
    addEventListener('offline', off)
    return () => {
      removeEventListener('online', on)
      removeEventListener('offline', off)
    }
  }, [])
  if (online) return null
  return (
    <div className="offline-banner" role="status">
      <Ic name="wifiOff" />
      You're offline. Messages will send when you reconnect.
    </div>
  )
}
