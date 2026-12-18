import assert from 'node:assert/strict'
import test from 'node:test'
import { supportSession } from '../src/lib/remoteSupport.js'
import { fastStart, profiles, shareVideo } from '../src/lib/shareQuality.js'

function pair(timeout = 60000) {
  const id = crypto.randomUUID()
  const signals = []
  const host = supportSession(m => signals.push(m), () => {}, timeout)
  const viewer = supportSession(m => signals.push(m), () => {}, timeout)
  host.sync(id, '')
  viewer.sync('', id)
  return { host, viewer, signals, id }
}

test('requests must match a live screen and cannot launch support remotely', () => {
  const { host, viewer, signals } = pair()
  viewer.invite(false)
  const request = signals.shift()
  host.receive({ ...request, share: crypto.randomUUID() })
  host.receive({ ...request, action: 'open' })
  assert.equal(host.current, null)
  assert.equal(viewer.launch(), false)
  host.receive(request)
  assert.equal(host.current.step, 'incoming')
  assert.equal(host.current.host, true)
  host.receive({ ...request, action: 'ready' })
  assert.equal(host.current.step, 'incoming')
  host.close()
  viewer.receive(signals.shift())
  assert.equal(viewer.current, null)
  host.receive(request)
  assert.equal(host.current, null)
})

test('one-time handoff is role-specific, does not exchange a URL or code and survives the intended video stop', () => {
  for (const offer of [false, true]) {
    const { host, viewer, signals } = pair()
    const [a,b] = offer ? [host,viewer] : [viewer,host]
    a.invite(offer)
    assert.deepEqual(Object.keys(signals[0]).sort(), ['action','id','k','share'])
    b.receive(signals.shift())
    assert.equal(b.launch(), true)
    assert.equal(b.launch(), false)
    assert.equal(a.current.step, 'waiting')
    assert.deepEqual(Object.keys(signals[0]).sort(), ['action','id','k'])
    a.receive(signals.shift())
    assert.equal(a.current.step, 'ready')
    if (!offer) viewer.sync('', '')
    assert.equal(a.launch(), true)
    assert.equal(host.current.host, true)
    assert.equal(viewer.current.host, false)
    host.dispose()
    viewer.dispose()
  }
})

test('pending requests clear on disconnect, share replacement and expiration', async () => {
  const { host, viewer, signals } = pair(12)
  host.invite(true)
  viewer.receive(signals.shift())
  host.disconnect()
  assert.equal(host.current, null)
  viewer.sync('', crypto.randomUUID())
  assert.equal(viewer.current, null)
  viewer.invite(false)
  await new Promise(resolve => setTimeout(resolve, 40))
  assert.equal(viewer.current, null)
})

test('quality ceilings apply to the screen lane only, even with repeated payload IDs', () => {
  const camera = 'm=video 9 RTP/AVP 96 97\r\na=rtpmap:96 VP8/90000\r\na=rtpmap:97 rtx/90000\r\na=fmtp:97 apt=96\r\n'
  const audio = 'm=audio 9 RTP/AVP 111\r\na=rtpmap:111 opus/48000/2\r\n'
  const screen = camera + 'a=rtpmap:98 H264/90000\r\na=fmtp:98 profile-level-id=42e01f\r\n'
  const result = fastStart(audio + camera + screen + audio)
  assert.ok(result.startsWith(audio + camera) && result.endsWith(audio))
  assert.match(result, /a=fmtp:97 apt=96\r\n/)
  assert.match(result, /profile-level-id=42e01f;x-google-start-bitrate/)
  assert.equal(result.match(/x-google-max-bitrate/g)?.length, 2)
  assert.equal(fastStart(result), result)
  assert.equal(fastStart(audio + camera), audio + camera)
  assert.equal(shareVideo(profiles.sharp).height.max, 1440)
  assert.equal(shareVideo(profiles.text).width.max, 3840)
  assert.equal(shareVideo(profiles.motion).frameRate.max, 60)
  assert.equal(shareVideo(profiles.saver).height.max, 720)
})
