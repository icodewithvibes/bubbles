import { supportSession } from '../lib/remoteSupport.js'
import { esc } from './util.js'
import '../styles/support.css'

const cursor = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m4 3 16 8-7 2-2 7Z"/><path d="m14 14 6 6"/></svg>'
const google = 'https://remotedesktop.google.com/support'

export function attachSupport(root, { send, stopShare, peer, notify, refreshPopOut }) {
  const strip = document.createElement('div')
  strip.className = 'support-strip'
  strip.setAttribute('aria-live', 'polite')
  const dialog = document.createElement('dialog')
  dialog.className = 'support-sheet'
  dialog.setAttribute('aria-labelledby', 'support-title')
  root.append(strip, dialog)

  const session = supportSession(send, (notice) => {
    dialog.close()
    render()
    refreshPopOut()
    if (notice) notify(notice)
  })

  let lastContent = ''
  const button = (action, label, primary = false) =>
    `<button type="button" data-support="${action}" class="${primary ? 'primary' : ''}">${label}</button>`

  function render() {
    const s = session.current
    const name = esc(peer())
    let content = ''
    if (!s) {
      if (session.local) content += button('offer', cursor + 'Offer control')
      if (session.remote) content += button('request', cursor + 'Request control')
    } else if (s.step === 'waiting') {
      content = '<span>Waiting for ' + name + '</span>' + button('cancel', 'Cancel')
    } else if (s.step === 'incoming') {
      content = '<span>' + name + (s.host ? ' requested control' : ' offered control') + '</span>' +
        button('cancel', 'Decline') + button('review', 'Review', true)
    } else if (s.step === 'ready') {
      content = '<span>' + name + ' is ready</span>' + button('cancel', 'Cancel') + button('review', 'Set up control', true)
    } else {
      content = button('review', cursor + 'Remote Desktop help')
    }
    if (lastContent !== content) {
      strip.innerHTML = content
      lastContent = content
    }
    strip.hidden = !content
    strip.classList.toggle('quiet', !s)
  }

  function review() {
    const s = session.current
    if (!s || s.step === 'waiting') return
    const name = esc(peer())
    const opened = s.step === 'opened'
    const title = s.host ? 'Give control to ' + name + '?' : 'Control ' + name + '’s computer'
    const steps = s.host
      ? `<li>Under <b>Get support</b>, install the host if prompted, then select <b>Generate Code</b>.</li>
         <li>Give the one-time code privately to ${name}.</li>
         <li>Verify their Google email before selecting <b>Share</b>. Only allow someone you trust.</li>`
      : `<li>Ask ${name} for their one-time code.</li>
         <li>Enter it under <b>Give support</b> and click <b>Connect</b>.</li>
         <li>Wait for their approval, then use your mouse and keyboard in Google’s tab.</li>`
    dialog.innerHTML = `
      <div class="support-brand">${cursor} Chrome Remote Desktop</div>
      <h2 id="support-title">${opened ? 'Remote Desktop help' : title}</h2>
      <p>${s.host ? 'This grants full mouse and keyboard access to your computer, including apps and files.' : 'The computer owner must approve full mouse and keyboard access in Google.'}</p>
      <ol>${steps}</ol>
      <div class="support-warning"><b>${s.host ? 'Stop Sharing' : 'Disconnect'}</b> in Chrome Remote Desktop to end access. Hanging up in Bubbles won’t end it.</div>
      ${!opened ? '<p class="support-note">Opens a new tab. ' + (session.local ? 'Your Bubbles screen share will stop. ' : '') + 'The call stays connected.</p>' : ''}
      <footer>${button('cancel', opened ? 'Dismiss help' : s.step === 'incoming' ? 'Decline' : 'Cancel')}
      ${opened ? button('hide', 'Back to call', true) : `<a href="${google}" target="_blank" rel="noopener noreferrer" class="primary">Open Chrome Remote Desktop ↗</a>`}</footer>`
    dialog.showModal()
  }

  const handle = (event) => {
    const action = event.target.closest('[data-support]')?.dataset.support
    if (action === 'offer' || action === 'request') session.invite(action === 'offer')
    if (action === 'review') review()
    if (action === 'cancel') session.close()
    if (action === 'hide') dialog.close()
  }
  strip.addEventListener('click', handle)
  dialog.addEventListener('click', (event) => {
    if (!event.target.closest('a')) return handle(event)
    // The only outbound link is a fixed, code-free Google URL. Never open
    // anything from a peer message or capture codes, keys or mouse events.
    if (!event.isTrusted || !session.launch()) return event.preventDefault()
    launched = true
    if (session.local) void stopShare()
  })
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  let launched = false
  return {
    session,
    get launched() { return launched },
    sync(c) {
      if (c.status !== 'active' || c.dc?.readyState !== 'open') session.disconnect()
      else session.sync(c.peerSupport && c.screen ? c.shareId : '', c.peerScreen && c.peerSupport ? c.peerShareId : '')
      render()
    },
    dispose() {
      dialog.close()
      session.dispose()
    },
  }
}
