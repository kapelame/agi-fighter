import { Battle, type Player } from '../engine/battle'

// 0 and 2 are blue, 1 and 3 are red. Only occupied seats exchange inputs.
// CPU decisions (including a human taking over a surviving CPU) run in Battle.
type Match = {
  game: number
  stage: number
  ids: readonly number[]
  humans: readonly boolean[]
  seat: number
}
type Hooks = {
  send: (data: string) => void
  play: (cue: string) => void
  run: (battle: Battle, stage: number) => void
  done: () => void
  error: (reason: string) => void
}
type Packet = {
  game: number
  rules: string
  start: number
  keys: number[]
  played: number
  checks: [number, number][]
}
type Position = { p: Player; x: number; y: number; z: number }
type Frame = {
  masks: number[]
  restore?: () => void
  captions: string[]
  check?: number
  ended: boolean
}

const buttons = [
  'left',
  'right',
  'down',
  'north',
  'south',
  'up',
  'lp',
  'hp',
  'lk',
  'hk',
  'a',
  'b',
  'c',
  'd',
  'summon',
]
const mask = (s: Set<string>) => buttons.reduce((v, k, i) => (s.has(k) ? v | (1 << i) : v), 0)
const decode = (bits: number) => new Set(buttons.filter((_, i) => bits & (1 << i)))
const DIRECTIONS = 0b11111 // hold movement and crouch, never guess jumps or attacks
const HORIZON = 36
const HISTORY = 144
const end = (p: Packet) => p.start + p.keys.length
const valid = (v: unknown, max = 1e8) => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= max

function read(raw: string): Packet | undefined {
  if (typeof raw !== 'string' || raw.length > 2048) return
  try {
    const p = JSON.parse(raw)
    if (
      !valid(p?.game, Number.MAX_SAFE_INTEGER) ||
      typeof p.rules !== 'string' ||
      !valid(p.start) ||
      !valid(p.played) ||
      !Array.isArray(p.keys) ||
      p.keys.length > HISTORY ||
      !p.keys.every((k: unknown) => valid(k, (1 << buttons.length) - 1)) ||
      p.played < p.start ||
      p.played > end(p) ||
      !Array.isArray(p.checks) ||
      p.checks.length > 4 ||
      !p.checks.every(
        (c: unknown) =>
          Array.isArray(c) && c.length === 2 && valid(c[0], p.played) && valid(c[1], 0xffffffff),
      )
    )
      return
    return p
  } catch {
    return
  }
}

function checksum(b: Battle) {
  const actor = (p: Player) => [
    p.id,
    p.pilot,
    p.fallen,
    p.hp,
    Math.round(p.meter * 10),
    Math.round(p.x * 10),
    Math.round(p.y * 10),
    Math.round(p.z * 10),
    p.move,
    p.moveAge,
    p.attackRest,
    p.stun,
    p.root,
    p.protection,
    p.escapes,
    p.assist,
    p.partnerAge,
    p.partnerWait,
    p.slow,
    p.fracture,
    p.jam,
    ...p.cooldowns,
  ]
  const state = JSON.stringify([
    b.round,
    ...b.wins,
    b.tick,
    b.state,
    b.age,
    b.time,
    b.winner,
    b.hitstop,
    ...b.roster.map((p) => [actor(p), p.ally && actor(p.ally)]),
    b.effects.map((e) => [e.owner, e.mate, e.kind, e.age, Math.round(e.x), Math.round(e.z)]),
  ])
  let sum = 2166136261
  for (let i = 0; i < state.length; i++) sum = Math.imul(sum ^ state.charCodeAt(i), 16777619)
  return sum >>> 0
}

export class SquadSync {
  readonly battle: Battle
  readonly seat: number
  readonly offsets = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0 }))
  private readonly streams: (Packet | undefined)[]
  private readonly local: Packet
  private last = [0, 0, 0, 0]
  private pending: Frame[] = []
  private stopped = false
  private finished = false
  private dirty = false
  private barrier = -1
  private gap = 0
  private catchUp = 0
  private cues: string[] = []
  private heard = new Map<string, number>()

  constructor(
    config: Match,
    private hooks: Hooks,
  ) {
    const { ids, stage, game, seat, humans } = config
    this.seat = seat
    if (!humans[seat] || humans.length !== 4 || ids.length !== 4 || humans.filter(Boolean).length < 2)
      throw new Error('A squad requires a local player, at least one peer and four fighter slots')
    const rules = 's1/' + stage + '/' + ids.join('') + '/' + humans.map(Number).join('')
    this.streams = humans.map((human) =>
      human ? { game, rules, start: 0, keys: [], played: 0, checks: [] } : undefined,
    )
    this.local = this.streams[seat]!
    this.battle = new Battle([ids[0], ids[1]], 'vs', 1, hooks.play, [ids[2], ids[3]], 'rival', humans.slice())
    this.battle.sound = (cue) => this.cues.push(cue)
    hooks.run(this.battle, stage)
    this.send()
  }

  get waiting() {
    return this.gap >= 30 && !this.finished && !this.stopped
  }

  get played() {
    return this.local.played
  }

  private send() {
    this.hooks.send(JSON.stringify(this.local))
  }

  private fail(reason: string) {
    this.stopped = true
    this.hooks.error(reason)
  }

  private compare(p: Packet) {
    for (const [n, sum] of p.checks) {
      const own = this.local.checks.find(([frame]) => n === frame)
      if (own && sum !== own[1]) {
        this.fail('队伍战况不同步，请全员刷新后重新建房。')
        return
      }
    }
  }

  receive(seat: number, raw: string) {
    if (this.stopped || seat === this.seat || !valid(seat, 3)) return
    const prev = this.streams[seat]
    if (!prev) return
    const p = read(raw)
    if (!p) return this.fail('组队数据异常，请全员刷新后重试。')
    if (p.game < this.local.game) return
    if (p.game !== this.local.game || p.rules !== this.local.rules)
      return this.fail('队伍阵容或游戏版本不一致，请重新建房。')
    // Several fetches may be in flight. A stale response must never rewind
    // an acknowledgement or replace a newer window of input history.
    if (end(p) < end(prev) || p.played < prev.played || p.start < prev.start) return
    if (p.start > this.played || p.played > end(this.local) || end(p) > end(this.local) + HORIZON)
      return this.fail('组队输入记录缺失，请重新建房。')
    for (let n = p.start; n < end(prev); n++) {
      if (p.keys[n - p.start] !== prev.keys[n - prev.start])
        return this.fail('组队操作记录不一致，请重新建房。')
    }
    this.streams[seat] = p
    if (end(p) > end(prev)) this.dirty = true
    this.compare(p)
  }

  // One peer can lag while two others are current. Use every known
  // input immediately, predicting only the missing seat(s) independently.
  private inputs(n: number) {
    return this.streams.map((p, i) => {
      if (!p) return 0
      const known = p.keys[n - p.start]
      return known ?? (p.keys.at(-1) ?? this.last[i]) & DIRECTIONS
    })
  }

  private simulate(n: number, speculative: boolean): Frame | undefined {
    const b = this.battle
    const masks = this.inputs(n)
    const restore = speculative ? b.checkpoint() : undefined
    const wasKO = b.state === 'ko'
    const fallen = speculative ? b.roster.map((p) => p.fallen) : []
    this.cues.length = 0
    b.step(masks.map(decode))
    // An elimination changes who controls the surviving partner. Keep the
    // assignment and the result screen authoritative, even during a dropout.
    if (
      restore &&
      ((!wasKO && b.state === 'ko') ||
        b.state === 'end' ||
        (b.state === 'fight' && b.roster.some((p, i) => !fallen[i] && p.fallen)))
    ) {
      restore()
      this.barrier = n
      return
    }
    const captions: string[] = []
    for (const cue of this.cues) {
      if (cue.startsWith('caption:')) {
        if (!captions.includes(cue)) captions.push(cue)
      } else if ((this.heard.get(cue) ?? -10) + 2 < n) {
        this.heard.set(cue, n)
        this.hooks.play(cue)
      }
    }
    const ended = b.state === 'end'
    const check = ended || (n + 1) % 90 === 0 ? checksum(b) : undefined
    return { masks, restore, captions, check, ended }
  }

  private commit(frame: Frame) {
    this.local.played++
    this.last = frame.masks
    for (const cue of frame.captions) this.hooks.play(cue)
    if (frame.check !== undefined) {
      this.local.checks.push([this.played, frame.check])
      if (this.local.checks.length > 4) this.local.checks.shift()
      for (const p of this.streams) {
        if (p && p !== this.local) this.compare(p)
        if (this.stopped) return false
      }
    }
    if (frame.ended) {
      this.finished = true
      this.send()
      this.hooks.done()
      return false
    }
    return true
  }

  // Only ease distant movement corrections at render time. Each roster
  // slot is separate and no cosmetic position ever feeds back into Battle.
  private smooth(before?: Position[]) {
    if (!before && this.offsets.every((o) => !o.x && !o.y && !o.z)) return
    const b = this.battle
    const roster = b.roster
    const ease = (d: number, step: number) =>
      Math.abs(d) <= step ? 0 : Math.sign(d) * Math.min(Math.abs(d) * 0.72, Math.abs(d) - step)
    roster.forEach((p, i) => {
      const prev = before?.[i]
      const o = this.offsets[i]
      if (
        b.state !== 'fight' ||
        b.hitstop ||
        p.fallen ||
        p.pilot === this.seat ||
        p.move ||
        p.locked ||
        p.cast ||
        p.dash ||
        p.protection ||
        (prev && (p !== prev.p || Math.abs(p.x - prev.x) > 220 || Math.abs(p.z - prev.z) > 120)) ||
        roster.some(
          (q) =>
            q.index !== p.index &&
            !q.fallen &&
            (Math.abs(q.x - p.x) < 280 || (q.ally && Math.abs(q.ally.x - p.x) < 280)),
        ) ||
        b.effects.some((e) => e.projectile && Math.abs(e.x - p.x) < 170)
      ) {
        o.x = o.y = o.z = 0
        return
      }
      o.x = ease(prev ? prev.x - p.x : o.x, prev ? 12 : 6)
      o.y = ease(prev ? prev.y - p.y : o.y, prev ? 24 : 12)
      o.z = ease(prev ? prev.z - p.z : o.z, prev ? 6 : 3)
    })
  }

  step(sample: () => [Set<string>, Set<string>]) {
    if (this.stopped || this.finished) return
    const m = this.local
    const before = this.played + this.pending.length
    const peers = this.streams.filter((p): p is Packet => !!p && p !== m)
    const oldest = Math.min(...peers.map(end))
    const newest = Math.max(...peers.map(end))
    // A whole train of relay packets may be lost. Never trim before every
    // other occupied seat has independently acknowledged those frames.
    const trim = Math.min(this.played, ...peers.map((p) => p.played)) - m.start
    if (trim > 0) {
      m.keys.splice(0, trim)
      m.start += trim
    }
    if (this.catchUp) this.catchUp--
    const room = Math.min(oldest + HORIZON - end(m), HISTORY - m.keys.length)
    if (room > 0) {
      const [one, two] = sample()
      const held = mask(one) | mask(two)
      const behind = newest - end(m)
      m.keys.push(held)
      // After a late start, regain at most one frame without creating a
      // new button edge or sampling the controls again during replay.
      if (room > 1 && behind > 0 && !this.catchUp) {
        m.keys.push(held)
        this.catchUp = behind > 8 ? 2 : 5
      }
    }

    const known = Math.min(end(m), oldest)
    let correction: Position[] | undefined
    if (this.dirty) {
      this.dirty = false
      for (let i = 0; i < this.pending.length; i++) {
        const frame = this.pending[i]
        if (this.inputs(this.played + i).some((bits, seat) => bits !== frame.masks[seat])) {
          correction = this.battle.roster.map((p, slot) => {
            const o = this.offsets[slot]
            return { p, x: p.x + o.x, y: p.y + o.y, z: p.z + o.z }
          })
          frame.restore!()
          this.pending.length = i
          this.barrier = -1
          break
        }
      }
    }
    while (this.played < known) {
      this.barrier = -1
      const frame = this.pending.shift() ?? this.simulate(this.played, false)!
      if (!this.commit(frame)) return
    }
    for (let n = this.played + this.pending.length; n < end(m) && n !== this.barrier; n++) {
      const frame = this.simulate(n, true)
      if (!frame) break
      this.pending.push(frame)
    }
    this.smooth(correction)
    this.gap = this.played + this.pending.length > before ? 0 : this.gap + 1
    this.send()
  }
}
