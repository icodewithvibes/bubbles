// This handshake is only an invitation to Google's support page. Neither
// person can open a tab on the other device or grant access over the call.
const token = (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)

export function supportSession(send, changed, timeout = 60000) {
  let current = null
  let timer
  let local = ''
  let remote = ''
  let quietUntil = 0

  function set(next, notice) {
    clearTimeout(timer)
    current = next
    if (next && next.step !== 'opened') {
      timer = setTimeout(() => {
        if (current === next) close('Remote control invitation expired')
      }, next.step === 'ready' ? 5 * timeout : timeout)
    }
    changed(notice)
  }

  function close(notice) {
    if (!current) return
    if (current.step === 'incoming') quietUntil = Date.now() + 30000
    if (current.step !== 'opened') send({ k: 'support', action: 'cancel', id: current.id })
    set(null, notice)
  }

  return {
    get current() { return current },
    get local() { return local },
    get remote() { return remote },
    sync(ownShare, theirShare) {
      local = token(ownShare) ? ownShare : ''
      remote = token(theirShare) ? theirShare : ''
      if (!current || current.step === 'opened') return
      // Opening Google stops the corresponding Bubbles video intentionally.
      if (current.step === 'ready' && !current.host) return
      if (current.share !== (current.host ? local : remote)) close()
    },
    invite(host) {
      const share = host ? local : remote
      if (current || !share) return
      const id = crypto.randomUUID()
      send({ k: 'support', action: host ? 'offer' : 'request', id, share })
      set({ id, share, host, step: 'waiting' })
    },
    receive({ id, share, action }) {
      if (!token(id)) return
      if (action === 'offer' || action === 'request') {
        const host = action === 'request'
        if (!token(share) || share !== (host ? local : remote)) return
        if (current || Date.now() < quietUntil) {
          if (current?.id !== id) send({ k: 'support', action: 'cancel', id })
          return
        }
        set({ id, share, host, step: 'incoming' })
      } else if (current?.id === id) {
        if (action === 'cancel' && current.step !== 'opened') set(null, 'Remote control invitation closed')
        else if (action === 'ready' && current.step === 'waiting') set({ ...current, step: 'ready' })
      }
    },
    launch() {
      if (!current || !['incoming', 'ready'].includes(current.step)) return false
      if (current.step === 'incoming') send({ k: 'support', action: 'ready', id: current.id })
      set({ ...current, step: 'opened' })
      return true
    },
    close,
    disconnect() {
      local = remote = ''
      if (current && current.step !== 'opened') set(null)
    },
    dispose() {
      clearTimeout(timer)
      current = null
    },
  }
}
