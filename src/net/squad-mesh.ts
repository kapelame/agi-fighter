// The room service remains authoritative for seat membership. Each peer is
// bound to one occupant, never to a seat number supplied in a game packet.
const utf8 = new TextEncoder()
const now = () => performance.now()

class Peer {
  private rtc?: RTCPeerConnection
  private dc?: RTCDataChannel
  private readonly created = now()
  private readonly candidates = new Set<string>()
  private applying = false
  private pending = ''
  private sent = -Infinity
  private previous = -Infinity
  private pong = -Infinity
  ping = 0

  constructor(
    readonly id: string,
    private offer: boolean,
    private deliver: (raw: string) => void,
  ) {
    void this.start()
  }

  private async start() {
    try {
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
      const rtc = (this.rtc = new RTCPeerConnection({
        iceServers: local ? [] : [{ urls: 'stun:stun.l.google.com:19302' }],
      }))
      rtc.onconnectionstatechange = () => {
        if (rtc.connectionState === 'failed') this.close()
      }
      // Exactly one offer per pair. Every game packet contains cumulative
      // input, so losing a packet must not block a newer one behind it.
      if (this.offer) {
        this.attach(rtc.createDataChannel('squad', { ordered: false, maxRetransmits: 0 }))
        await rtc.setLocalDescription(await rtc.createOffer())
      } else rtc.ondatachannel = (e) => this.attach(e.channel)
    } catch {
      this.close()
    }
  }

  get sdp() {
    if (this.dc?.readyState !== 'open') return this.rtc?.localDescription?.sdp
  }

  async apply(sdp: unknown) {
    const rtc = this.rtc
    if (
      !rtc ||
      this.applying ||
      this.dc?.readyState === 'open' ||
      typeof sdp !== 'string' ||
      sdp.length > 14000 ||
      !/^m=application /m.test(sdp) ||
      (sdp.match(/^m=/gm) ?? []).length !== 1
    )
      return
    this.applying = true
    try {
      const first = !rtc.remoteDescription
      if (first) {
        await rtc.setRemoteDescription({ type: this.offer ? 'answer' : 'offer', sdp })
        if (!this.offer) await rtc.setLocalDescription(await rtc.createAnswer())
      }
      // The first description may precede ICE gathering. Subsequent room
      // snapshots carry later candidates without renegotiating the session.
      for (const line of sdp.split(/\r?\n/)) {
        if (!line.startsWith('a=candidate:') || this.candidates.has(line) || this.candidates.size >= 48)
          continue
        this.candidates.add(line)
        if (!first) await rtc.addIceCandidate({ candidate: line.slice(2), sdpMLineIndex: 0 }).catch(() => {})
      }
    } catch {
      this.close()
    } finally {
      this.applying = false
    }
  }

  get direct() {
    return (
      this.dc?.readyState === 'open' &&
      this.rtc?.connectionState === 'connected' &&
      now() - this.pong < Math.max(500, this.ping * 3)
    )
  }

  private attach(dc: RTCDataChannel) {
    if (!this.rtc || this.dc || dc.label !== 'squad') return dc.close()
    this.dc = dc
    dc.bufferedAmountLowThreshold = 4096
    dc.onclose = dc.onerror = () => this.close()
    dc.onbufferedamountlow = () => this.flush()
    dc.onopen = () => {
      this.flush()
      this.beat()
    }
    dc.onmessage = ({ data }) => {
      if (this.dc !== dc || typeof data !== 'string' || data.length > 16001) return
      if (data[0] === 'D') this.deliver(data.slice(1))
      else if (data[0] === '?' && data.length < 32) this.write('!' + data.slice(1))
      else if (data[0] === '!' && data.length < 32) {
        const t = Number(data.slice(1))
        if ((t !== this.sent && t !== this.previous) || t <= this.pong || now() - t > 450) return
        this.pong = t
        this.ping = Math.round(now() - t)
      }
    }
  }

  beat() {
    const t = now()
    if (!this.rtc) return
    if (this.dc?.readyState !== 'open') {
      if (t - this.created > 18000) this.close()
      return
    }
    if (t - this.sent < 145) return
    this.previous = this.sent
    this.sent = t
    this.write('?' + t)
  }

  private write(data: string) {
    try {
      this.dc?.send(data)
    } catch {
      this.close()
    }
  }

  send(raw: string) {
    if (!this.rtc) return
    this.pending = raw
    this.flush()
  }

  private flush() {
    if (!this.pending || this.dc?.readyState !== 'open' || this.dc.bufferedAmount > 12288) return
    this.write('D' + this.pending)
    this.pending = ''
  }

  close() {
    const { rtc, dc } = this
    this.rtc = this.dc = undefined
    this.pending = ''
    dc?.close()
    rtc?.close()
  }
}

export class SquadMesh {
  private readonly links = new Map<number, Peer>()
  private own: string | null = null
  private cursor = 0
  private timer: number
  private closed = false

  constructor(
    private seat: number,
    private onMessage: (seat: number, raw: string) => void,
  ) {
    this.timer = window.setInterval(() => {
      for (const peer of this.links.values()) peer.beat()
    }, 175)
  }

  peers(ids: (string | null)[]) {
    if (this.closed || typeof RTCPeerConnection === 'undefined') return
    const own = ids[this.seat]
    for (const [i, peer] of this.links) {
      if (peer.id === ids[i] && own === this.own) continue
      peer.close()
      this.links.delete(i)
    }
    this.own = own
    if (!own) return
    for (let i = 0; i < 4; i++) {
      const id = ids[i]
      if (!id || i === this.seat || this.links.has(i)) continue
      this.links.set(i, new Peer(id, this.seat < i, (raw) => this.onMessage(i, raw)))
    }
  }

  // Never displace game input for signaling. Rotate priority if a large
  // cumulative snapshot leaves space for fewer than three descriptions.
  signal(limit: number): unknown {
    const rows: [string, string, string][] = []
    for (let j = 0; j < 4; j++) {
      const peer = this.links.get((j + this.cursor) % 4)
      const sdp = peer?.sdp
      if (!sdp || !peer || !this.own) continue
      rows.push([this.own, peer.id, sdp])
      if (utf8.encode(JSON.stringify(rows)).length > limit) rows.pop()
    }
    this.cursor = (this.cursor + 1) % 4
    return rows.length ? rows : undefined
  }

  receive(seat: number, signal: unknown) {
    const peer = this.links.get(seat)
    if (!peer || !Array.isArray(signal) || signal.length > 3) return
    for (const row of signal) {
      if (Array.isArray(row) && row[0] === peer.id && row[1] === this.own) {
        void peer.apply(row[2])
        break
      }
    }
  }

  send(raw: string) {
    for (const peer of this.links.values()) peer.send(raw)
  }

  get direct() {
    for (const peer of this.links.values()) if (!peer.direct) return false
    return this.links.size > 0
  }

  get ping() {
    let value = 0
    for (const peer of this.links.values()) value = Math.max(value, peer.ping)
    return value
  }

  close() {
    this.closed = true
    clearInterval(this.timer)
    for (const peer of this.links.values()) peer.close()
    this.links.clear()
  }
}
