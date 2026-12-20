// Location messages: a small map in the chat, a big map when tapped, the share menu,
// and the "You're sharing your live location" bar above the composer.
import { useEffect, useRef } from 'react'
import type * as Leaflet from 'leaflet'
import { user } from '@/lib/select'
import type { Chat, LocationShare, Message } from '@/lib/types'
import { shareLocation, stopSharing, useSharing } from '@/services/location'
import { closeModal, openModal, useStore } from '@/store'
import { Ic, openMenu } from './ui'

// Leaflet (and its CSS) only load once someone actually sees a map.
let leaflet: Promise<typeof Leaflet> | null = null
const loadLeaflet = () =>
  (leaflet ??= Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([m]) => (m.default ?? m) as typeof Leaflet))

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'

/** Still updating: marked live, not stopped, and the time hasn't run out. */
export const isLive = (l: LocationShare, now = Date.now()) => l.live && !l.ended && (!l.until || l.until > now)

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
function ago(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hr ago`
  return new Date(t).toLocaleDateString()
}

function LocMap({ loc, uid, interactive }: { loc: LocationShare; uid: string; interactive: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<{ map: Leaflet.Map; marker: Leaflet.Marker; ring: Leaflet.Circle } | null>(null)
  const live = isLive(loc)

  useEffect(() => {
    let gone = false
    let stopObserving = () => {}
    void loadLeaflet().then((L) => {
      if (gone || !el.current) return
      const m = L.map(el.current, {
        zoomControl: interactive,
        dragging: interactive,
        touchZoom: interactive,
        scrollWheelZoom: interactive,
        doubleClickZoom: interactive,
        boxZoom: false,
        keyboard: interactive,
        attributionControl: true,
      }).setView([loc.lat, loc.lng], 15)
      m.attributionControl.setPrefix(false)
      L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m)
      const photo = user(uid).photoURL
      const icon = L.divIcon({
        className: 'loc-marker',
        html: `<span class="loc-pin ${live ? 'live' : ''}">${photo ? `<img src="${photo.replace(/"/g, '')}" alt="">` : ''}</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      })
      const ring = L.circle([loc.lat, loc.lng], { radius: loc.acc || 0, className: 'loc-ring', weight: 1 }).addTo(m)
      const marker = L.marker([loc.lat, loc.lng], { icon, keyboard: false }).addTo(m)
      map.current = { map: m, marker, ring }
      // Dialogs open with a zoom animation, so measure again once the box settles.
      const ro = new ResizeObserver(() => {
        m.invalidateSize()
        const at = marker.getLatLng()
        if (!m.getBounds().pad(-0.2).contains(at)) m.setView(at, m.getZoom(), { animate: false })
      })
      ro.observe(el.current)
      stopObserving = () => ro.disconnect()
    })
    return () => {
      gone = true
      stopObserving()
      map.current?.map.remove()
      map.current = null
    }
    // The map is made once; the effect below moves the marker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive])

  useEffect(() => {
    const m = map.current
    if (!m) return
    m.marker.setLatLng([loc.lat, loc.lng])
    m.ring.setLatLng([loc.lat, loc.lng]).setRadius(loc.acc || 0)
    m.marker.getElement()?.querySelector('.loc-pin')?.classList.toggle('live', live)
    if (!m.map.getBounds().pad(-0.2).contains([loc.lat, loc.lng])) m.map.panTo([loc.lat, loc.lng])
  }, [loc.lat, loc.lng, loc.acc, live])

  return <div ref={el} className="loc-map" />
}

function Status({ loc, now }: { loc: LocationShare; now: number }) {
  if (isLive(loc, now))
    return (
      <>
        <span className="loc-live-dot" /> Live · updated {ago(loc.at, now)}
        {loc.until ? ` · until ${clock(loc.until)}` : ''}
      </>
    )
  if (loc.live || loc.ended) return <>Live location ended · last seen {ago(loc.at, now)}</>
  return <>Shared {ago(loc.at, now)}</>
}

const mapsLink = (loc: LocationShare, name: string) =>
  `https://maps.apple.com/?ll=${loc.lat},${loc.lng}&q=${encodeURIComponent(name)}`

/** The bubble for a location message. */
export function LocationCard({ m, chatId, mine }: { m: Message; chatId: string; mine: boolean }) {
  useStore((s) => s.tick) // re-render each second so "updated 2 min ago" stays true
  const loc = m.location!
  const now = Date.now()
  const live = isLive(loc, now)
  const name = mine ? 'You' : user(m.senderId).displayName
  // The sender's own device may still think it's sharing after another device ended it.
  const sharingHere = useSharing((s) => !!s[m.id])
  return (
    <div className={`loc-card ${live ? 'is-live' : ''}`} data-agent="location-card">
      <button className="loc-map-btn" aria-label={`Open ${name === 'You' ? 'your' : `${name}'s`} location on a map`} onClick={() => openLocationModal(m, chatId, mine)}>
        <LocMap loc={loc} uid={m.senderId} interactive={false} />
      </button>
      <div className="loc-info">
        <b>{live ? `${name === 'You' ? 'Your' : `${name}'s`} live location` : loc.live ? 'Live location' : 'Location'}</b>
        <small>
          <Status loc={loc} now={now} />
        </small>
      </div>
      <div className="loc-actions">
        <a className="btn btn-sm" href={mapsLink(loc, name === 'You' ? 'My location' : name)} target="_blank" rel="noreferrer">
          Open in Maps
        </a>
        {mine && (live || sharingHere) && (
          <button className="btn btn-sm danger" data-agent="stop-location" onClick={() => void stopSharing(m.id, chatId)}>
            Stop sharing
          </button>
        )}
      </div>
    </div>
  )
}

function LocationModal({ id, chatId, mine }: { id: string; chatId: string; mine: boolean }) {
  // Follow the live message as it changes.
  const m = useStore((s) => (s.msgChatId === chatId ? s.msgs.find((x) => x.id === id) : undefined))
  useStore((s) => s.tick)
  if (!m?.location) return null
  const loc = m.location
  const now = Date.now()
  const name = mine ? 'You' : user(m.senderId).displayName
  return (
    <div className="modal loc-modal" role="dialog" aria-modal="true" aria-label="Location">
      <div className="loc-modal-head">
        <div>
          <b>{name === 'You' ? 'Your location' : name}</b>
          <small>
            <Status loc={loc} now={now} />
          </small>
        </div>
        <button className="icon-btn" aria-label="Close" data-agent="modal-close" onClick={closeModal}>
          <Ic name="x" />
        </button>
      </div>
      <LocMap loc={loc} uid={m.senderId} interactive />
      <div className="loc-modal-foot">
        <a className="btn btn-primary" href={mapsLink(loc, name === 'You' ? 'My location' : name)} target="_blank" rel="noreferrer">
          Directions in Maps
        </a>
        {mine && isLive(loc, now) && (
          <button className="btn danger" onClick={() => void stopSharing(m.id, chatId)}>
            Stop sharing
          </button>
        )}
      </div>
    </div>
  )
}

export function openLocationModal(m: Message, chatId: string, mine: boolean) {
  openModal(<LocationModal id={m.id} chatId={chatId} mine={mine} />)
}

/** The composer's location button opens this. */
export function openLocationMenu(c: Chat, anchor: Element | null) {
  openMenu(
    [
      { id: 'loc-15', label: 'Share live location for 15 minutes', icon: <Ic name="mapPin" />, run: () => void shareLocation(c, 15) },
      { id: 'loc-60', label: 'Share live location for 1 hour', icon: <Ic name="mapPin" />, run: () => void shareLocation(c, 60) },
      { id: 'loc-480', label: 'Share live location for 8 hours', icon: <Ic name="mapPin" />, run: () => void shareLocation(c, 480) },
      '-',
      { id: 'loc-once', label: 'Send my current location', icon: <Ic name="mapPin" />, run: () => void shareLocation(c, 0) },
    ],
    anchor,
    { cls: 'loc-menu' },
  )
}

/** "Sharing your live location" bar above the composer, with Stop. */
export function SharingBar({ c }: { c: Chat }) {
  const all = useSharing()
  const mine = Object.entries(all).filter(([, v]) => v.chatId === c.id)
  if (!mine.length) return null
  const [msgId, { until }] = mine[0]
  return (
    <div className="comp-bar loc-bar" data-agent="sharing-bar">
      <span className="loc-live-dot" />
      <span>
        Sharing your live location <small>until {clock(until)} · updates while Bubbles is open</small>
      </span>
      <button className="btn btn-sm danger" onClick={() => void stopSharing(msgId, c.id)}>
        Stop
      </button>
    </div>
  )
}
