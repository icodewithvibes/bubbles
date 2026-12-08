// Forward a message to another conversation (text, GIFs, stickers, photos,
// videos and voice messages). Large media stored in pieces is re-sent as a file.
import { useState } from 'react'

import { isChunked, loadChunked } from '@/lib/chunks'
import { blobToDataUrl, FAILED, LIMITS, PENDING } from '@/lib/media'
import { chatTitle, msgLabel, sortedChats } from '@/lib/select'
import type { Chat, Message } from '@/lib/types'
import { postMessage } from '@/services/session'
import { closeModal, get, openModal, set, toast } from '@/store'
import { sendFiles } from './Media'
import { ChatAvatar, Modal } from './ui'

async function forwardTo(m: Message, target: Chat) {
  const media = m.media
  if (!media) {
    await postMessage(target, { text: m.text, image: m.image ?? null, sticker: m.sticker })
    return
  }
  if (media.url === PENDING || media.url === FAILED) throw new Error("That one hasn't finished sending yet")
  if (!isChunked(media.url)) {
    // Inline (data URL) or hosted file: the same link works in any chat.
    await postMessage(target, { text: m.text, media })
    return
  }
  const src = await loadChunked(get().msgChatId ?? '', m.id, media.mime)
  const blob = await (await fetch(src)).blob()
  if (media.kind === 'audio') {
    const url = await blobToDataUrl(blob)
    if (url.length > LIMITS.inline) throw new Error('That voice message is too long to forward')
    await postMessage(target, { media: { ...media, url, path: '' } })
    return
  }
  const ext = media.mime.split('/')[1]?.split(';')[0] || 'bin'
  // sendFiles attaches the open chat's pending reply; keep it out of the forward.
  const reply = get().replyTo
  set({ replyTo: null })
  await sendFiles(target, [new File([blob], `forwarded.${ext}`, { type: media.mime })], m.text)
  set({ replyTo: reply })
}

function ForwardDialog({ m }: { m: Message }) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const chats = sortedChats().filter((c) => (c.lastMessage || c.type === 'group') && chatTitle(c).toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <Modal cls="small forward-modal" title="Forward">
      <div className="fwd-preview">{m.text || msgLabel(m)}</div>
      <input className="fwd-search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="fwd-list">
        {chats.map((c) => (
          <button
            key={c.id}
            className="fwd-row"
            disabled={!!busy}
            onClick={async () => {
              setBusy(c.id)
              try {
                await forwardTo(m, c)
                closeModal()
                toast(`Forwarded to ${chatTitle(c)}`)
              } catch (e) {
                toast((e as Error).message || "Couldn't forward that", 'error')
                setBusy(null)
              }
            }}
          >
            <ChatAvatar c={c} size={34} withPresence={false} />
            <span>{chatTitle(c)}</span>
            {busy === c.id && <span className="mk-spinner" />}
          </button>
        ))}
        {!chats.length && <p className="fwd-empty">No conversations match.</p>}
      </div>
    </Modal>
  )
}

export const openForward = (m: Message) => openModal(<ForwardDialog m={m} />)
