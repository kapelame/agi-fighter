import type { Battle } from '../engine/battle'
import { SquadMesh } from './squad-mesh'
import { roomEndpoint, rulesVersion } from './rules'
import { SquadSync } from './squad-sync'
import { SquadUI } from './squad-ui'
import { arrange, initialSeating, outstanding, seats, validChoice, validSeating, type SeatChoice, type Seating } from './seating'

// A client that still treats connection 0 as blue 1P must not enter this room.
const teamVersion = rulesVersion + '/seats1'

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
type Packet = SeatChoice & {
  v: string
  plan?: Seating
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
const now = () => performance.now()
const valid = (n: unknown, max: number) => Number.isSafeInteger(n) && Number(n) >= 0 && Number(n) <= max
const roster = (a: unknown) => Array.isArray(a) && a.length === 4 && a.every((n) => valid(n, 8))
function read(data: string): Packet | undefined {
  if (!data) return
  try {
    const p = JSON.parse(data)
    if (
      p?.v === teamVersion && validChoice(p) && (p.plan === undefined || validSeating(p.plan)) &&
      valid(p.game, 1e7) && valid(p.pick, 8) && valid(p.stage, 2) &&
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
  private plan = initialSeating()
  private requestNo = 0
  private expires = 0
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
    preferred?: number,
  ) {
    this.target = id.side
    this.ids[id.side] = 'self'
    const cpu = [0, 1, 3, 8]
    this.me = {
      v: teamVersion, game: 1, pick: cpu[preferred ?? id.side], ready: false, stage: 0, cpu, input: '', vote: 0,
      preferred, plan: this.host ? this.plan : undefined,
    }
    this.mesh = new SquadMesh(id.side, (seat, raw) => {
      if (!this.sync || this.closed || this.running !== this.me.game) return
      try {
        const data = JSON.parse(raw)
        if (data?.game === this.me.game && typeof data.input === 'string' && data.input) {
          this.received[seat] = now()
          this.sync.receive(this.plan.positions[seat], data.input)
        }
      } catch {}
    })
    this.draw()
    this.timer = window.setInterval(() => this.pump(), 25)
    this.pump()
  }

  private get host() { return this.id.side === 0 }
  private get seat() { return this.plan.positions[this.id.side] }
  private packet(side: number) { return side === this.id.side ? this.me : this.peers[side] }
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
    const host = this.packet(0)
    return seats.map((position) => {
      const i = this.plan.positions.indexOf(position)
      const p = this.packet(i)
      return {
        human: !!this.ids[i], host: i === 0,
        pick: p?.pick ?? host?.cpu[position] ?? this.me.cpu[position],
        ready: p?.game === this.me.game && p.ready,
      }
    })
  }

  private canStart() {
    const guests = this.slots().filter((s) => !s.host && s.human)
    return guests.length > 0 && guests.every((s) => s.ready) &&
      seats.every((i) => this.ids[i] === this.plan.members[i] && !outstanding(this.plan, i, this.packet(i)))
  }

  private incoming() {
    if (this.me.move || this.me.answer) return
    return seats.find((i) => {
      const move = outstanding(this.plan, i, this.peers[i])
      return move && move.to === this.seat && move.occupant === this.ids[this.id.side] &&
        this.ids[i] === this.plan.members[i]
    })
  }

  private updateSeats() {
    const me = this.me, side = this.id.side
    const before = this.seat
    const joining = this.plan.members[side] !== this.ids[side]
    if (this.host) {
      if (arrange(this.plan, this.ids, seats.map((i) => this.packet(i)), me.cpu)) this.changed = true
    } else if (this.peers[0]?.plan) this.plan = this.peers[0].plan
    if (this.plan.members[side] !== this.ids[side]) return
    if (joining || before !== this.seat) {
      this.target = this.seat
      me.ready = false
      this.message = joining && me.preferred !== undefined && this.seat !== me.preferred
        ? '所选位置已有人，可点换位申请互换' : ''
      me.preferred = undefined
    }
    if (me.move && !outstanding(this.plan, side, me)) {
      if (this.plan.resolved[side] < 0) this.message = '换位未成功，对方已拒绝或座位有变'
      me.move = undefined
      this.changed = true
    }
    if (me.answer) {
      const other = this.ids.indexOf(me.answer.from)
      if (other < 0 || outstanding(this.plan, other, this.packet(other))?.no !== me.answer.no) {
        me.answer = undefined
        this.changed = true
      }
    }
  }

  private draw() {
    if (this.closed || this.sync || this.plan.members[this.id.side] !== this.ids[this.id.side]) return
    const slots = this.slots()
    if (slots[this.target].human) this.target = this.seat
    const from = this.incoming()
    this.ui.room({
      code: this.id.code, seat: this.seat, slots, target: this.target, host: this.host,
      stage: this.packet(0)?.stage ?? 0,
      canStart: this.canStart(), busy: !!this.lock || !!this.me.answer || this.me.move?.occupant === null,
      incoming: from === undefined ? undefined : this.plan.positions[from],
      outgoing: this.me.move?.occupant ? this.me.move.to : undefined,
      message: this.message,
    })
  }

  changeSeat(action: 'move' | 'accept' | 'reject' | 'cancel', to = 0) {
    if (this.closed || this.sync || this.lock || this.me.answer) return
    this.message = ''
    if (action === 'cancel') {
      this.me.move = undefined
    } else if (action === 'move') {
      if (!seats.includes(to) || this.seat === to || this.me.move || this.incoming() !== undefined) return
      const occupant = this.ids[this.plan.positions.indexOf(to)]
      this.me.move = { no: ++this.requestNo, to, occupant }
      this.me.ready = false
      this.expires = now() + 20000
    } else {
      const from = this.incoming()
      if (from === undefined) return
      this.me.answer = { from: this.ids[from]!, no: this.peers[from]!.move!.no, yes: action === 'accept' }
      if (action === 'accept') this.me.ready = false
    }
    this.changed = true
    this.hooks.play('select')
    this.updateSeats()
    this.draw()
    this.pump()
  }

  edit(action: 'pick' | 'slot' | 'stage' | 'start', n = 0) {
    if (this.closed || this.sync || this.lock) return
    if (this.me.ready && action !== 'start') return
    if (action === 'start' && (this.me.move || this.me.answer || this.incoming() !== undefined)) return
    this.message = ''
    if (action === 'pick') {
      if (this.target === this.seat) this.me.pick = n
      else if (this.host && !this.slots()[this.target].human) this.me.cpu[this.target] = n
    } else if (action === 'slot') {
      if (this.host && !this.slots()[n].human) this.target = n
      else this.target = this.seat
    } else if (action === 'stage') {
      if (this.host) this.me.stage = n
    } else if (!this.host) {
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
      const p = this.packet(i)
      return p?.game === this.me.game ? p.vote : 0
    })
  }

  private next(game: number) {
    this.me.game = game
    this.me.ready = false
    this.me.vote = 0
    this.me.answer = this.me.move = undefined
    this.message = ''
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
    const humans = this.slots().map((s) => s.human)
    this.sync = new SquadSync({
      seat: this.seat, game, ids: host.lineup!, humans, stage: host.stage, positions: this.plan.positions,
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
      if (s && i !== this.id.side) {
        const p = read(s.data)
        if (p?.signal) this.mesh.receive(i, p.signal)
        return p
      }
    })
    const host = this.packet(0)
    if (host && host.game > this.me.game) this.next(host.game)
    if (!reply.locked) {
      this.updateSeats()
      // A poll already in flight when Start was clicked can still contain
      // a last-second swap. Never pair the old lineup with the new positions.
      if (this.lock?.lock && (!this.canStart() || this.slots().some((s, i) =>
        this.lock?.lockIds?.[i] !== this.ids[i] || this.me.lineup?.[i] !== s.pick))) {
        this.lock = undefined
        this.me.lineup = undefined
        this.message = '阵容有变，请重新确认开局'
        this.changed = true
      }
      if (this.sync) {
        this.sync = undefined
        this.ended = false
        this.target = this.seat
        this.hooks.home()
      }
      this.draw()
      return
    }
    const plan = host?.plan
    if (!host?.lineup || !plan || !seats.every((i) => plan.members[i] === this.ids[i]))
      throw new RoomError('组队阵容无效，请重新建房')
    this.plan = plan
    if (!this.sync || host.game !== this.running) this.begin(host)
    for (const i of seats) {
      const p = this.peers[i]
      if (p?.input && p.game === this.me.game) this.sync?.receive(this.plan.positions[i], p.input)
      if (this.closed) return
    }
    if (!this.host || !this.ended || this.lock || this.pending > 1) return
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
    if (this.me.move && t > this.expires) {
      this.me.move = undefined
      this.message = '换位请求已超时'
      this.changed = true
      this.draw()
    }
    if (t - this.heartbeat > 22000) return this.fail('与组队服务器的连接中断，请重新建房')
    // At most two requests on slow relay links. Direct play still sends a
    // heartbeat and a cumulative input window so a dropped channel can recover.
    const playing = !!this.sync && !this.ended
    const direct = this.direct && seats.every((i) =>
      i === this.id.side || !this.ids[i] || t - this.received[i] < 275)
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
      move: (to) => this.session?.changeSeat('move', to),
      respond: (yes) => this.session?.changeSeat(yes ? 'accept' : 'reject'),
      cancel: () => this.session?.changeSeat('cancel'),
    })
    window.addEventListener('pagehide', () => this.drop())
  }

  get active() { return !!this.session?.sync }
  get open() { return this.ui.open }
  get seat() { return this.session?.sync?.seat ?? 0 }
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
      const id = await post<Identity>(code ? { a: 'teamJoin', code } : { a: 'teamCreate' }, 10000)
      if (generation !== this.generation) return release(id)
      this.session = new Session(id, this.ui, this.hooks, (reason) => {
        if (generation === this.generation) this.entry(reason)
      }, side)
    } catch (e) {
      if (generation === this.generation)
        this.entry(e instanceof RoomError ? e.message : '无法连接组队服务器，请检查网络后重试', code)
    }
  }
}
