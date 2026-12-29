import type { Battle } from '../engine/battle'
import { SquadMesh } from './squad-mesh'
import { roomEndpoint, rulesVersion } from './rules'
import { SquadSync } from './squad-sync'
import { SquadUI } from './squad-ui'

type Hooks = {
  play: (name: string) => void
  home: () => void
  run: (b: Battle, stage: number) => void
  done: () => void
}
type Identity = { code: string; side: number; token: string }
type Reply = {
  revision: number
  locked: boolean
  seats: ({ id: string; seq: number; data: string } | null)[]
}
type Packet = {
  v: typeof rulesVersion
  game: number
  pick: number
  ready: boolean
  stage: number
  cpu: number[]
  lineup?: number[]
  input: string
  vote: number
  signal?: unknown
}
const seats = [0, 1, 2, 3]
const now = () => performance.now()
const valid = (n: unknown, max: number) => Number.isSafeInteger(n) && Number(n) >= 0 && Number(n) <= max
const roster = (a: unknown) => Array.isArray(a) && a.length === 4 && a.every((n) => valid(n, 8))
function read(data: string): Packet | undefined {
  if (!data) return
  try {
    const p = JSON.parse(data)
    if (
      p?.v === rulesVersion && valid(p.game, 1e7) && valid(p.pick, 8) && valid(p.stage, 2) &&
      typeof p.ready === 'boolean' && roster(p.cpu) && (!p.lineup || roster(p.lineup)) &&
      typeof p.input === 'string' && p.input.length <= 2048 && valid(p.vote, 2)
    ) return p
  } catch {}
  throw new RoomError('组队数据无效，请全员刷新游戏后重新建房')
}

class RoomError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message)
  }
}

async function post<T>(body: object, timeout = 4000): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(roomEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal, cache: 'no-store', redirect: 'error',
    })
    if (response.ok) return (await response.json()) as T
    if (response.status >= 500 || [408, 429].includes(response.status)) throw new Error()
    const detail = await response.json().catch(() => null)
    throw new RoomError(detail?.error || '房间已失效，请重新建房', response.status)
  } finally {
    clearTimeout(timer)
  }
}

function release(id: Identity) {
  void fetch(roomEndpoint, {
    method: 'POST', body: JSON.stringify({ ...id, a: 'teamLeave' }),
    keepalive: true, redirect: 'error', headers: { 'Content-Type': 'application/json' },
  }).catch(() => {})
}

// Only membership and round transitions go through the authoritative room.
// Inputs also travel directly, without waiting for a lobby refresh.
class Session {
  sync?: SquadSync
  private mesh: SquadMesh
  private me: Packet
  private peers: (Packet | undefined)[] = []
  private ids: (string | null)[] = [null, null, null, null]
  private target: number
  private lock?: { lock: number; lockIds?: (string | null)[] }
  private running = 0
  private ended = false
  private closed = false
  private timer = 0
  private revision = -1
  private seq = 0
  private pending = 0
  private rtt = 0
  private last = -Infinity
  private heartbeat = now()
  private retry = 0
  private changed = true
  private message = ''
  private received = [0, 0, 0, 0]

  constructor(
    private id: Identity,
    private ui: SquadUI,
    private hooks: Hooks,
    private fail: (reason: string) => void,
  ) {
    this.target = id.side
    this.ids[id.side] = 'self'
    const cpu = [0, 1, 3, 8]
    this.me = { v: rulesVersion, game: 1, pick: cpu[id.side], ready: false, stage: 0, cpu, input: '', vote: 0 }
    this.mesh = new SquadMesh(id.side, (seat, raw) => {
      if (!this.sync || this.closed || this.running !== this.me.game) return
      try {
        const data = JSON.parse(raw)
        if (data?.game === this.me.game && typeof data.input === 'string' && data.input) {
          this.received[seat] = now()
          this.sync.receive(seat, data.input)
        }
      } catch {}
    })
    this.draw()
    this.timer = window.setInterval(() => this.pump(), 25)
    this.pump()
  }

  get seat() { return this.id.side }
  get direct() { return this.mesh.direct }
  get ping() { return this.direct ? this.mesh.ping : this.rtt }
  get voteText() {
    if (!this.ended) return ''
    const votes = this.votes()
    const n = votes.filter(Boolean).length
    if (!n) return ''
    return (votes.includes(2) ? '重选角色' : '再来一局') + '  ' + n + '/' + votes.length + ' 人已确认'
  }

  close() {
    if (this.closed) return
    this.closed = true
    clearInterval(this.timer)
    this.mesh.close()
    release(this.id)
  }

  private slots() {
    const host = this.seat ? this.peers[0] : this.me
    return seats.map((i) => {
      const p = i === this.seat ? this.me : this.peers[i]
      return {
        human: !!this.ids[i],
        pick: p?.pick ?? host?.cpu[i] ?? this.me.cpu[i],
        ready: p?.game === this.me.game && p.ready,
      }
    })
  }

  private canStart() {
    const guests = this.slots().slice(1).filter((s) => s.human)
    return guests.length > 0 && guests.every((s) => s.ready)
  }

  private draw() {
    if (this.closed || this.sync) return
    if (this.ids[this.target]) this.target = this.seat
    this.ui.room({
      code: this.id.code, seat: this.seat, slots: this.slots(), target: this.target,
      stage: this.seat ? this.peers[0]?.stage ?? 0 : this.me.stage,
      canStart: this.canStart(), busy: !!this.lock || (this.seat !== 0 && !this.peers[0]),
      message: this.message,
    })
  }

  edit(action: 'pick' | 'slot' | 'stage' | 'start', n = 0) {
    if (this.closed || this.sync || this.lock) return
    if (this.me.ready && action !== 'start') return
    this.message = ''
    if (action === 'pick') {
      if (this.target === this.seat) this.me.pick = n
      else if (!this.seat && !this.ids[this.target]) this.me.cpu[this.target] = n
    } else if (action === 'slot') {
      if (!this.seat && !this.ids[n]) this.target = n
      else this.target = this.seat
    } else if (action === 'stage') {
      if (!this.seat) this.me.stage = n
    } else if (this.seat) {
      this.me.ready = !this.me.ready
    } else {
      if (!this.canStart()) return
      this.me.lineup = this.slots().map((s) => s.pick)
      const lock = seats.reduce((m, i) => this.ids[i] ? m | (1 << i) : m, 0)
      this.lock = { lock, lockIds: this.ids.slice() }
    }
    this.changed = true
    this.hooks.play(action === 'start' ? 'confirm' : 'select')
    this.draw()
    this.pump()
  }

  vote(reselect: boolean) {
    if (!this.ended || this.me.vote) return
    this.me.vote = reselect ? 2 : 1
    this.changed = true
    this.pump()
  }

  private votes() {
    return seats.filter((i) => this.ids[i]).map((i) => {
      const p = i === this.seat ? this.me : this.peers[i]
      return p?.game === this.me.game ? p.vote : 0
    })
  }

  private next(game: number) {
    this.me.game = game
    this.me.ready = false
    this.me.vote = 0
    this.me.input = ''
    this.changed = true
  }

  private begin(host: Packet) {
    const game = host.game
    this.running = game
    this.next(game)
    this.ended = false
    this.ui.close()
    this.received.fill(now())
    const humans = this.ids.map(Boolean)
    this.sync = new SquadSync({
      seat: this.seat, game, ids: host.lineup!, humans, stage: host.stage,
    }, {
      play: this.hooks.play,
      run: () => {}, // expose the new sync object before main wires its controls
      send: (input) => {
        this.me.input = input
        this.mesh.send(JSON.stringify({ game, input }))
      },
      done: () => {
        this.ended = this.changed = true
        this.ui.close()
        this.hooks.done()
      },
      error: this.fail,
    })
    this.hooks.run(this.sync.battle, host.stage)
  }

  private accept(reply: Reply) {
    if (reply.revision <= this.revision) return
    this.revision = reply.revision
    this.ids = reply.seats.map((s) => s?.id ?? null)
    this.mesh.peers(this.ids)
    this.peers = reply.seats.map((s, i) => {
      if (s && i !== this.seat) {
        const p = read(s.data)
        if (p?.signal) this.mesh.receive(i, p.signal)
        return p
      }
    })
    const host = this.seat ? this.peers[0] : this.me
    if (host && host.game > this.me.game) this.next(host.game)
    if (!reply.locked) {
      if (this.sync) {
        this.sync = undefined
        this.ended = false
        this.target = this.seat
        this.hooks.home()
      }
      this.draw()
      return
    }
    if (!host?.lineup) throw new RoomError('组队阵容无效，请重新建房')
    if (!this.sync || host.game !== this.running) this.begin(host)
    for (const i of seats) {
      const p = this.peers[i]
      if (p?.input && p.game === this.me.game) this.sync?.receive(i, p.input)
      if (this.closed) return
    }
    if (this.seat || !this.ended || this.lock || this.pending > 1) return
    const votes = this.votes()
    if (votes.every(Boolean)) {
      this.next(this.me.game + 1)
      if (votes.includes(2)) {
        this.me.lineup = undefined
        this.lock = { lock: 0 }
      }
    }
  }

  private pump() {
    if (this.closed) return
    const t = now()
    if (t - this.heartbeat > 22000) return this.fail('与组队服务器的连接中断，请重新建房')
    // At most two requests on slow relay links. Direct play still sends a
    // heartbeat and a cumulative input window so a dropped channel can recover.
    const playing = !!this.sync && !this.ended
    const direct = this.direct && seats.every((i) =>
      i === this.seat || !this.ids[i] || t - this.received[i] < 275)
    const relay = playing && !direct
    const interval = this.changed ? 0 : relay ? Math.max(75, Math.min(180, this.rtt / 2)) :
      playing ? 1000 : 290
    if (this.pending >= (relay ? 2 : 1) || t - this.last < interval || t < this.retry) return
    this.last = t
    this.changed = false
    void this.poll()
  }

  private async poll() {
    const start = now(), seq = ++this.seq, lock = this.lock
    this.pending++
    try {
      const room = JSON.stringify(this.me)
      const signal = this.mesh.signal(14000 - new TextEncoder().encode(room).length)
      const data = signal ? JSON.stringify({ ...this.me, signal }) : room
      const reply = await post<Reply>({ ...this.id, a: 'teamSync', seq, data, ...lock })
      if (this.closed) return
      this.heartbeat = now()
      this.rtt = Math.round(this.heartbeat - start)
      this.retry = 0
      if (lock) this.lock = undefined
      this.accept(reply)
    } catch (e) {
      if (this.closed) return
      if (e instanceof RoomError && e.status === 409 && lock?.lock) {
        this.lock = undefined
        this.me.lineup = undefined
        this.message = '组队成员有变，请再次确认'
        this.changed = true
      } else if (e instanceof RoomError) this.fail(e.message)
      else this.retry = now() + 360
    } finally {
      this.pending--
    }
  }
}

export class Squad {
  private ui: SquadUI
  private session?: Session
  private generation = 0

  constructor(private hooks: Hooks) {
    this.ui = new SquadUI({
      play: hooks.play, create: () => void this.connect(), join: (code, side) => void this.connect(code, side),
      exit: () => this.exit(), slot: (n) => this.session?.edit('slot', n),
      pick: (n) => this.session?.edit('pick', n), stage: (n) => this.session?.edit('stage', n),
      start: () => this.session?.edit('start'),
    })
    window.addEventListener('pagehide', () => this.drop())
  }

  get active() { return !!this.session?.sync }
  get open() { return this.ui.open }
  get seat() { return this.session?.seat ?? 0 }
  get offsets() { return this.session?.sync?.offsets }
  get waiting() { return !!this.session?.sync?.waiting }
  get direct() { return !!this.session?.direct }
  get route() { return this.direct ? 'direct' : 'relay' }
  get ping() { return this.session?.ping ?? 0 }
  get voteText() { return this.session?.voteText ?? '' }

  step(sample: () => [Set<string>, Set<string>]) { this.session?.sync?.step(sample) }
  vote(reselect: boolean) { this.session?.vote(reselect) }
  leave() { this.ui.leave() }

  private drop() {
    this.generation++
    this.session?.close()
    this.session = undefined
  }

  exit() {
    this.drop()
    this.ui.close()
    if (/^#team=/i.test(location.hash)) history.replaceState(null, '', location.pathname + location.search)
    this.hooks.home()
  }

  create() {
    this.drop()
    this.hooks.home()
    void this.connect()
  }

  entry(message = '', invite = '') {
    this.drop()
    this.hooks.home()
    this.ui.entry(message, invite)
  }

  invite() {
    const match = /^#team=(T[A-HJ-NP-Z2-9]{7})$/i.exec(location.hash)
    if (!match) return false
    this.entry('', match[1].toUpperCase())
    return true
  }

  private async connect(code?: string, side?: number) {
    const generation = ++this.generation
    this.hooks.play('confirm')
    this.ui.connecting(!!code)
    try {
      const id = await post<Identity>(code ? { a: 'teamJoin', code, side } : { a: 'teamCreate' }, 10000)
      if (generation !== this.generation) return release(id)
      this.session = new Session(id, this.ui, this.hooks, (reason) => {
        if (generation === this.generation) this.entry(reason)
      })
    } catch (e) {
      if (generation === this.generation)
        this.entry(e instanceof RoomError ? e.message : '无法连接组队服务器，请检查网络后重试', code)
    }
  }
}
