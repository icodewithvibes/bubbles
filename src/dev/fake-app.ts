// Dev only: fills the app with made-up people and chats, no sign-in or network, so
// themes can be looked at. `await (await import('/bubbles/src/dev/fake-app.ts')).fake()`
// after opening ?agent. `clock('2026-12-25T09:00')` pretends it's another time.
import { set } from '@/store'

export function clock(at: string) {
  const Real = Object.getPrototypeOf(Date) === Function.prototype ? Date : (Object.getPrototypeOf(Date) as DateConstructor)
  const shift = +new Real(at) - Real.now()
  class Fake extends Real {
    constructor(...a: unknown[]) {
      super(...((a.length ? a : [Real.now() + shift]) as [number]))
    }
    static now() {
      return Real.now() + shift
    }
  }
  globalThis.Date = Fake as DateConstructor
}

export function fake(chat = false) {
  if (!(globalThis as { __agentSafe?: boolean }).__agentSafe) throw new Error('open with ?agent first')
  const names = ['Robin', 'Sky', 'Jules', 'Max', 'Noor', 'Ash']
  const person = (uid: string, displayName: string) => ({ uid, username: displayName.toLowerCase(), displayName, photoURL: '', status: 'online' })
  const at = (min: number) => new Date(Date.now() - min * 6e4)
  const say = ['ok that was amazing', 'see you tonight!', 'haha no way', 'bring snacks', 'on my way', 'good night']
  const chats = Object.fromEntries(names.map((_, i) => [`c${i}`, { id: `c${i}`, type: 'dm', members: ['me', `u${i}`], updatedAt: at(i * 50), lastMessage: { text: say[i], senderId: `u${i}`, at: at(i * 50), createdAt: at(i * 50) }, lastRead: { me: at(-1) } }]))
  const users = Object.fromEntries([['me', person('me', 'You')], ...names.map((n, i) => [`u${i}`, person(`u${i}`, n)])])
  const talk: [string, string][] = [['u0', 'did you open Bubbles yet??'], ['me', 'no why'], ['u0', 'just open it lol'], ['me', 'ok ok opening it now'], ['me', 'wait what did you do'], ['u0', 'ok that was amazing'], ['me', 'see you at midnight 🎆']]
  set({
    screen: 'app', uid: 'me', me: users.me, users, chats, chatsLoaded: true,
    rels: Object.fromEntries(names.map((_, i) => [`u${i}`, { id: `r${i}`, participants: ['me', `u${i}`], status: 'accepted' }])),
    ...(chat ? { route: { view: 'chat', id: 'c0' }, msgChatId: 'c0', msgs: talk.map(([senderId, text], i) => ({ id: `m${i}`, senderId, text, createdAt: at(12 - i) })) } : {}),
  } as never)
}

/** Take over the animation clock, so a show can be looked at one moment at a time. */
export function stepper() {
  let q: FrameRequestCallback[] = []
  let now = performance.now()
  window.requestAnimationFrame = (f) => q.push(f)
  return (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      now += 1000 / 60
      const run = q
      q = []
      for (const f of run) f(now)
    }
    for (const a of document.getAnimations()) if (a instanceof Animation && !(a instanceof CSSAnimation) && !(a instanceof CSSTransition)) {
      a.pause()
      a.currentTime = Number(a.currentTime ?? 0) + seconds * 1000
    }
  }
}
