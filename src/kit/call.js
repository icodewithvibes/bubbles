// Video calls between two friends: WebRTC for audio/video, Firestore for the ring and the
// connection handshake (calls/<id>), and live captions. Each person's browser turns their own
// speech into text and sends it straight to the other person over the call, so the captions
// still work with the sound off and are never saved anywhere.
import * as F from './firebase.js';
import { fastStart, profiles, shareVideo } from '../lib/shareQuality.js';
import icons from '../styles/holiday-icons.svg?no-inline';
import { attachSupport } from './support.js';
import * as N from './notify.js';
import { $, esc, avatar, I } from './util.js';

const { db } = F;
const RING_FOR = 45e3;           // give up and mark the call missed after this
const RECONNECT_FOR = 15e3;      // how long a dropped connection may try to come back
const CAPTION_HOLD = 6e3;        // a finished caption stays this long after the last word
const CONNECT_FOR = 25e3;        // after answering, give up if the two devices can't reach each other
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const BLOCKED = "Couldn't connect. This Wi-Fi blocks direct calls between devices, so calls need a relay server.";
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const SR = self.SpeechRecognition || self.webkitSpeechRecognition;

const callRef = (id) => F.doc(db, 'calls', id);
const candRef = (id) => F.collection(db, 'calls', id, 'candidates');
const ts = (t) => t?.toMillis?.() ?? Date.now();

let ctx = null;        // { uid, user(uid), toast(msg, kind), onLog(chatId, text) } from app.js
let call = null;       // the call on screen
let ringing = null;    // an incoming call waiting for an answer
let incomingUnsub = null;

export function initCalls(context) {
  ctx = context;
  incomingUnsub = F.onSnapshot(
    F.query(F.collection(db, 'calls'), F.where('to', '==', ctx.uid), F.where('status', '==', 'ringing')),
    onIncoming,
    (e) => console.warn('call listener', e),
  );
  window.addEventListener('pagehide', onPageHide);
  iceServers(); // fetch relay details ahead of time so calls start faster
}

export function stopCalls() {
  incomingUnsub?.();
  incomingUnsub = null;
  window.removeEventListener('pagehide', onPageHide);
  if (call) hangUp('ended');
  dismissRing();
  ctx = null;
}

export const inCall = () => !!(call || ringing);

function onPageHide() {
  if (call?.created) F.updateDoc(callRef(call.id), { status: 'ended', endedAt: F.serverTimestamp() }).catch(() => {});
}

// ============================================================================
// Placing and answering
// ============================================================================
export async function startCall(chatId, peer) {
  if (call) return ctx.toast("You're already on a call");
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) return ctx.toast("This browser can't make video calls", 'error');
  const ref = F.doc(F.collection(db, 'calls'));
  call = newCall({ id: ref.id, chatId, peer, role: 'caller' });
  renderCall();
  try {
    await getMedia();
    if (call?.id !== ref.id) return;
    await setupPeer();
    if (call?.id !== ref.id) return;
    call.dc = call.pc.createDataChannel('captions');
    wireChannel(call.dc);
    const offer = await call.pc.createOffer();
    await call.pc.setLocalDescription(offer);
    await F.setDoc(ref, {
      chatId, from: ctx.uid, to: peer, members: [ctx.uid, peer], status: 'ringing',
      offer: { type: offer.type, sdp: fastStart(offer.sdp) }, createdAt: F.serverTimestamp(),
    });
    if (call?.id !== ref.id) return;
    call.created = true;
    flushCandidates();
    call.unsubs.push(F.onSnapshot(ref, onCallDoc, () => {}));
    listenCandidates();
    call.timers.push(setTimeout(() => { if (call?.id === ref.id && !call.answered) hangUp('missed'); }, RING_FOR));
  } catch (e) {
    failed(e);
  }
}

function onIncoming(snap) {
  const waiting = snap.docs
    .map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
    // A caller whose app crashed never marks the call missed; ignore anything that old.
    .filter((c) => Date.now() - ts(c.createdAt) < RING_FOR + 2 * 60e3);
  if (ringing && !waiting.some((c) => c.id === ringing.id)) dismissRing(); // cancelled or answered elsewhere
  const next = waiting.find((c) => c.id !== call?.id);
  if (!next || ringing?.id === next.id) return;
  if (call || ringing) {
    // Busy: let the caller know right away instead of ringing out.
    F.updateDoc(callRef(next.id), { status: 'declined', endedAt: F.serverTimestamp() }).catch(() => {});
    return;
  }
  ringing = next;
  showRing();
}

async function accept() {
  const inc = ringing;
  const preview = inc?.preview;
  if (inc) inc.preview = null; // the call takes over the camera that was already showing
  dismissRing();
  if (!inc || call) return preview?.getTracks().forEach((t) => t.stop());
  call = newCall({ id: inc.id, chatId: inc.chatId, peer: inc.from, role: 'callee' });
  call.created = true;
  call.status = 'connecting';
  renderCall();
  try {
    await getMedia(preview);
    if (call?.id !== inc.id) return;
    await setupPeer();
    if (call?.id !== inc.id) return;
    listenCandidates();
    await call.pc.setRemoteDescription(inc.offer);
    openLanes();
    flushRemoteCandidates();
    const answer = await call.pc.createAnswer();
    await call.pc.setLocalDescription(answer);
    await F.updateDoc(callRef(inc.id), { answer: { type: answer.type, sdp: fastStart(answer.sdp) }, status: 'active' });
    call.answered = true;
    watchConnect();
    call.unsubs.push(F.onSnapshot(callRef(inc.id), onCallDoc, () => {}));
  } catch (e) {
    failed(e);
  }
}

function decline() {
  const inc = ringing;
  dismissRing();
  if (inc) F.updateDoc(callRef(inc.id), { status: 'declined', endedAt: F.serverTimestamp() }).catch(() => {});
}

function onCallDoc(snap) {
  const d = snap.data();
  if (!d || !call || snap.id !== call.id) return;
  if (call.role === 'caller' && d.answer && !call.answered) {
    call.answered = true;
    call.status = 'connecting';
    renderStatus();
    watchConnect();
    call.pc.setRemoteDescription(d.answer).then(flushRemoteCandidates).catch(failed);
  }
  if (['ended', 'declined', 'missed'].includes(d.status)) {
    const name = ctx.user(call.peer).displayName || 'They';
    if (d.status === 'declined' && !call.answered) ctx.toast(`${name} can't talk right now`);
    else if (call.answered) ctx.toast('Call ended');
    hangUp(d.status, true);
  }
}

// ============================================================================
// Media and connection
// ============================================================================
function newCall(c) {
  return {
    ...c, status: 'calling', pc: null, dc: null, local: null, remote: new MediaStream(),
    unsubs: [], timers: [], created: false, answered: false, startedAt: 0,
    localCands: [], remoteCands: [], micOn: true, camOn: true, ccOn: pref('cc') !== 'off',
    peerMic: true, peerCam: true, peerCC: true, captions: new Map(), rec: null, typing: pref('ccMode') === 'type', typeId: '',
    corner: ['tl', 'tr', 'bl', 'br'].includes(pref('pip')) ? pref('pip') : 'br',
    support: null, shareId: '', peerShareId: '', peerSupport: false,
    screen: null, peerScreen: false, extraAudio: [], shareSound: false, shareLane: 0, peerShareLane: 0, screenTrack: null,
    screenPaused: false, peerSeen: false, sentSeen: false, zoom: { z: 1, x: 0, y: 0 }, quality: Object.hasOwn(profiles, pref('shareQuality')) ? pref('shareQuality') : pref('shareFps') === '30' ? 'text' : 'sharp',
  };
}

const openCamera = () => navigator.mediaDevices.getUserMedia({
  audio: AUDIO, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
});

async function getMedia(preview = null) {
  try {
    call.local = preview || await openCamera();
  } catch (e) {
    if (e.name === 'NotAllowedError' && !/camera|video/i.test(e.message)) throw e;
    // No camera (or it's busy): carry on with sound and captions only.
    call.local = await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
    call.camOn = false;
    ctx.toast('No camera found, so this is a voice call');
  }
  const v = $('#callLocal');
  if (v) v.srcObject = call.local;
  renderControls();
}

// School and shared Wi-Fi often stop devices from reaching each other directly; a relay (TURN)
// server in the middle gets those calls through. Set it up in firebase-config.js.
let iceCache = null;
async function iceServers() {
  if (self.ICE_SERVERS?.length) return [...STUN, ...self.ICE_SERVERS];
  if (!self.TURN_CREDENTIALS_URL) return STUN;
  if (iceCache && Date.now() - iceCache.at < 30 * 60e3) return iceCache.list;
  try {
    const list = await (await fetch(self.TURN_CREDENTIALS_URL)).json();
    if (Array.isArray(list) && list.length) {
      iceCache = { at: Date.now(), list: [...STUN, ...list] };
      return iceCache.list;
    }
  } catch { /* relay unreachable: try a direct connection anyway */ }
  return STUN;
}

// The ring and handshake can succeed while the devices still can't reach each other; say so
// instead of sitting on "Connecting…".
function watchConnect() {
  const id = call.id;
  call.timers.push(setTimeout(() => {
    if (call?.id !== id || call.startedAt) return;
    ctx.toast(BLOCKED, 'error', 8000);
    hangUp('ended');
  }, CONNECT_FOR));
}

async function setupPeer() {
  const pc = new RTCPeerConnection({ iceServers: await iceServers() });
  call.pc = pc;
  call.local.getTracks().forEach((t) => {
    const sender = pc.addTrack(t, call.local);
    if (t.kind === 'audio') call.micSender = sender;
  });
  // The caller opens spare lanes up front: a video lane even on a voice-only call, and a second
  // audio lane for the sound of a shared screen. Screen sharing then starts mid-call instantly,
  // with no new handshake. (The person answering opens the same lanes in openLanes().)
  if (call.role === 'caller') {
    if (!call.local.getVideoTracks().length) pc.addTransceiver('video', { direction: 'sendrecv', streams: [call.local] });
    pc.addTransceiver('video', { direction: 'sendrecv', streams: [call.local] }); // the screen
    pc.addTransceiver('audio', { direction: 'sendrecv', streams: [call.local] }); // the screen's sound
  }
  pc.ontrack = (e) => {
    if (call?.pc !== pc) return;
    // Chrome plays only the first sound track of a <video>, so the shared screen's sound (the
    // second lane) gets a player of its own and plays right alongside their voice.
    const lane = laneOf(e.transceiver);
    if (e.track.kind === 'video' && lane >= 1) return showScreen(e.track);
    if (e.track.kind === 'audio' && (lane >= 1 || call.remote.getAudioTracks().length)) {
      playScreenSound(e.track);
      return;
    }
    call.remote.addTrack(e.track);
    const v = $('#callRemote');
    if (v && v.srcObject !== call.remote) v.srcObject = call.remote;
    v?.play().catch(() => {});
  };
  pc.ondatachannel = (e) => {
    if (call?.pc !== pc || call.dc || e.channel.label !== 'captions') return e.channel.close();
    call.dc = e.channel;
    wireChannel(e.channel);
  };
  pc.onicecandidate = (e) => {
    if (!e.candidate || call?.pc !== pc) return;
    call.localCands.push(JSON.stringify(e.candidate.toJSON()));
    if (call.created) flushCandidates();
  };
  pc.onconnectionstatechange = () => {
    if (!call || call.pc !== pc) return;
    const s = pc.connectionState;
    if (s === 'connected') {
      clearTimeout(call.dropTimer);
      if (!call.startedAt) {
        call.startedAt = Date.now();
        call.timers.push(setInterval(renderStatus, 1000));
      }
      call.status = 'active';
      renderCall();
    } else if (s === 'disconnected') {
      call.status = 'reconnecting';
      call.support?.sync(call);
      renderPopOut();
      renderStatus();
      clearTimeout(call.dropTimer);
      call.dropTimer = setTimeout(() => { if (call?.pc === pc) { ctx.toast('Call dropped', 'error'); hangUp('ended'); } }, RECONNECT_FOR);
    } else if (s === 'failed') {
      ctx.toast(call.startedAt ? 'Call dropped' : BLOCKED, 'error', 8000);
      hangUp('ended');
    }
  };
}

// Answering: let every lane the caller opened carry our side too, so we can share our screen back.
function openLanes() {
  for (const t of call.pc.getTransceivers()) if (t.direction === 'recvonly') t.direction = 'sendrecv';
}

function flushCandidates() {
  const id = call.id;
  for (const c of call.localCands.splice(0)) {
    F.setDoc(F.doc(candRef(id)), { from: ctx.uid, c }).catch(() => {});
  }
}

function listenCandidates() {
  const id = call.id;
  call.unsubs.push(F.onSnapshot(F.query(candRef(id), F.where('from', '==', call.peer)), (snap) => {
    if (call?.id !== id) return;
    for (const ch of snap.docChanges()) {
      if (ch.type !== 'added') continue;
      const cand = JSON.parse(ch.doc.data().c);
      if (call.pc?.remoteDescription) call.pc.addIceCandidate(cand).catch(() => {});
      else call.remoteCands.push(cand);
    }
  }, () => {}));
}

function flushRemoteCandidates() {
  for (const c of call?.remoteCands.splice(0) || []) call.pc.addIceCandidate(c).catch(() => {});
}

function failed(e) {
  console.error(e);
  const denied = e?.name === 'NotAllowedError';
  ctx?.toast(denied ? 'Allow microphone access to make calls' : "Couldn't start the call", 'error', 5000);
  if (call) hangUp('ended');
}

// Ends the call on this side; `remote` means the other person already ended it.
function hangUp(status = 'ended', remote = false) {
  const c = call;
  if (!c) return;
  call = null;
  if (c.support?.launched) ctx.toast('If Remote Desktop is connected, end access in Google too.', 'info', 10000);
  c.support?.dispose();
  stopCaptions(c);
  c.unsubs.forEach((u) => u());
  c.timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
  clearTimeout(c.dropTimer);
  try { c.dc?.close(); } catch { /* already closed */ }
  c.pc?.close();
  c.local?.getTracks().forEach((t) => t.stop());
  c.screen?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  c.extraAudio.forEach((a) => { a.pause(); a.srcObject = null; });
  c.boost?.ac.close().catch(() => {});
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  closePopOut();
  $('#callRoot .call')?.remove();
  if (!remote && c.created) {
    F.updateDoc(callRef(c.id), { status: c.answered && status === 'missed' ? 'ended' : status, endedAt: F.serverTimestamp() }).catch(() => {});
  }
  // The caller leaves one note in the chat so both people see the call happened.
  if (c.role === 'caller' && c.created) {
    ctx?.onLog(c.chatId, c.startedAt ? `started a video call · ${duration(Date.now() - c.startedAt)}` : 'tried to video call');
  }
}

// ============================================================================
// Captions
// ============================================================================
// The data channel carries tiny JSON messages: {k:'cap', id, text, final}, plus mic/camera/caption state.
function wireChannel(dc) {
  const owner = call;
  dc.onclose = () => {
    if (call?.dc !== dc) return;
    call.support?.sync(call);
    renderPopOut();
  };
  dc.onopen = () => {
    if (call !== owner || call.dc !== dc) return;
    sendState();
    startCaptions();
  };
  dc.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (call !== owner || call.dc !== dc || !m || typeof m !== 'object') return;
    if (m.k === 'support') {
      if (call.status === 'active' && call.peerSupport) call.support?.session.receive(m);
    } else if (m.k === 'cap') showCaption('them', m.id, String(m.text || '').slice(0, 500), !!m.final, !!m.typed);
    else if (m.k === 'pause') { call.screenPaused = !!m.on && !!call.peerScreen; renderStage(); }
    else if (m.k === 'seen') { if (call.screen) { call.peerSeen = true; renderStatus(); renderPopOut(); } }
    else if (m.k === 'state') {
      Object.assign(call, { peerMic: !!m.mic, peerCam: !!m.cam, peerCC: !!m.cc, peerScreen: !!m.screen, peerShareLane: m.lane === 1 ? 1 : 0 });
      call.peerSupport = m.support === 1;
      call.peerShareId = m.screen ? m.shareId : '';
      if (!m.screen) { call.sentSeen = false; call.screenPaused = false; call.lastScreenStats = null; }
      if (!m.mic) showCaption('them', 'muted', '', true);
      renderCall();
    }
  };
}

const send = (m) => { if (call?.dc?.readyState === 'open') call.dc.send(JSON.stringify(m)); };
const sendState = () => send({ k: 'state', mic: call.micOn, cam: call.camOn, cc: !!SR && !call.ccBroken, screen: !!call.screen, lane: call.shareLane, support: 1, shareId: call.shareId });

async function startCaptions() {
  if (!call || call.rec || !call.micOn || call.typing) return;
  if (!SR) return;
  const c = call;
  const rec = new SR();
  c.rec = rec;
  rec.lang = navigator.language || 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  // Newer Chrome can listen to the call's own microphone track (already echo-cancelled, so the
  // other person's voice from the speakers isn't captioned as yours) and run on the device.
  let useTrack = true;
  try {
    if (SR.available && 'processLocally' in rec) {
      const local = await SR.available({ langs: [rec.lang], processLocally: true });
      if (local === 'available') rec.processLocally = true;
    }
  } catch { /* not supported: use the browser's normal recognition */ }
  let n = 0;
  let utter = `${Date.now()}`;
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      const text = r[0].transcript.trim();
      if (!text) continue;
      if (r.isFinal) {
        emit(utter, text, true);
        utter = `${Date.now()}-${++n}`;
      } else interim += ` ${text}`;
    }
    if (interim.trim()) emit(utter, interim.trim(), false);
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      rec.dead = true;
      c.ccBroken = true;
      if (call === c) sendState();
    } else if (e.error === 'audio-capture' && useTrack) useTrack = false;
  };
  // Recognition stops after a pause or about a minute; restart it so captions never go quiet.
  rec.onend = () => {
    if (call !== c || c.rec !== rec || rec.dead || !c.micOn || c.typing) { if (c.rec === rec) c.rec = null; return; }
    rec.restarts = (rec.restarts || 0) + 1;
    setTimeout(() => listen(), rec.restarts > 20 ? 1500 : 150);
  };
  const listen = () => {
    if (call !== c || c.rec !== rec) return;
    try { rec.start(useTrack ? c.local.getAudioTracks()[0] : undefined); } catch {
      if (useTrack) { useTrack = false; try { rec.start(); } catch { /* already running */ } }
    }
  };
  // Restarts count against a stuck engine only; a good stretch of speech resets the count.
  c.timers.push(setInterval(() => { rec.restarts = 0; }, 60e3));
  listen();
}

function emit(id, text, final) {
  if (!call) return;
  text = text.charAt(0).toUpperCase() + text.slice(1);
  send({ k: 'cap', id, text, final });
  showCaption('me', id, text, final);
}

function stopCaptions(c = call) {
  const rec = c?.rec;
  if (!rec) return;
  c.rec = null;
  rec.onend = null;
  try { rec.abort(); } catch { /* not running */ }
}

// Up to two recent lines per person; the line still being spoken updates in place.
function showCaption(who, id, text, final, typed = false) {
  const lines = call.captions;
  const key = `${who}:${id}`;
  if (!text) { for (const k of [...lines.keys()]) if (k.startsWith(`${who}:`) && !lines.get(k).final) lines.delete(k); }
  else lines.set(key, { who, text, final, typed, at: Date.now() });
  const mine = [...lines.keys()].filter((k) => k.startsWith(`${who}:`));
  while (mine.length > 2) lines.delete(mine.shift());
  renderCaptions();
  clearTimeout(call.capTimer);
  call.capTimer = setTimeout(pruneCaptions, CAPTION_HOLD + 100);
}

function pruneCaptions() {
  if (!call) return;
  const now = Date.now();
  for (const [k, l] of call.captions) if (now - l.at > (l.typed ? CAPTION_HOLD * 2 : l.final ? CAPTION_HOLD : CAPTION_HOLD * 2)) call.captions.delete(k);
  renderCaptions();
  if (call.captions.size) call.capTimer = setTimeout(pruneCaptions, 1000);
}

// ============================================================================
// Controls
// ============================================================================
function toggleMic() {
  call.micOn = !call.micOn;
  call.local?.getAudioTracks().forEach((t) => { t.enabled = call.micOn; });
  if (call.micOn) startCaptions();
  else { stopCaptions(); showCaption('me', 'muted', '', true); }
  sendState();
  renderControls();
}

function toggleCam() {
  const tracks = call.local?.getVideoTracks() || [];
  if (!tracks.length) return ctx.toast('No camera on this device');
  call.camOn = !call.camOn;
  tracks.forEach((t) => { t.enabled = call.camOn; });
  sendState();
  renderCall();
}

// Type instead of talk: what you type shows on their screen live, letter by letter,
// and Enter posts it as a finished line. Voice captions pause while typing.
function toggleType() {
  call.typing = !call.typing;
  setPref('ccMode', call.typing ? 'type' : 'voice');
  if (call.typing) stopCaptions();
  else { clearTyped(); startCaptions(); }
  renderCall();
  if (call.typing) setTimeout(() => $('#callType input')?.focus(), 0);
}

function sendTyped(text, final) {
  if (!call) return;
  if (!call.typeId) call.typeId = `t${Date.now()}`;
  const id = call.typeId;
  text = text.slice(0, 500);
  send({ k: 'cap', id, text, final, typed: true });
  showCaption('me', id, text, final, true);
  if (final || !text) call.typeId = '';
}
function clearTyped() { if (call?.typeId) sendTyped('', false); }

// ============================================================================
// Screen sharing: selectable quality for text, everyday work, motion or limited bandwidth,
// with the screen's sound. It rides its own spare lanes, opened when the call starts, so it
// begins instantly and your camera stays on beside it, like Discord.
// ============================================================================
const canShare = () => !!navigator.mediaDevices?.getDisplayMedia;
// Lane n of a kind, in the order both sides agreed on: video 0 = camera, 1 = screen;
// audio 0 = microphone, 1 = screen sound.
const lanes = (kind, pc = call?.pc) => pc?.getTransceivers().filter((t) => t.receiver.track?.kind === kind && !t.stopped) || [];
const laneOf = (t) => lanes(t.receiver.track.kind, call?.pc).indexOf(t);
const open = (t) => t && (t.direction === 'sendrecv' || t.direction === 'sendonly');
// Where the screen goes: its own lane, or the camera's lane on a call with an older Bubbles.
const screenLane = () => (open(lanes('video')[1]) ? 1 : 0);
const screenSender = () => lanes('video')[screenLane()]?.sender;
const soundSender = () => (open(lanes('audio')[1]) ? lanes('audio')[1].sender : null);

async function setEncoding(sender, fn) {
  if (!sender) return;
  try {
    const p = sender.getParameters();
    if (!p.encodings?.length) p.encodings = [{}];
    fn(p.encodings[0], p);
    await sender.setParameters(p);
  } catch { /* older browser: it still works, at the browser's own settings */ }
}

const tuneScreen = ({ fps, bitrate, hint }) => setEncoding(screenSender(), (e, p) => {
  e.maxFramerate = fps;
  e.maxBitrate = bitrate;
  e.scaleResolutionDownBy = 1;
  e.priority = e.networkPriority = 'high';
  p.degradationPreference = hint === 'motion' ? 'maintain-framerate' : 'maintain-resolution';
});

// While sharing, the camera steps down to a small, light picture so the screen gets the bandwidth.
const tuneCamera = (sharing) => setEncoding(lanes('video')[0]?.sender, (e) => {
  e.maxBitrate = sharing ? 400e3 : 2.5e6;
  e.scaleResolutionDownBy = sharing ? 2 : 1;
  e.maxFramerate = sharing ? 24 : 30;
  e.priority = e.networkPriority = sharing ? 'low' : 'high';
});

async function startShare() {
  if (!call || call.screen || call.startingShare) return;
  const owner = call;
  owner.startingShare = true;
  try { await captureScreen(); } finally { owner.startingShare = false; }
}

async function captureScreen() {
  if (!canShare()) return ctx.toast("This device can't share its screen");
  const c = call;
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: shareVideo(profiles[c.quality]),
      // The tab's or screen's sound, untouched (echo cancelling and noise removal would muffle
      // music and games), minus Bubbles' own sound so they never hear themselves echo back.
      audio: soundSender() ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, restrictOwnAudio: true, suppressLocalAudioPlayback: false } : false,
      systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include',
    });
  } catch (e) {
    if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') ctx.toast("Couldn't share your screen", 'error');
    return;
  }
  if (call !== c || c.screen) return stream.getTracks().forEach((t) => t.stop());
  const track = stream.getVideoTracks()[0];
  track.contentHint = profiles[c.quality].hint;
  track.onended = () => { if (call === c && c.screen === stream) stopShare(); }; // the browser's own "Stop sharing"
  // The shared window got minimized or covered and stopped sending: tell them, so it doesn't
  // just look frozen on their side.
  track.onmute = () => { if (call === c && c.screen === stream) send({ k: 'pause', on: true }); };
  track.onunmute = () => { if (call === c && c.screen === stream) send({ k: 'pause', on: false }); };
  const s = screenSender();
  if (!s) { stream.getTracks().forEach((t) => t.stop()); return ctx.toast("Couldn't share your screen", 'error'); }
  c.shareLane = screenLane();
  try {
    await s.replaceTrack(track);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    return ctx.toast('Could not send this screen. Try a smaller window or Saver quality.', 'error');
  }
  if (call !== c) return stream.getTracks().forEach((t) => t.stop());
  const sound = stream.getAudioTracks()[0];
  const as = soundSender();
  if (sound && as) {
    sound.contentHint = 'music';
    await as.replaceTrack(sound).catch(() => {});
    await setEncoding(as, (e) => { e.maxBitrate = 160e3; e.priority = 'high'; });
  }
  if (call !== c) return stream.getTracks().forEach((t) => t.stop());
  c.screen = stream;
  if (track.readyState === 'ended') return stopShare();
  c.shareId = crypto.randomUUID();
  c.shareSound = !!(sound && as);
  c.peerSeen = false;
  await tuneScreen(profiles[c.quality]);
  if (call !== c || c.screen !== stream) return;
  if (c.shareLane === 1) await tuneCamera(true);
  if (call !== c || c.screen !== stream) return;
  sendState();
  renderCall();
  // Keep them in view while you share: pop their camera out on top of everything.
  if (self.documentPictureInPicture && !popOutOpen() && pref('autoPop') !== 'off') {
    documentPictureInPicture.requestWindow({ width: 336, height: 210 }).then(setupPopOut).catch(() => {
      ctx.toast(`Tip: tap the pop-out button to keep ${ctx.user(c.peer).displayName || 'them'} on top while you share`, 'info', 5000);
    });
  }
  ctx.toast(`Sharing your screen · ${profiles[c.quality].name}${c.shareSound ? ' with sound' : sound ? '' : ". For sound too, share a tab or your entire screen and turn on 'Share audio'"}`, 'info', c.shareSound ? 3000 : 6500);
  // "Can you see my screen?" answered for you: their app says so once the first frame shows.
  c.timers.push(setTimeout(() => { if (call === c && c.screen === stream && !c.peerSeen) renderStatus(); }, 8000));
}

async function stopShare() {
  const c = call;
  if (!c?.screen) return;
  const stream = c.screen;
  c.screen = null;
  c.shareId = '';
  c.support?.sync(c);
  stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  const s = lanes('video')[c.shareLane]?.sender;
  await s?.replaceTrack(c.shareLane === 0 ? c.local?.getVideoTracks()[0] || null : null).catch(() => {});
  if (call !== c) return;
  await soundSender()?.replaceTrack(null).catch(() => {});
  if (c.shareLane === 0) await setEncoding(s, (e, p) => { e.maxFramerate = 30; e.maxBitrate = 2.5e6; p.degradationPreference = 'balanced'; });
  else await tuneCamera(false);
  if (call !== c) return;
  c.shareSound = false;
  c.peerSeen = false;
  sendState();
  renderCall();
}

async function changeQuality(key) {
  const c = call;
  if (!c || !Object.hasOwn(profiles, key)) return;
  if (c.startingShare || c.changingQuality) return renderControls();
  c.changingQuality = true;
  try { await applyQuality(c, key); } finally { c.changingQuality = false; }
}

async function applyQuality(c, key) {
  const next = profiles[key];
  const track = c.screen?.getVideoTracks()[0];
  if (track) {
    try {
      await track.applyConstraints(shareVideo(next));
    } catch {
      renderControls();
      return ctx.toast('Your browser could not switch quality. Stop sharing and try again.');
    }
    if (call !== c || c.screen?.getVideoTracks()[0] !== track) return;
    track.contentHint = next.hint;
    await tuneScreen(next);
  }
  if (call !== c) return;
  c.quality = key;
  setPref('shareQuality', key);
  renderCall();
}

function qualityPicker(selected) {
  const options = Object.entries(profiles).map(([key, p]) =>
    `<option value="${key}" ${key === selected ? 'selected' : ''}>${p.name} · up to ${p.height}p / ${p.fps} fps</option>`);
  const p = profiles[selected];
  return `<label class="call-fps" title="Screen quality · up to ${p.height}p at ${p.fps} fps">
    ${p.name}<select aria-label="Screen share quality">${options.join('')}</select></label>`;
}

// ---------------------------------------------------------------------------
// The shared screen's sound. Shared audio (tabs, system sound) often comes in much quieter
// than a voice, so it plays through a booster: louder by default (200%), with a limiter so
// loud moments don't crackle, and a volume slider on the screen. Chrome only lets a call's
// sound into a booster while an <audio> element also holds it, so that one stays muted.
// ---------------------------------------------------------------------------
const screenVolume = () => { const v = Number(pref('shareVol')); return Number.isFinite(v) && v >= 0 && v <= 400 && pref('shareVol') !== null ? v : 200; };

function playScreenSound(track) {
  const a = new Audio();
  a.autoplay = true;
  a.srcObject = new MediaStream([track]);
  call.extraAudio.push(a);
  try {
    const ac = new AudioContext({ latencyHint: 'interactive' });
    const src = ac.createMediaStreamSource(new MediaStream([track]));
    const gain = ac.createGain();
    gain.gain.value = screenVolume() / 100;
    const limit = ac.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.knee.value = 4;
    limit.ratio.value = 20;
    limit.attack.value = 0.002;
    limit.release.value = 0.2;
    src.connect(gain).connect(limit).connect(ac.destination);
    a.muted = true;
    call.boost = { ac, gain };
    // The browser may hold sound until the next tap; wake it then.
    if (ac.state !== 'running') {
      const wake = () => ac.resume().catch(() => {});
      ac.addEventListener('statechange', () => { if (ac.state === 'running') removeEventListener('pointerdown', wake, true); });
      addEventListener('pointerdown', wake, true);
      wake();
    }
  } catch {
    a.muted = false; // no booster on this browser: plain playback
  }
  a.play().catch(() => {});
}

function setScreenVolume(v) {
  setPref('shareVol', String(v));
  const b = call?.boost;
  if (b) b.gain.gain.setTargetAtTime(v / 100, b.ac.currentTime, 0.03);
  else call?.extraAudio.forEach((a) => { a.volume = Math.min(1, v / 100); });
  const out = $('#callStage .stage-vol output');
  if (out) out.textContent = `${v}%`;
  $('#callStage .stage-vol input')?.style.setProperty('--p', `${v / 4}%`);
}

// ---------------------------------------------------------------------------
// Watching their screen: full screen, zoom and pan to read small text, a live quality
// badge, a "paused" notice when their picture stops, and a "they can see it" reply.
// ---------------------------------------------------------------------------
function showScreen(track) {
  call.screenTrack = track;
  const v = $('#callScreen');
  if (v) v.srcObject = new MediaStream([track]);
  track.onmute = () => { if (call?.screenTrack === track) { call.screenPaused = true; renderStage(); } };
  track.onunmute = () => { if (call?.screenTrack === track) { call.screenPaused = false; renderStage(); } };
}

// Their screen stream: its own lane, or the camera lane when an older Bubbles shares.
function screenStream() {
  if (call.peerShareLane === 1 && call.screenTrack) return null; // already attached
  return new MediaStream(call.remote.getVideoTracks());
}

function sawFrame() {
  const v = $('#callScreen');
  if (!v || !call?.peerScreen || call.sentSeen) return;
  const ok = () => { if (call?.peerScreen && !call.sentSeen && v.videoWidth) { call.sentSeen = true; send({ k: 'seen' }); } };
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(ok);
  else v.addEventListener('loadeddata', ok, { once: true });
}

function renderStage() {
  const stage = $('#callStage');
  if (!stage || !call) return;
  const on = !!call.peerScreen && (call.status === 'active' || call.status === 'reconnecting');
  stage.hidden = !on;
  if (!on) { resetZoom(); if ($('#callRoot .call.immersive')) { $('#callRoot .call').classList.remove('immersive', 'idle'); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } return; }
  const v = $('#callScreen');
  if (call.peerShareLane !== 1) { const s = screenStream(); if (s && v.srcObject?.getVideoTracks()[0] !== s.getVideoTracks()[0]) v.srcObject = s; }
  v.play().catch(() => {});
  $('.stage-paused', stage).hidden = !call.screenPaused;
  $('.stage-fit', stage).hidden = (call.zoom?.z || 1) <= 1.01;
  $('.stage-fs', stage).innerHTML = isBig() ? FS_EXIT : FS_ENTER;
  $('.stage-fs', stage).title = isBig() ? 'Exit full screen (Esc)' : 'Full screen (F or double-click)';
  sawFrame();
}

async function stageStats() {
  const badge = $('#callStage .stage-q');
  if (!badge || !call?.peerScreen) return;
  const t = call.peerShareLane === 1 ? lanes('video')[1] : lanes('video')[0];
  if (!t) return;
  try {
    const owner = call;
    let inb;
    (await t.receiver.getStats()).forEach((r) => { if (r.type === 'inbound-rtp') inb = r; });
    if (!inb?.frameHeight || call !== owner || !call?.peerScreen) return;
    const fps = Math.round(inb.framesPerSecond || 0);
    const previous = call.lastScreenStats;
    const rate = previous?.ssrc === inb.ssrc && inb.timestamp > previous.timestamp
      ? (inb.bytesReceived - previous.bytesReceived) * 8 / (inb.timestamp - previous.timestamp) / 1000 : 0;
    call.lastScreenStats = inb;
    badge.textContent = `${inb.frameHeight}p${fps ? ' · ' + fps + ' fps' : ''}`;
    badge.title = `Received ${inb.frameWidth} × ${inb.frameHeight}${rate > 0 ? ' · ' + rate.toFixed(1) + ' Mbps' : ''}`;
    badge.dataset.q = inb.frameHeight >= 1000 && fps >= 50 ? 'max' : inb.frameHeight >= 700 ? 'good' : 'low';
  } catch { /* stats unavailable */ }
}

// Full screen: the real thing where the device allows it; elsewhere (iPhone, embedded views)
// the shared screen fills the whole window instead, with the same tuck-away controls.
const isBig = () => !!document.fullscreenElement || !!$('#callRoot .call.immersive');
function setImmersive(on) {
  $('#callRoot .call')?.classList.toggle('immersive', on);
  wakeControls();
  renderStage();
}
function toggleFullscreen() {
  const el = $('#callRoot .call');
  if (!el) return;
  if (document.fullscreenElement) return void document.exitFullscreen?.().catch(() => {});
  if (el.classList.contains('immersive')) return setImmersive(false);
  setImmersive(true);
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  try { req?.call(el, { navigationUI: 'hide' })?.catch?.(() => {}); } catch { /* window-filling view stays */ }
}

function resetZoom() {
  if (!call) return;
  call.zoom = { z: 1, x: 0, y: 0 };
  applyZoom();
}

function applyZoom() {
  const v = $('#callScreen');
  if (!v || !call) return;
  const { z, x, y } = call.zoom || { z: 1, x: 0, y: 0 };
  v.style.transform = z > 1.01 ? `translate(${x}px, ${y}px) scale(${z})` : '';
  v.classList.toggle('zoomed', z > 1.01);
  const fit = $('#callStage .stage-fit');
  if (fit) fit.hidden = z <= 1.01;
}

// Zoom toward a point (in stage pixels), keeping that point under the cursor or fingers.
function zoomAt(px, py, factor) {
  const stage = $('#callStage');
  const zm = call.zoom || (call.zoom = { z: 1, x: 0, y: 0 });
  const r = stage.getBoundingClientRect();
  const cx = px - r.width / 2;
  const cy = py - r.height / 2;
  const nz = Math.min(5, Math.max(1, zm.z * factor));
  const k = nz / zm.z;
  zm.x = cx - (cx - zm.x) * k;
  zm.y = cy - (cy - zm.y) * k;
  zm.z = nz;
  clampZoom(r);
  applyZoom();
}

function clampZoom(r) {
  const zm = call.zoom;
  if (zm.z <= 1.01) { zm.z = 1; zm.x = 0; zm.y = 0; return; }
  const mx = (r.width * (zm.z - 1)) / 2;
  const my = (r.height * (zm.z - 1)) / 2;
  zm.x = Math.max(-mx, Math.min(mx, zm.x));
  zm.y = Math.max(-my, Math.min(my, zm.y));
}

function wireStage(stage) {
  const pts = new Map();
  let pinch = null;
  let drag = null;
  stage.addEventListener('wheel', (e) => {
    if (!call?.peerScreen) return;
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)));
  }, { passive: false });
  stage.addEventListener('dblclick', (e) => { if (!e.target.closest('button, label')) toggleFullscreen(); });
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, label')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.setPointerCapture(e.pointerId);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      drag = null;
    } else if ((call.zoom?.z || 1) > 1.01) {
      drag = { x: e.clientX, y: e.clientY };
      stage.classList.add('panning');
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !call) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = stage.getBoundingClientRect();
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, d / pinch.d);
      pinch.d = d;
    } else if (drag) {
      call.zoom.x += e.clientX - drag.x;
      call.zoom.y += e.clientY - drag.y;
      drag = { x: e.clientX, y: e.clientY };
      clampZoom(r);
      applyZoom();
    }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!pts.size) { drag = null; stage.classList.remove('panning'); }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
}

// In full screen the controls tuck away after a moment of stillness, like a video player.
let idleTimer = 0;
function wakeControls() {
  const el = $('#callRoot .call');
  if (!el) return;
  el.classList.remove('idle');
  clearTimeout(idleTimer);
  if (isBig()) idleTimer = setTimeout(() => el.classList.add('idle'), 2500);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setImmersive(false); else { wakeControls(); renderStage(); } });
document.addEventListener('keydown', (e) => {
  if (!call?.peerScreen || e.target.closest?.('input, textarea')) return;
  if (e.key === 'f' || e.key === 'F') toggleFullscreen();
  else if (e.key === 'Escape' && $('#callRoot .call.immersive') && !document.fullscreenElement) setImmersive(false);
  else if (e.key === '0') resetZoom();
});

const SPEAKER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const FS_ENTER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
const FS_EXIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';

function toggleCC() {
  call.ccOn = !call.ccOn;
  setPref('cc', call.ccOn ? 'on' : 'off');
  renderCall();
}

// ============================================================================
// UI
// ============================================================================
function pref(k) { try { return localStorage.getItem(`bubbles.${k}`); } catch { return null; } }
function setPref(k, v) { try { localStorage.setItem(`bubbles.${k}`, v); } catch { /* private mode */ } }
const duration = (t) => { const s = Math.floor(t / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Like FaceTime: the incoming call fills the screen with your own camera already on behind it.
function showRing() {
  const inc = ringing;
  const u = ctx.user(inc.from);
  const el = document.createElement('div');
  el.className = 'ring-screen';
  el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-label', `Incoming video call from ${u.displayName || 'a friend'}`);
  el.dataset.agent = 'incoming-call';
  el.innerHTML = `
    <div class="call-peer">${avatar(u, 120)}</div>
    <video class="ring-cam" autoplay playsinline muted hidden></video>
    <header class="call-top"><b>${esc(u.displayName || 'Someone')}</b><span>Bubbles Video…</span></header>
    <div class="ring-actions">
      <span><button class="call-btn big end" data-call="decline" title="Decline">${I.phoneOff}</button>Decline</span>
      <span><button class="call-btn big accept" data-call="accept" title="Accept">${I.video}</button>Accept</span>
    </div>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-call]');
    if (b) (b.dataset.call === 'accept' ? accept : decline)();
  });
  $('#callRoot').append(el);
  N.startRing();
  if (document.visibilityState !== 'visible') {
    N.notify({ title: `${u.displayName || 'Someone'} is calling`, body: 'Video call · open Bubbles to answer', chatId: inc.chatId, messageId: `call-${inc.id}` });
  }
  // Only turn the camera on by itself if it was allowed before; never pop a permission prompt mid-ring.
  navigator.permissions?.query({ name: 'camera' }).then(async (p) => {
    if (p.state !== 'granted') return;
    const stream = await openCamera();
    if (ringing !== inc) return stream.getTracks().forEach((t) => t.stop());
    inc.preview = stream;
    const v = $('.ring-cam', el);
    v.srcObject = stream;
    v.hidden = false;
  }).catch(() => {});
}

function dismissRing() {
  ringing?.preview?.getTracks().forEach((t) => t.stop());
  ringing = null;
  N.stopRing();
  $('#callRoot .ring-screen')?.remove();
}

function cameraFrame(id, cls) {
  return `<div class="camera-frame ${cls}">
    <video id="${id}" autoplay playsinline ${id === 'callLocal' ? 'muted' : ''}></video>
    <div aria-hidden="true" class="camera-lights"><i></i><i></i></div>
  </div>`;
}

function fitCamera(video) {
  const resize = () => {
    if (!video.videoHeight) return;
    const ratio = video.videoWidth / video.videoHeight;
    video.parentElement.style.setProperty('--ratio', ratio);
    video.parentElement.classList.toggle('wide', ratio >= 1.5);
  };
  video.addEventListener('resize', resize);
  video.addEventListener('loadedmetadata', resize);
}

function callIcon(name, fallback) {
  if (document.documentElement.dataset.appTheme !== 'christmas') return fallback;
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="${icons}#${name}"/></svg>`;
}

function renderCall() {
  if (!call) return;
  let el = $('#callRoot .call');
  if (!el) {
    el = document.createElement('div');
    el.className = 'call';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Video call');
    el.dataset.agent = 'call';
    el.innerHTML = `
      ${cameraFrame('callRemote', 'call-remote')}
      <div class="call-stage" id="callStage" hidden>
        <video id="callScreen" class="stage-video" autoplay playsinline muted></video>
        <span class="stage-q" title="What you're getting right now">…</span>
        <div class="stage-paused" hidden>Their screen is paused</div>
        <div class="stage-tools">
          <label class="stage-btn stage-vol" title="Their screen's volume">${SPEAKER}<input type="range" min="0" max="400" step="10" aria-label="Their screen's volume" /><output></output></label>
          <button class="stage-btn stage-fit" data-call="fit" hidden title="Fit to screen (0)">Fit</button>
          <button class="stage-btn stage-fs" data-call="fs"></button>
        </div>
      </div>
      <div class="call-peer" id="callPeer"></div>
      <header class="call-top"><b id="callName"></b><span id="callStatus"></span></header>
      ${cameraFrame('callLocal', 'call-local')}
      <div class="call-cc" id="callCC" aria-live="polite"></div>
      <form class="call-type" id="callType" hidden autocomplete="off">
        <input maxlength="500" placeholder="Type to talk… they see it as you type" aria-label="Type what you want to say" enterkeyhint="send" />
        <button type="submit" class="call-type-send" aria-label="Send">${I.up}</button>
      </form>
      <div class="call-bar" id="callBar"></div>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-call]');
      if (!b || !call) return;
      ({ mic: toggleMic, cam: toggleCam, cc: toggleCC, type: toggleType, share: () => (call.screen ? stopShare() : startShare()), fs: toggleFullscreen, fit: resetZoom, pop: popOut, end: () => hangUp(call.answered ? 'ended' : 'missed') })[b.dataset.call]?.();
    });
    el.addEventListener('change', (e) => {
      if (e.target.matches('.call-fps select')) void changeQuality(e.target.value);
    });
    const form = $('#callType', el);
    const input = $('input', form);
    input.addEventListener('input', () => sendTyped(input.value.trim() ? input.value : '', false));
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleType(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (text) sendTyped(text, true);
      input.value = '';
      input.focus();
    });
    $('#callRoot').append(el);
    const owner = call;
    call.support = attachSupport(el, {
      send: (message) => { if (call === owner) send(message); },
      peer: () => ctx.user(owner.peer).displayName || 'Your friend',
      notify: (text) => ctx.toast(text, 'info'),
      stopShare,
      refreshPopOut: renderPopOut,
    });
    wireStage($('#callStage', el));
    const vol = $('#callStage .stage-vol input', el);
    vol.value = String(screenVolume());
    vol.style.setProperty('--p', `${screenVolume() / 4}%`);
    $('#callStage .stage-vol output', el).textContent = `${screenVolume()}%`;
    vol.addEventListener('input', () => setScreenVolume(Number(vol.value)));
    vol.addEventListener('pointerdown', (e) => e.stopPropagation());
    vol.addEventListener('wheel', (e) => e.stopPropagation());
    el.addEventListener('pointermove', wakeControls);
    el.addEventListener('pointerdown', wakeControls);
    call.timers.push(setInterval(stageStats, 1500));
    if (call.local) $('#callLocal').srcObject = call.local;
    if (call.remote.getTracks().length) { $('#callRemote', el).srcObject = call.remote; $('#callRemote', el).play().catch(() => {}); }
    if (call.screenTrack) $('#callScreen', el).srcObject = new MediaStream([call.screenTrack]);
    fitCamera($('#callLocal'));
    fitCamera($('#callRemote'));
    dragPip($('.call-local', el), el);
  }
  const u = ctx.user(call.peer);
  const live = call.status === 'active' || call.status === 'reconnecting';
  el.classList.toggle('live', live);
  el.classList.toggle('self-off', !call.camOn);
  el.classList.toggle('sharing', !!call.screen);
  el.classList.toggle('peer-screen', !!call.peerScreen && live);
  el.classList.toggle('screen-own-lane', call.peerShareLane === 1);
  el.dataset.corner = call.corner;
  $('#callName').textContent = u.displayName || 'Call';
  // Like FaceTime, your own camera fills the screen until they pick up. Their picture shows
  // instead when there's nothing to look at: no camera of yours before, or theirs off during.
  const showPeer = live ? !(call.peerCam || call.peerScreen) : !call.camOn;
  $('#callPeer').hidden = !showPeer;
  $('#callPeer').innerHTML = showPeer
    ? `${avatar(u, 120)}${live && !call.peerMic ? `<span class="call-flag">${I.micOff} Muted</span>` : ''}` : '';
  // Their camera: full size normally; a small tile beside their shared screen (hidden when the
  // screen came in on the camera's lane from an older Bubbles).
  $('.call-remote', el).hidden = !live || showPeer || (call.peerScreen && (call.peerShareLane !== 1 || !call.peerCam));
  renderStage();
  const typeBar = $('#callType');
  typeBar.hidden = !(call.typing && live);
  el.classList.toggle('typing', !typeBar.hidden);
  call.support.sync(call);
  renderStatus();
  renderControls();
  renderCaptions();
}

// Drag your own picture anywhere during a call; it snaps to the nearest corner, like FaceTime.
function dragPip(v, screen) {
  let start = null;
  v.addEventListener('pointerdown', (e) => {
    if (!screen.classList.contains('live')) return;
    start = { x: e.clientX, y: e.clientY };
    v.setPointerCapture(e.pointerId);
    v.classList.add('dragging');
  });
  v.addEventListener('pointermove', (e) => {
    if (start) v.style.translate = `${e.clientX - start.x}px ${e.clientY - start.y}px`;
  });
  const drop = () => {
    if (!start || !call) return;
    start = null;
    v.classList.remove('dragging');
    const r = v.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    v.style.translate = '';
    call.corner = `${cy < innerHeight / 2 ? 't' : 'b'}${cx < innerWidth / 2 ? 'l' : 'r'}`;
    setPref('pip', call.corner);
    screen.dataset.corner = call.corner;
  };
  v.addEventListener('pointerup', drop);
  v.addEventListener('pointercancel', drop);
}

const SCREEN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4M12 13V8M9.5 10.5 12 8l2.5 2.5"/></svg>';

function renderStatus() {
  const el = $('#callStatus');
  if (!el || !call) return;
  const text = {
    calling: 'Bubbles Video…', connecting: 'Connecting…', reconnecting: 'Reconnecting…',
    active: call.startedAt ? duration(Date.now() - call.startedAt) : '',
  }[call.status];
  const name = ctx.user(call.peer).displayName || 'They';
  const share = call.screen
    ? ` · sharing · ${profiles[call.quality].name}${call.shareSound ? ' + sound' : ''}${call.peerSeen ? ` · ✓ ${name} can see it` : ' · reaching them…'}` : call.peerScreen ? ' · sharing their screen' : '';
  el.textContent = `${text}${share}${call.status === 'active' && !call.peerMic ? ' · they\'re muted' : ''}`;
}

function renderControls() {
  renderPopOut();
  const bar = $('#callBar');
  if (!bar || !call) return;
  const live = call.status === 'active' || call.status === 'reconnecting';
  bar.innerHTML = `
    <button class="call-btn ${call.micOn ? '' : 'off'}" data-call="mic" title="${call.micOn ? 'Mute' : 'Unmute'}" aria-pressed="${!call.micOn}">${call.micOn ? callIcon('mic', I.mic) : I.micOff}</button>
    <button class="call-btn ${call.camOn ? '' : 'off'}" data-call="cam" title="${call.camOn ? 'Turn camera off' : 'Turn camera on'}" aria-pressed="${!call.camOn}">${call.camOn ? callIcon('video', I.video) : I.videoOff}</button>
    ${canShare() ? `<button class="call-btn ${call.screen ? 'on' : ''}" data-call="share" title="${call.screen ? 'Stop sharing your screen' : 'Share your screen'}" aria-pressed="${!!call.screen}">${SCREEN_ICON}</button>
    ${qualityPicker(call.quality)}` : ''}
    ${canPopOut() && live ? `<button class="call-btn ${popOutOpen() ? 'on' : ''}" data-call="pop" title="${popOutOpen() ? 'Close the pop-out' : 'Pop out: keep them in a small window on top of everything'}" aria-pressed="${popOutOpen()}">${POP_ICON}</button>` : ''}
    <button class="call-btn ${call.typing ? 'on' : ''}" data-call="type" title="${call.typing ? 'Back to voice captions' : 'Type instead of talking'}" aria-pressed="${call.typing}">${I.keyboard}</button>
    <button class="call-btn ${call.ccOn ? 'on' : ''}" data-call="cc" title="${call.ccOn ? 'Hide captions' : 'Show captions'}" aria-pressed="${call.ccOn}">${I.cc}</button>
    <button class="call-btn end" data-call="end" title="${call.answered ? 'End call' : 'Cancel'}">${I.phoneOff}</button>`;
}

function renderCaptions() {
  const box = $('#callCC');
  if (!box || !call) return;
  const live = call.status === 'active' || call.status === 'reconnecting';
  const all = [...call.captions.values()];
  const anyTyped = all.some((l) => l.typed);
  box.hidden = !live || (!call.ccOn && !anyTyped);
  if (box.hidden) return;
  const lines = (call.ccOn ? all : all.filter((l) => l.typed)).sort((a, b) => a.at - b.at).slice(-3);
  let note = '';
  if (call.typing) note = '';
  else if (!call.ccOn) note = '';
  else if (!SR) note = 'Your browser can\'t make captions of your voice. Chrome or Edge can.';
  else if (!call.peerCC) note = `${esc(ctx.user(call.peer).displayName || 'They')}'s browser can't make captions. Chrome or Edge can.`;
  box.innerHTML = lines.length || note
    ? `${lines.map((l) => `<p class="cc-line ${l.who} ${l.final ? '' : 'interim'} ${l.typed ? 'typed' : ''}"><b>${l.typed ? '⌨︎ ' : ''}${l.who === 'me' ? 'You' : esc(ctx.user(call.peer).displayName || 'Them')}</b> ${esc(l.text)}</p>`).join('')}${note ? `<p class="cc-note">${note}</p>` : ''}`
    : `<p class="cc-note">${call.typing ? 'Type below. They see your words as you type.' : 'Captions are on. Start talking.'}</p>`;
}

// ============================================================================
// Pop out: their camera in a small always-on-top window you can drag anywhere, even onto
// another monitor, and resize. Handy while sharing your screen, when Bubbles is hidden
// behind whatever you're showing. Uses Chrome's floating window where it exists (with your
// mic, screen and hang-up buttons in it); elsewhere the browser's own video pop-out.
// ============================================================================
let pipWin = null;
const canPopOut = () => !!(self.documentPictureInPicture || document.pictureInPictureEnabled);
const popOutOpen = () => !!pipWin || !!document.pictureInPictureElement;

const PIP_CSS = `
  * { box-sizing: border-box; margin: 0; }
  html, body { height: 100%; background: #0b0b0e; color: #fff; overflow: hidden; font: 500 13px/1.3 system-ui, sans-serif; }
  body { display: grid; place-items: center; user-select: none; }
  video { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: contain; transform: scaleX(1); background: #080e19; }
  .who { position: fixed; left: 10px; top: 8px; z-index: 2; padding: 3px 9px; border-radius: 99px; background: rgba(0, 0, 0, .45); backdrop-filter: blur(10px); font-weight: 600; }
  .off { display: grid; justify-items: center; gap: 8px; color: rgba(255, 255, 255, .8); }
  .avatar { --s: 72px; width: var(--s); height: var(--s); border-radius: 50%; overflow: hidden; display: grid; place-items: center; background: linear-gradient(135deg, var(--g1), var(--g2)); font-weight: 700; }
  .avatar img { width: 100%; height: 100%; object-fit: cover; }
  .avatar .pres { display: none; }
  .bar { position: fixed; left: 50%; bottom: 10px; translate: -50% 0; z-index: 2; display: flex; gap: 8px; padding: 6px 8px; border-radius: 99px;
    background: rgba(30, 30, 36, .6); backdrop-filter: blur(14px); opacity: 0; transition: opacity .25s ease, translate .25s ease; }
  body:hover .bar, body.show .bar { opacity: 1; }
  button { width: 36px; height: 36px; border-radius: 50%; border: 0; display: grid; place-items: center; color: #fff; background: rgba(255, 255, 255, .18); cursor: pointer; transition: background .15s, transform .1s; }
  button:hover { background: rgba(255, 255, 255, .3); }
  button:active { transform: scale(.92); }
  button.on { background: #fff; color: #111; }
  button.end { background: #ff3b30; }
  button svg { width: 18px; height: 18px; }
  .christmas { background: #07162b; }
  .christmas video { inset: 8px; width: calc(100% - 16px); height: calc(100% - 16px); }
  .christmas::after { content: ''; position: fixed; inset: 0; pointer-events: none; background: var(--strand) center top -30px / 210px 70px repeat-x, var(--strand) center bottom -30px / 210px 70px repeat-x; }
  .christmas .bar { background: #0c1d36ee; border: 1px solid #ffffff36; }
  .christmas button.end { background: #be1840; }
  .support-tip { position: fixed; top: 38px; left: 8px; right: 8px; padding: 8px; width: calc(100% - 16px); height: auto; border-radius: 12px; font: 600 12px/1.35 system-ui; background: #101520ef; }
  .support-tip[hidden] { display: none; }
  .flag { position: fixed; right: 10px; top: 8px; z-index: 2; padding: 3px 9px; border-radius: 99px; background: rgba(0, 0, 0, .45); }
  .live { position: fixed; right: 10px; top: 8px; z-index: 2; padding: 3px 9px; border-radius: 99px; background: rgba(52, 199, 89, .85); font-weight: 600; }
`;

async function popOut() {
  if (!call) return;
  if (pipWin) return closePopOut();
  if (document.pictureInPictureElement) return document.exitPictureInPicture().catch(() => {});
  if (self.documentPictureInPicture) {
    try {
      const w = await documentPictureInPicture.requestWindow({ width: 336, height: 210 });
      setupPopOut(w);
      return;
    } catch { /* fall back to the plain video pop-out */ }
  }
  const v = $('#callRemote');
  try {
    if (!call.peerCam || !v?.srcObject) throw new Error('no video');
    await v.requestPictureInPicture();
    v.addEventListener('leavepictureinpicture', () => renderControls(), { once: true });
    renderControls();
  } catch {
    ctx.toast(call.peerCam ? "This browser can't pop out the call" : 'Their camera is off, so there is nothing to pop out yet');
  }
}

function setupPopOut(w) {
  pipWin = w;
  const d = w.document;
  const st = d.createElement('style');
  st.textContent = PIP_CSS;
  d.head.append(st);
  if (document.documentElement.dataset.appTheme === 'christmas') {
    d.body.classList.add('christmas');
    d.body.style.setProperty('--strand', getComputedStyle($('.camera-lights')).getPropertyValue('--strand'));
  }
  d.title = 'Bubbles call';
  d.body.innerHTML = '<video autoplay playsinline muted></video><div class="off" hidden></div><span class="who"></span><span class="live" hidden></span><button class="support-tip" data-pip="back" hidden></button><div class="bar"></div>';
  d.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pip]');
    if (!b || !call) return;
    ({ mic: toggleMic, share: () => (call.screen ? stopShare() : startShare()), back: () => { self.focus(); closePopOut(); }, end: () => hangUp(call.answered ? 'ended' : 'missed') })[b.dataset.pip]?.();
  });
  // Show the buttons briefly when it opens so you know they're there.
  d.body.classList.add('show');
  setTimeout(() => d.body.classList.remove('show'), 2500);
  w.addEventListener('pagehide', () => { if (pipWin === w) { pipWin = null; renderControls(); } });
  renderPopOut();
  renderControls();
}

function closePopOut() {
  const w = pipWin;
  pipWin = null;
  try { w?.close(); } catch { /* already closed */ }
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  renderControls();
}

function renderPopOut() {
  if (!pipWin || !call) return;
  const d = pipWin.document;
  const u = ctx.user(call.peer);
  const v = $('video', d);
  const cam = call.remote.getVideoTracks()[0];
  const showCam = !!cam && call.peerCam;
  if (showCam && v.srcObject?.getVideoTracks()[0] !== cam) { v.srcObject = new MediaStream([cam]); v.play().catch(() => {}); }
  v.hidden = !showCam;
  const off = $('.off', d);
  off.hidden = showCam;
  if (!showCam) off.innerHTML = `${avatar(u, 72)}<span>${call.status === 'active' ? 'Camera off' : 'Connecting…'}</span>`;
  $('.who', d).textContent = `${u.displayName || 'Call'}${call.peerMic ? '' : ' · muted'}`;
  const live = $('.live', d);
  live.hidden = !call.screen;
  live.textContent = call.peerSeen ? '● Sharing · they see it' : '● Sharing';
  const tip = $('.support-tip', d);
  const support = call.support?.session.current;
  tip.hidden = !support;
  if (support) tip.textContent = {
    incoming: 'Remote control invitation · Review in call',
    waiting: 'Waiting for a reply · Return to call',
    ready: 'Remote Desktop ready · Finish setup in call',
    opened: support.host ? 'Get support → Generate Code. Verify their email before sharing. Use Stop Sharing in Google to end access.' : 'Give support → Enter code → Connect. Disconnect in Google to end access.',
  }[support.step];
  $('.bar', d).innerHTML = `
    <button class="${call.micOn ? '' : 'on'}" data-pip="mic" title="${call.micOn ? 'Mute' : 'Unmute'}">${call.micOn ? callIcon('mic', I.mic) : I.micOff}</button>
    ${canShare() ? `<button class="${call.screen ? 'on' : ''}" data-pip="share" title="${call.screen ? 'Stop sharing' : 'Share your screen'}">${SCREEN_ICON}</button>` : ''}
    <button data-pip="back" title="Back to the call">${POP_ICON}</button>
    <button class="end" data-pip="end" title="End call">${I.phoneOff}</button>`;
}

const POP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/></svg>';

// Local dev server only (never in the live app): lets a test page play the person watching a
// shared screen, using the real call code, without calling anyone.
if (import.meta.env?.DEV) {
  self.__callTest = {
    async viewer(local, fakeCtx, role = 'callee') {
      ctx = ctx || fakeCtx;
      call = newCall({ id: 'test', chatId: 'test', peer: 'test-peer', role });
      call.local = local;
      await setupPeer();
      const dc = role === 'caller' ? call.pc.createDataChannel('captions') : {};
      if (role === 'caller') call.dc = dc;
      wireChannel(dc);
      return { pc: call.pc, msg: (m) => { call.dc ||= dc; call.dc.onmessage({ data: JSON.stringify(m) }); }, openLanes, live: () => { call.status = 'active'; call.startedAt = Date.now(); call.answered = true; renderCall(); }, call: () => call, end: () => hangUp('ended', true) };
    },
    fastStart,
  };
}
