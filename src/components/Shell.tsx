import { ActionIcon } from './ActionIcon'
import { memo } from 'react'
import { fmtListTime, ms } from '@/kit/util.js'
import {
  chatTitle,
  incoming,
  isMuted,
  isUnread,
  myDnd,
  presenceOf,
  presenceText,
  previewText,
  sortedChats,
  typers,
} from '@/lib/select'
import type { Chat } from '@/lib/types'
import { N, enableNotifications, markRead, setStatus, toggleMute } from '@/services/session'
import { set, useStore } from '@/store'
import { openCompose, openInstallHelp, openSettings, pickAvatar } from './Dialogs'
import { usePeek } from './Peek'
import { togglePin, useLocal } from '@/lib/local'
import { Avatar, ChatAvatar, Ic, Logo, Moon, openMenu } from './ui'

const pref = (k: string, d: string) => {
  try {
    return localStorage.getItem(`bubbles.${k}`) ?? d
  } catch {
    return d
  }
}

function useNav() {
  useStore((s) => s.chats)
  useStore((s) => s.users)
  useStore((s) => s.rels)
  return useStore((s) => s.route)
}

export function Rail() {
  const route = useNav()
  const chats = sortedChats()
  const unreadDms = chats.filter((c) => c.type === 'dm' && isUnread(c))
  const groups = chats.filter((c) => c.type === 'group')
  const activeId = route.view === 'chat' ? route.id : null
  const home = route.view !== 'chat' || useStore.getState().chats[route.id]?.type === 'dm'
  const pending = incoming().length
  const item = (c: Chat) => {
    const unread = isUnread(c)
    return (
      <a key={c.id} className={`rail-item ${activeId === c.id ? 'active' : ''} ${unread ? 'unread' : ''}`} href={`#/chat/${c.id}`} data-tip={chatTitle(c)} aria-label={chatTitle(c)} data-agent="rail-chat">
        <span className="rail-pill" />
        <ChatAvatar c={c} size={48} withPresence={false} />
        {unread && c.type === 'dm' && <span className="rail-badge">1</span>}
      </a>
    )
  }
  return (
    <nav id="rail" className="rail" aria-label="Servers" data-agent="rail">
      <a className={`rail-item rail-home ${home ? 'active' : ''}`} href="#/friends" data-tip="Direct Messages" aria-label="Direct Messages" data-agent="rail-home">
        <span className="rail-pill" />
        <span className="rail-logo">
          <Logo />
        </span>
        {pending > 0 && <span className="rail-badge">{pending}</span>}
      </a>
      {unreadDms.map(item)}
      <span className="rail-sep" />
      {groups.map(item)}
      <button className="rail-item rail-add" data-tip="Create a Group" aria-label="Create a Group" data-agent="new-group" onClick={() => openCompose(true)}>
        <ActionIcon name="plus" />
      </button>
    </nav>
  )
}

const ChatRow = memo(function ChatRow({ c, active, title, preview, muted }: {
  c: Chat; active: boolean; title: string; preview: string; muted: boolean; day: string
}) {
  // Only conversations with a typing indicator need to react to its expiry.
  const typing = useStore(() => !!c.typing && typers(c).length > 0)
  const lm = c.lastMessage
  const peek = usePeek(c)
  const pinned = useLocal((s) => s.pins.includes(c.id))
  const draft = useLocal((s) => active ? undefined : s.drafts[c.id])
  return (
    <>
    <a
      {...peek.bind}
      className={`chat-row ${active ? 'active' : ''} ${isUnread(c) ? 'unread' : ''}`}
      data-agent="chat-row"
      data-chat-name={chatTitle(c)}
      aria-label={`${chatTitle(c)}${isUnread(c) ? ", unread" : ""}`}
      aria-current={active ? 'page' : undefined}
      href={`#/chat/${c.id}`}
      onContextMenu={(e) => {
        e.preventDefault()
        openMenu(
          [
            { id: 'pin', label: pinned ? 'Unpin' : 'Pin', icon: <Ic name="pin" />, run: () => togglePin(c.id) },
            { id: 'read', label: 'Mark as Read', icon: <Ic name="check" />, run: () => void markRead(c) },
            { id: 'mute', label: isMuted(c) ? 'Show Alerts' : 'Hide Alerts', icon: <Ic name={isMuted(c) ? 'bell' : 'bellOff'} />, run: () => toggleMute(c) },
          ],
          e.currentTarget,
          { place: 'point', at: { x: e.clientX, y: e.clientY } },
        )
      }}
    >
      <span className="unread-dot" />
      <ChatAvatar c={c} size={44} />
      <span className="cr-body">
        <span className="cr-top">
          <span className="cr-name">{title}</span>
          {pinned && (
            <span className="cr-pin" title="Pinned">
              <Ic name="pin" />
            </span>
          )}
          {muted && (
            <span className="cr-muted" title="Alerts hidden">
              <Ic name="bellOff" />
            </span>
          )}
          <span className="cr-time">{lm ? fmtListTime(ms(lm.createdAt)) : ''}</span>
        </span>
        <span className="cr-preview">
          {typing ? (
            <>
              <i className="typing-mini">
                <b />
                <b />
                <b />
              </i>{' '}
              typing…
            </>
          ) : draft && !active ? (
            <>
              <b className="cr-draft">Draft:</b> {draft}
            </>
          ) : (
            preview
          )}
        </span>
      </span>
    </a>
    {peek.card}
    </>
  )
})

function ChatList() {
  // Refresh Yesterday/weekday labels at local midnight.
  const day = useStore(() => new Date().toDateString())
  const route = useNav()
  const search = useStore((s) => s.search)
  const q = search.trim().toLowerCase()
  const pending = incoming().length
  const activeId = route.view === 'chat' ? route.id : null
  const pins = useLocal((s) => s.pins)
  let chats = sortedChats().filter((c) => c.lastMessage || c.type === 'group' || c.id === activeId)
  if (pins.length) {
    const rank = (id: string) => {
      const i = pins.indexOf(id)
      return i === -1 ? Infinity : i
    }
    chats = [...chats].sort((a, b) => rank(a.id) - rank(b.id))
  }
  if (q) chats = chats.filter((c) => chatTitle(c).toLowerCase().includes(q) || (c.lastMessage?.text ?? '').toLowerCase().includes(q))
  const friendsActive = route.view === 'friends' || route.view === 'home'
  return (
    <div id="chatList" className="chat-list" data-agent="chat-list">
      <a className={`nav-row ${friendsActive ? 'active' : ''}`} href="#/friends" data-agent="nav-friends" aria-label="Friends">
        <ActionIcon name="users" />
        <span>Friends</span>
        {pending > 0 && <span className="pill-badge">{pending}</span>}
      </a>
      {chats.length ? (
        chats.map((c) => (
          <ChatRow key={c.id} c={c} active={activeId === c.id} title={chatTitle(c)}
            preview={previewText(c)} muted={isMuted(c)} day={day} />
        ))
      ) : (
        <div className="list-empty">
          {q ? (
            'No matches.'
          ) : (
            <>
              No conversations yet.
              <br />
              Add a friend, then say hi!
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function openStatusMenu(anchor: Element) {
  const dot = (p: string) => <i className={`pres pres-${p} inline`} />
  openMenu(
    [
      { id: 'online', label: 'Online', icon: dot('online'), run: () => setStatus('online') },
      { id: 'idle', label: 'Idle', icon: dot('idle'), run: () => setStatus('idle') },
      {
        id: 'dnd',
        label: (
          <>
            Do Not Disturb<small>Silences notifications. Friends see it.</small>
          </>
        ),
        icon: dot('dnd'),
        run: () => setTimeout(() => openDndMenu(anchor), 0),
      },
      {
        id: 'invisible',
        label: (
          <>
            Invisible<small>Appear offline</small>
          </>
        ),
        icon: dot('offline'),
        run: () => setStatus('invisible'),
      },
      '-',
      { id: 'avatar', label: 'Change Profile Picture', icon: <Ic name="image" />, run: () => pickAvatar() },
      { id: 'profile', label: 'Edit Profile', icon: <Ic name="pencil" />, run: openSettings },
    ],
    anchor,
    { place: 'top', cls: 'status-menu' },
  )
}

export function openDndMenu(anchor: Element) {
  if (myDnd()) return setStatus('online')
  setTimeout(
    () =>
      openMenu(
        [
          { id: 'h1', label: 'For 1 hour', icon: <Moon />, run: () => setStatus('dnd', 60) },
          { id: 'h8', label: 'For 8 hours', icon: <Moon />, run: () => setStatus('dnd', 480) },
          { id: 'h24', label: 'For 24 hours', icon: <Moon />, run: () => setStatus('dnd', 1440) },
          { id: 'forever', label: 'Until I turn it off', icon: <Moon />, run: () => setStatus('dnd') },
        ],
        anchor,
        { place: 'top', cls: 'dnd-menu' },
      ),
    0,
  )
}

function UserPanel() {
  const me = useStore((s) => s.me)
  const uid = useStore((s) => s.uid)
  const dnd = useStore(myDnd)
  if (!me || !uid) return null
  return (
    <div id="userPanel" className="user-panel">
      <button className="up-me" title="Set status" data-agent="status" onClick={(e) => openStatusMenu(e.currentTarget)}>
        <Avatar u={me} size={34} presence={presenceOf(uid)} />
        <span className="up-text">
          <b>{me.displayName}</b>
          <small>{dnd ? presenceText(uid) : `@${me.username}`}</small>
        </span>
      </button>
      <button className={`icon-btn ${dnd ? 'dnd-on' : ''}`} data-agent="dnd" title={dnd ? 'Turn off Do Not Disturb' : 'Do Not Disturb'} onClick={(e) => openDndMenu(e.currentTarget)}>
        <ActionIcon name="moon"><Moon /></ActionIcon>
      </button>
      <button className="icon-btn" title="Settings" data-agent="settings" onClick={openSettings}>
        <ActionIcon name="settings" />
      </button>
    </div>
  )
}

function NotifBanner() {
  useStore((s) => s.tick)
  const p = N.permission()
  const dismissed = pref('notifBannerDismissed', '') === '1'
  const dismiss = () => {
    try {
      localStorage.setItem('bubbles.notifBannerDismissed', '1')
    } catch {
      /* private mode */
    }
    set((s) => ({ tick: s.tick + 1 }))
  }
  if (dismissed) return <div id="notifBanner" />
  if (N.needsInstall())
    return (
      <div id="notifBanner">
        <div className="banner">
          <Ic name="bell" />
          <span>To get notifications on your iPhone, add Bubbles to your Home Screen.</span>
          <button className="btn btn-sm btn-primary" data-agent="ios-install-help" onClick={openInstallHelp}>
            Show me how
          </button>
          <button className="icon-btn sm" title="Dismiss" onClick={dismiss}>
            <Ic name="x" />
          </button>
        </div>
      </div>
    )
  if (p === 'default')
    return (
      <div id="notifBanner">
        <div className="banner">
          <Ic name="bell" />
          <span>Get notified about new messages</span>
          <button className="btn btn-sm btn-primary" onClick={() => void enableNotifications()}>
            Turn on
          </button>
          <button className="icon-btn sm" title="Dismiss" onClick={dismiss}>
            <Ic name="x" />
          </button>
        </div>
      </div>
    )
  if (p === 'denied')
    return (
      <div id="notifBanner">
        <div className="banner warn">
          <Ic name="bellOff" />
          <span>
            {N.isIOS()
              ? 'Notifications are off. Turn them on in Settings → Notifications → Bubbles.'
              : 'Notifications are blocked. Click the lock icon in the address bar to allow them.'}
          </span>
          <button className="icon-btn sm" title="Dismiss" onClick={dismiss}>
            <Ic name="x" />
          </button>
        </div>
      </div>
    )
  return <div id="notifBanner" />
}

export function Sidebar() {
  const search = useStore((s) => s.search)
  return (
    <aside id="sidebar" className="sidebar" aria-label="Conversations" data-agent="sidebar">
      <header className="sb-head">
        <h1>Messages</h1>
        <button className="icon-btn" title="New message" data-agent="new-message" onClick={() => openCompose(false)}>
          <ActionIcon name="compose" />
        </button>
      </header>
      <div className="sb-search">
        <span className="sb-search-ic">
          <Ic name="search" />
        </span>
        <input id="search" type="search" placeholder="Search" aria-label="Search conversations" data-agent="chat-search" autoComplete="off" value={search} onChange={(e) => set({ search: e.target.value })} />
      </div>
      <NotifBanner />
      <ChatList />
      <UserPanel />
    </aside>
  )
}
