import { roomEndpoint } from './rules'

// Both transports carry the latest cumulative snapshot. Separate revision numbers prevent
// a delayed mailbox reply from rolling the game back after the data channel has opened.
type Route = 'waiting' | 'relay' | 'direct'
type Wire = { n: number; d: string; s?: string }
type Identity = { code: string; side: 0 | 1; token: string }
type Reply = { peer: 'waiting' | 'here' | 'left'; seq: number; data: string }
class RoomError extends Error {}
const utf8 = new TextEncoder()
const now = () => performance.now()

async function post<T>(request: object, timeout: number): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), timeout)
  try {
    const response = await fetch(roomEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: abort.signal,
      cache: 'no-store',
      redirect: 'error',
    })
    if (!response.ok) {
      if (response.status < 500 && ![408, 429].includes(response.status)) {
        const detail = await response.json().catch(() => null)
        throw new RoomError(detail?.error || '房间已失效，请重新创建')
      }
      throw new Error('retry')
    }
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

export class Link {
  code = ''
  side: 0 | 1 = 0
  route: Route = 'waiting'
  ping = 0

  private id?: Identity
  private joining = false
  private closed = false
  private requestSeq = 0
  private responseSeq = 0
  private remoteSeq = -1
  private rev = 0
  private recv = 0
  private data = ''
  private heartbeat = 0
  private otherSeen = 0
  private lastChange = -Infinity
  private lastPoll = -Infinity
  private nextPoll = Infinity
  private retryAfter = 0
  private pending = 0
  private relayPing = 0
  private pollId = 0
  private beatId = 0
  private rtc?: RTCPeerConnection
  private dc?: RTCDataChannel
  private applying = false
  private candidates = new Set<string>()
  private directSeen = -Infinity
  private lastPong = -Infinity
  private sentPing = -Infinity
  private priorPing = -Infinity
  private dirty = false

  constructor(
    private onData: (data: string) => void,
    private onError: (msg: string) => void,
  ) {}

  async connect(code?: string) {
    if (this.joining || this.closed) throw new Error('请重新进入房间')
    this.joining = true
    try {
      const room = await post<Identity>(
        code ? { a: 'join', code: code.trim().toUpperCase() } : { a: 'create' },
        10000,
      )
      if (!room?.code || !room.token || (room.side !== 0 && room.side !== 1)) throw new Error()
      this.id = { code: room.code, side: room.side, token: room.token }
      if (this.closed) {
        this.leave()
        throw new RoomError('已取消连接')
      }
      this.side = room.side
      this.code = room.code
      this.heartbeat = this.otherSeen = now()
      this.schedule()
      this.beatId = window.setInterval(() => this.beat(), 100)
    } catch (e) {
      this.joining = false
      if (e instanceof RoomError) throw e
      throw new Error('无法连接对战服务器，请检查网络后重试')
    }
  }

  send(data: string) {
    if (this.closed || (this.rev && this.data === data)) return
    if (utf8.encode(data).length > 8192) return this.fail('对战数据过大，请重新开局')
    this.data = data
    this.rev++
    this.lastChange = now()
    this.flush()
    if (this.route === 'relay') this.schedule()
  }

  close() {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.pollId)
    clearInterval(this.beatId)
    this.stopRtc()
    this.leave()
  }

  private leave() {
    if (!this.id) return
    const body = JSON.stringify({ ...this.id, a: 'leave' })
    this.id = undefined
    void fetch(roomEndpoint, {
      method: 'POST',
      body,
      keepalive: true,
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => {})
  }

  private fail(reason: string) {
    if (this.closed) return
    this.close()
    this.onError(reason)
  }

  private accept(n: number, data: string) {
    if (
      this.closed ||
      !Number.isSafeInteger(n) ||
      n <= this.recv ||
      typeof data !== 'string' ||
      utf8.encode(data).length > 8192
    )
      return
    this.recv = n
    this.onData(data)
  }

  // The mailbox limit applies to UTF-8 bytes, including JSON escaping. When needed, keep
  // the game snapshot and omit oversized ICE candidate lists. Direct play is optional.
  private snapshot() {
    const data = { n: this.rev, d: btoa(String.fromCharCode(...utf8.encode(this.data))) }
    const s = this.rtc?.localDescription?.sdp
    if (s && this.dc?.readyState !== 'open') {
      const both = JSON.stringify({ ...data, s })
      if (utf8.encode(both).length <= 14000) return both
    }
    return JSON.stringify(data)
  }

  // The server conditionally writes only higher request sequence numbers.
  // Space starts by at least 75 ms, but let one newer snapshot overtake a
  // late one during gameplay. Never build a backlog of waiting requests.
  private schedule() {
    if (this.closed || !this.id) return
    const t = now()
    const active = this.route === 'relay' && t - this.lastChange < 350
    // On slower links stagger the two slots by half a round trip. Otherwise
    // requests arrive in close pairs followed by a long gap on every cycle.
    const spacing = Math.max(75, Math.min(200, Math.ceil(this.relayPing / 2)))
    const period = this.route === 'direct' ? 2000 : this.route === 'waiting' ? 950 : active ? spacing : 220
    const due =
      this.pending >= (active ? 2 : 1) ? Infinity : Math.max(this.lastPoll + period, this.retryAfter)
    if (due === this.nextPoll) return
    clearTimeout(this.pollId)
    this.nextPoll = due
    if (due !== Infinity) {
      this.pollId = window.setTimeout(
        () => {
          this.nextPoll = Infinity
          void this.poll()
        },
        Math.max(0, Math.ceil(due - t)),
      )
    }
  }

  private async poll() {
    if (this.closed || !this.id) return
    const start = (this.lastPoll = now())
    const seq = ++this.requestSeq
    this.pending++
    this.schedule()
    try {
      const reply = await post<Reply>({ ...this.id, a: 'sync', seq, data: this.snapshot() }, 3800)
      if (this.closed) return
      if (reply.peer === 'left') return this.fail('对手已离开房间')
      this.heartbeat = now()
      // The newest *local* response controls RTT and retry timing. Process
      // the peer's independent sequence even in an older local response.
      if (seq > this.responseSeq) {
        this.responseSeq = seq
        this.retryAfter = 0
        this.relayPing = Math.round(this.heartbeat - start)
        if (this.route !== 'direct') this.ping = this.relayPing
      }
      if (reply.peer === 'here') {
        if (this.route === 'waiting') {
          this.route = 'relay'
          this.otherSeen = this.heartbeat
          void this.startRtc()
        }
        if (reply.seq > this.remoteSeq) {
          this.remoteSeq = reply.seq
          this.otherSeen = this.heartbeat
          if (reply.data) {
            const packet: Wire = JSON.parse(reply.data)
            if (typeof packet.s === 'string') void this.applySdp(packet.s)
            if (typeof packet.d === 'string' && packet.n > this.recv) {
              const bytes = Uint8Array.from(atob(packet.d), (s) => s.charCodeAt(0))
              this.accept(packet.n, new TextDecoder().decode(bytes))
            }
          }
        }
      }
    } catch (e) {
      if (this.closed) return
      if (e instanceof RoomError) return this.fail(e.message)
      if (e instanceof SyntaxError || (e instanceof DOMException && e.name === 'InvalidCharacterError'))
        return this.fail('房间数据无效，请重新进入')
      if (seq > this.responseSeq) {
        this.responseSeq = seq
        this.retryAfter = now() + 420
      }
    } finally {
      this.pending--
      this.schedule()
    }
  }

  private fallback() {
    if (this.route !== 'direct') return
    this.route = 'relay'
    this.ping = this.relayPing
    this.lastChange = now()
    this.schedule()
  }

  private beat() {
    const t = now()
    if (this.closed) return
    if (t - Math.max(this.heartbeat, this.directSeen) > 22000)
      return this.fail('与对战服务器的连接中断，请重新进入')
    if (this.route !== 'waiting' && t - Math.max(this.otherSeen, this.directSeen) > 28000)
      return this.fail('对手连接超时')
    // A silent or one-way channel must wake up the relay before the
    // two-second background heartbeat. A valid pong can restore RTC later.
    if (
      this.route === 'direct' &&
      (t - this.directSeen > Math.max(350, 3 * this.ping) || t - this.lastPong > 950)
    )
      this.fallback()
    if (this.dc?.readyState !== 'open' || t - this.sentPing < 200) return
    this.priorPing = this.sentPing
    this.sentPing = t
    this.write('?' + t)
  }

  private async startRtc() {
    if (typeof RTCPeerConnection === 'undefined') return
    try {
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
      const rtc = (this.rtc = new RTCPeerConnection({
        iceServers: local ? [] : [{ urls: 'stun:stun.l.google.com:19302' }],
      }))
      rtc.onconnectionstatechange = () => {
        if (rtc.connectionState === 'disconnected') this.fallback()
        if (rtc.connectionState === 'failed') this.stopRtc()
      }
      if (this.side === 0) {
        // Each snapshot includes every unacknowledged input. Deliver newer
        // snapshots without blocking behind a retransmission; accept() drops
        // stale revisions. Reliable delivery still covers the final vote.
        this.channel(rtc.createDataChannel('game', { ordered: false }))
        await rtc.setLocalDescription(await rtc.createOffer())
      } else {
        rtc.ondatachannel = (e) => this.channel(e.channel)
      }
    } catch {
      this.stopRtc()
    }
  }

  // localDescription accumulates ICE candidates. Send it beside subsequent snapshots
  // and trickle only newly discovered candidates into the existing single data stream.
  private async applySdp(s: string) {
    const rtc = this.rtc
    if (
      !rtc ||
      this.applying ||
      s.length > 13000 ||
      !/^m=application /m.test(s) ||
      /^m=(?!application )/m.test(s)
    )
      return
    this.applying = true
    try {
      const first = !rtc.remoteDescription
      if (first) {
        await rtc.setRemoteDescription({ type: this.side === 0 ? 'answer' : 'offer', sdp: s })
        if (this.side === 1) await rtc.setLocalDescription(await rtc.createAnswer())
      }
      for (const row of s.split(/\r?\n/)) {
        if (!row.startsWith('a=candidate:') || this.candidates.has(row) || this.candidates.size >= 48)
          continue
        this.candidates.add(row)
        if (!first) await rtc.addIceCandidate({ candidate: row.slice(2), sdpMLineIndex: 0 }).catch(() => {})
      }
    } catch {
      this.stopRtc()
    } finally {
      this.applying = false
    }
  }

  private channel(dc: RTCDataChannel) {
    if (this.closed || this.dc || dc.label !== 'game') {
      dc.close()
      return
    }
    this.dc = dc
    dc.bufferedAmountLowThreshold = 4096
    dc.onclose = dc.onerror = () => this.stopRtc()
    dc.onopen = () => {
      this.flush()
      this.beat()
    }
    dc.onbufferedamountlow = () => {
      if (this.dirty) this.flush()
    }
    dc.onmessage = ({ data }) => {
      if (this.closed || this.dc !== dc || typeof data !== 'string' || data.length > 8300) return
      if (data.startsWith('?')) {
        if (data.length < 40) this.write('!' + data.slice(1))
        return
      }
      if (data.startsWith('!')) {
        const sent = Number(data.slice(1))
        if (
          !Number.isFinite(sent) ||
          (sent !== this.sentPing && sent !== this.priorPing) ||
          sent <= this.lastPong ||
          now() - sent > 500
        )
          return
        this.lastPong = sent
        this.ping = Math.round(now() - sent)
        if (this.route !== 'direct') {
          this.route = 'direct'
          this.schedule()
          this.flush()
        }
      } else {
        const i = data.indexOf(':')
        if (i < 1 || i > 16) return
        this.accept(Number(data.slice(0, i)), data.slice(i + 1))
      }
      if (this.closed) return
      this.directSeen = now()
    }
  }

  private write(message: string) {
    if (this.dc?.readyState !== 'open') return
    try {
      this.dc.send(message)
    } catch {
      this.stopRtc()
    }
  }

  private flush() {
    if (!this.dc || !this.rev) return
    this.dirty = this.dc.bufferedAmount > 12288
    if (this.dirty) return
    this.write(this.rev + ':' + this.data)
  }

  private stopRtc() {
    const dc = this.dc,
      rtc = this.rtc
    this.rtc = this.dc = undefined
    this.fallback()
    dc?.close()
    rtc?.close()
  }
}
