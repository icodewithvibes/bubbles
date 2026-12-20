// DEV ONLY: a helper for AI browser agents (and test scripts), like self.__callTest in call.js.
// main.tsx loads it only when import.meta.env.DEV, so production builds never include it.
//
//   __agent.help()             what everything does
//   __agent.safe()             turn on safe mode: no write reaches Firestore/Storage, no sound
//   __agent.screen()           where am I, what's open
//   __agent.actions()          every visible control: name, role, selector, 0–1000 box
//   __agent.open('Gabby')      open a chat by name (or 'friends', 'settings', 'whats-new')
//   __agent.click('emoji')     click a [data-agent] hook by name
//   __agent.type('hi there ')  type into the message box key by key (autocorrect runs)
//   __agent.messageMenu(-1)    open the menu for a message (index, -1 = newest)
//   __agent.closePopups()      close every popover, dialog, drawer and search panel
//   __agent.map()              coordinate map of the screen (0–1000, viewport-relative)
import { chatTitle } from '@/lib/select'
import type { Chat } from '@/lib/types'
import { closeModal, get, set } from '@/store'
import { closePopover, usePop } from '@/components/ui'
import { openSettings } from '@/components/Dialogs'
import { openPatchNotes } from '@/components/WhatsNew'

type G = typeof globalThis & { __agentSafe?: boolean; __agentBlocked?: string[]; __agent?: unknown }
const g = globalThis as G
const KEY = 'bubbles.agentSafe'

// ---------- safe mode ----------
const origPlay = HTMLMediaElement.prototype.play
const origConnect = AudioNode.prototype.connect as (...a: unknown[]) => unknown
function silence(on: boolean) {
  HTMLMediaElement.prototype.play = on
    ? function (this: HTMLMediaElement) {
        this.muted = true
        return origPlay.call(this)
      }
    : origPlay
  AudioNode.prototype.connect = (
    on
      ? function (this: AudioNode, dest: unknown, ...rest: unknown[]) {
          if (dest instanceof AudioDestinationNode) return dest // never to the speakers
          return origConnect.call(this, dest, ...rest)
        }
      : origConnect
  ) as typeof AudioNode.prototype.connect
}

function badge(on: boolean) {
  let el = document.getElementById('agent-safe-badge')
  if (!on) return el?.remove()
  if (el) return
  el = document.createElement('div')
  el.id = 'agent-safe-badge'
  el.setAttribute('role', 'status')
  el.textContent = 'Agent safe mode · nothing is sent'
  el.style.cssText =
    'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:99999;pointer-events:none;font:600 11px/1 system-ui;padding:5px 10px;border-radius:999px;color:#fff;background:rgba(20,20,24,.72);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.18)'
  document.body.append(el)
}

function safe(on = true) {
  g.__agentSafe = on
  g.__agentBlocked = on ? (g.__agentBlocked ?? []) : []
  try {
    if (on) sessionStorage.setItem(KEY, '1')
    else sessionStorage.removeItem(KEY)
  } catch {
    /* private mode */
  }
  silence(on)
  badge(on)
  return on
}

// On by default for automated browsers, ?agent in the URL, or once turned on in this tab.
const autoSafe = (() => {
  try {
    return navigator.webdriver || new URLSearchParams(location.search).has('agent') || sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
})()
if (autoSafe) {
  safe(true)
  // The badge needs <body>; it's there by now, but be safe if this ran early.
  if (!document.body) addEventListener('DOMContentLoaded', () => badge(true), { once: true })
}

// ---------- reading the screen ----------
const visible = (el: Element) => {
  const r = el.getBoundingClientRect()
  if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false
  const s = getComputedStyle(el)
  return s.visibility !== 'hidden' && s.display !== 'none'
}
/** Shown only on hover: some ancestor (or itself) is fully transparent right now. */
const hoverOnly = (el: Element) => {
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).opacity === '0') return true
  return false
}

export function accName(el: Element): string {
  const a = el.getAttribute('aria-label')
  if (a) return a.trim()
  const by = el.getAttribute('aria-labelledby')
  if (by) return by.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? '').join(' ').trim()
  const labels = (el as HTMLInputElement).labels
  if (labels?.[0]) return labels[0].textContent!.trim().replace(/\s+/g, ' ')
  const text = ((el as HTMLElement).innerText ?? el.textContent ?? '').trim().replace(/\s+/g, ' ')
  if (text) return text.slice(0, 60)
  const alt = el.querySelector('img[alt]')?.getAttribute('alt')
  if (alt) return alt
  return (el.getAttribute('title') ?? el.getAttribute('placeholder') ?? '').trim()
}

const roleOf = (el: Element) => {
  const r = el.getAttribute('role')
  if (r) return r
  const t = el.tagName.toLowerCase()
  if (t === 'a') return 'link'
  if (t === 'textarea') return 'textbox'
  if (t === 'select') return 'combobox'
  if (t === 'input') {
    const type = (el as HTMLInputElement).type
    return type === 'checkbox' ? 'switch' : type === 'range' ? 'slider' : type === 'search' ? 'searchbox' : 'textbox'
  }
  if (t === 'button') return 'button'
  return 'region'
}

const css = (v: string) => v.replace(/["\\]/g, '\\$&')
/** The steadiest selector we can give: data-agent, then aria-label, title, id, then classes. */
export function selectorOf(el: Element): string {
  const da = el.getAttribute('data-agent')
  if (da) {
    const name = el.getAttribute('data-chat-name')
    return name ? `[data-agent="${da}"][data-chat-name="${css(name)}"]` : `[data-agent="${css(da)}"]`
  }
  const t = el.tagName.toLowerCase()
  for (const attr of ['aria-label', 'title', 'placeholder'] as const) {
    const v = el.getAttribute(attr)
    if (v) return `${t}[${attr}="${css(v)}"]`
  }
  if (el.id) return `#${css(el.id)}`
  const cls = [...el.classList].filter((c) => !/^(on|active|open|has|faded|unread|start|end)$/.test(c)).slice(0, 2)
  return cls.length ? `${t}.${cls.join('.')}` : t
}

const n = (v: number, of: number) => Math.round(Math.min(1000, Math.max(0, (v / of) * 1000)))
export function boxOf(el: Element) {
  const r = el.getBoundingClientRect()
  const box = [n(r.left, innerWidth), n(r.top, innerHeight), n(r.right, innerWidth), n(r.bottom, innerHeight)] as [number, number, number, number]
  return { box, center: [Math.round((box[0] + box[2]) / 2), Math.round((box[1] + box[3]) / 2)] as [number, number] }
}

const INTERACTIVE = 'button, a[href], input:not([type=hidden]), textarea, select, [role=button], [role=menuitem], [role=switch], [role=tab], [contenteditable=true]'
const REPEATED = new Set(['chat-row', 'rail-chat', 'message', 'menu-item'])

export interface Item {
  name: string
  role: string
  selector: string
  agent?: string
  box: [number, number, number, number]
  center: [number, number]
  hover?: boolean
  count?: number
  step?: number
}

/** Every visible control plus the main regions, with 0–1000 viewport coordinates. */
function actions(root: ParentNode = document): Item[] {
  const seen = new Set<Element>()
  const out: Item[] = []
  const groups = new Map<string, Element[]>()
  const els = [...root.querySelectorAll(`[data-agent], ${INTERACTIVE}`)].filter(visible)
  for (const el of els) {
    const agent = el.getAttribute('data-agent') ?? undefined
    if (agent && REPEATED.has(agent)) {
      const list = groups.get(agent) ?? []
      if (!list.length) groups.set(agent, list)
      list.push(el)
      continue
    }
    if (seen.has(el)) continue
    seen.add(el)
    // Skip controls inside a repeated row: they are covered by the row pattern.
    if (!agent && el.closest('[data-agent="message"], [data-agent="chat-row"], [data-agent="rail-chat"]')) continue
    const role = agent && !el.matches(INTERACTIVE) ? (el.getAttribute('role') ?? 'region') : roleOf(el)
    out.push({ name: accName(el) || agent || '', role, selector: selectorOf(el), agent, ...boxOf(el), ...(hoverOnly(el) ? { hover: true } : {}) })
  }
  for (const [agent, list] of groups) {
    const first = list[0]
    const second = list[1]
    const step = second ? Math.round(((second.getBoundingClientRect().top - first.getBoundingClientRect().top) / innerHeight) * 1000) : 0
    out.push({
      name: `${agent} (first of ${list.length}): ${accName(first).slice(0, 40)}`,
      role: roleOf(first),
      selector: `[data-agent="${agent}"]`,
      agent,
      ...boxOf(first),
      count: list.length,
      ...(step ? { step } : {}),
    })
  }
  return out
}

function overlays() {
  const pop = document.querySelector('[data-agent="popover"]')
  const modal = document.querySelector('[data-agent="modal"]')
  return {
    popover: pop ? { kind: pop.getAttribute('data-agent-kind'), name: pop.getAttribute('aria-label') } : null,
    modal: modal ? { kind: modal.getAttribute('data-agent-kind'), name: modal.getAttribute('aria-label') } : null,
    details: !!document.querySelector('[data-agent="details-panel"]'),
    search: !!get().searchOpen,
    call: !!document.querySelector('[data-agent="call"], [data-agent="incoming-call"]'),
  }
}

function screen() {
  const s = get()
  const c = s.route.view === 'chat' ? s.chats[s.route.id] : undefined
  return {
    view: s.route.view,
    chat: c ? { id: c.id, title: chatTitle(c), type: c.type } : null,
    ...overlays(),
    replying: !!s.replyTo,
    editing: !!s.editing,
    safe: !!g.__agentSafe,
    viewport: [innerWidth, innerHeight],
  }
}

const chats = () => Object.values(get().chats).map((c: Chat) => ({ id: c.id, title: chatTitle(c), type: c.type }))

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function open(target: string) {
  const t = target.trim().toLowerCase()
  if (t === 'settings') return (openSettings(), 'settings')
  if (t === 'whats-new' || t === "what's new") return (openPatchNotes(), 'whats-new')
  if (t === 'friends' || t === 'home') {
    location.hash = '#/friends'
    await wait(300)
    return 'friends'
  }
  const c = chats().find((x) => x.id === target) ?? chats().find((x) => x.title.toLowerCase() === t) ?? chats().find((x) => x.title.toLowerCase().includes(t))
  if (!c) throw new Error(`No chat matches "${target}". Try one of: ${chats().map((x) => x.title).join(', ')}`)
  location.hash = `#/chat/${c.id}`
  await wait(500)
  return c.title
}

function el(agent: string, index = 0) {
  const all = [...document.querySelectorAll(`[data-agent="${css(agent)}"]`)]
  const found = index < 0 ? all[all.length + index] : all[index]
  if (!found) throw new Error(`Nothing with data-agent="${agent}" on screen. See __agent.actions().`)
  return found as HTMLElement
}

function click(agent: string, index = 0) {
  const e = el(agent, index)
  e.click()
  return accName(e) || agent
}

/** Types like a keyboard: one input event per character, so autocorrect and typing logic run. */
async function type(text: string, agent = 'composer-input') {
  const box = el(agent) as HTMLTextAreaElement | HTMLInputElement
  box.focus()
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value')!.set!
  for (const ch of text) {
    const at = box.selectionStart ?? box.value.length
    setter.call(box, box.value.slice(0, at) + ch + box.value.slice(box.selectionEnd ?? at))
    box.setSelectionRange(at + 1, at + 1)
    box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ch }))
    await wait(8)
  }
  return box.value
}

function messageMenu(index = -1) {
  const m = el('message', index)
  const r = m.querySelector('.msg-content')?.getBoundingClientRect() ?? m.getBoundingClientRect()
  m.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }))
  return actions(document.querySelector('[data-agent="popover"]') ?? document).map((a) => a.name)
}

/** Make the sign-in database open late on the next loads (0 turns it off), like a slow disk. */
function slowStorage(ms = 3000, loads = 1) {
  if (ms > 0) {
    sessionStorage.setItem('bubbles.agentSlowIdb', String(ms))
    sessionStorage.setItem('bubbles.agentSlowIdbLoads', String(loads))
  } else {
    sessionStorage.removeItem('bubbles.agentSlowIdb')
    sessionStorage.removeItem('bubbles.agentSlowIdbLoads')
  }
  return ms > 0 ? `Sign-in storage will open ${ms} ms late for the next ${loads} load(s).` : 'Sign-in storage back to normal after the next reload.'
}

/** Make your profile lookup at startup fail as if offline, on the next loads (false turns it off). */
function offlineLookup(on = true) {
  if (on) sessionStorage.setItem('bubbles.agentOfflineLookup', '1')
  else sessionStorage.removeItem('bubbles.agentOfflineLookup')
  return on ? 'Profile lookups will fail as if offline after the next reload.' : 'Profile lookups back to normal after the next reload.'
}

function closePopups() {
  const before = overlays()
  if (usePop.getState().node) closePopover()
  if (get().modal) closeModal()
  set({ detailsOpen: false, searchOpen: false, replyTo: null })
  if (get().editing) set({ editing: null })
  return before
}

/** One snapshot: the screen and every control on it, 0–1000 coordinates. */
const map = () => ({ ...screen(), items: actions() })

/** Save JSON (default: map()) to <temp>/bubbles-agent/<name>.json through the dev server. */
async function save(name = 'map', data: unknown = map()) {
  const r = await fetch(`${import.meta.env.BASE_URL}__agent/save?name=${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify(data, null, 1) })
  return ((await r.json()) as { file: string }).file
}

const HELP = `__agent (dev only)
  safe(on = true)       Safe mode: Firestore/Storage writes are blocked and no sound plays. On by default for ?agent, webdriver, or once set in this tab.
  screen()              Current view, chat, open popover/modal/drawer/call.
  actions(root?)        Visible controls: { name, role, selector, agent, box[x1,y1,x2,y2], center[cx,cy] } in 0–1000 viewport units.
  chats()               Conversations: { id, title, type }.
  open(name|id|'friends'|'settings'|'whats-new')
  click(dataAgent, i=0) Click a [data-agent] hook.
  type(text, dataAgent='composer-input')  Type key by key (safe mode stops the typing signal).
  messageMenu(i=-1)     Open the menu for message i (negative counts from the newest).
  closePopups()         Close popovers, dialogs, the details drawer, search, reply and edit.
  map()                 screen() + actions() in one object.
  save(name, data?)     Write data (default map()) to <temp>/bubbles-agent/<name>.json via the dev server.
  blocked()             Writes that safe mode stopped.
  slowStorage(ms, n=1)  Open the sign-in database ms late for the next n loads (0 = off), like a slow disk.
  offlineLookup(on)     Make the startup profile lookup fail as if offline on the next loads.
  screens(clear?)       Screens the last loads showed, one list per load, with times. screens(true) clears.`

g.__agent = { help: () => HELP, safe, screen, actions, chats, open, click, type, messageMenu, closePopups, slowStorage, offlineLookup, screens: (clear = false) => (clear ? (sessionStorage.removeItem('bubbles.agentScreens'), []) : (JSON.parse(sessionStorage.getItem('bubbles.agentScreens') || '[]') as string[][])), map, save, blocked: () => g.__agentBlocked ?? [] }
console.info('[bubbles] __agent ready (dev only). __agent.help() for the list.' + (g.__agentSafe ? ' Safe mode is ON.' : ''))
