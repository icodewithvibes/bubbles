// These are ceilings. Congestion control still decides how many bits to send.
export const profiles = {
  sharp: { name: 'Sharp', width: 2560, height: 1440, fps: 60, bitrate: 22e6, hint: 'detail' },
  text: { name: 'Text', width: 3840, height: 2160, fps: 30, bitrate: 26e6, hint: 'text' },
  motion: { name: 'Motion', width: 1920, height: 1080, fps: 60, bitrate: 16e6, hint: 'motion' },
  saver: { name: 'Saver', width: 1280, height: 720, fps: 30, bitrate: 3e6, hint: 'detail' },
}

export function shareVideo({ fps, width, height }) {
  return { frameRate: { ideal: fps, max: fps }, width: { ideal: width, max: width }, height: { ideal: height, max: height } }
}

// Apply the high ceiling only to the dedicated screen transceiver. Payload
// numbers can repeat between media sections. Leave audio, repair codecs,
// the camera and existing application-specific hints untouched.
export function fastStart(sdp) {
  let video = 0
  return sdp.split(/(?=^m=)/m).map((section) => {
    if (!section.startsWith('m=video ') || ++video !== 2 || section.startsWith('m=video 0 ')) return section
    const hint = 'x-google-start-bitrate=8000;x-google-max-bitrate=26000'
    const lines = section.split('\r\n')
    const ids = new Set(lines.map(l => l.match(/^a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\//i)?.[1]).filter(Boolean))
    const fmtp = new Set(lines.map(l => l.match(/^a=fmtp:(\d+) /)?.[1]).filter(Boolean))
    return lines.flatMap(line => {
      const pt = line.match(/^a=(rtpmap|fmtp):(\d+) /)
      if (!pt || !ids.has(pt[2])) return [line]
      if (pt[1] === 'fmtp') return [/x-google-.*bitrate/.test(line) ? line : line + ';' + hint]
      return fmtp.has(pt[2]) ? [line] : [line, 'a=fmtp:' + pt[2] + ' ' + hint]
    }).join('\r\n')
  }).join('')
}
