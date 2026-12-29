import { Battle, type Player } from '../engine/battle'
import type { Link } from './link'

// The only game actions received from the network are controller masks.
// Both machines run the same 60 Hz game, ordered by seat, never by arrival time.
const keys = [
  'left',
  'right',
  'up',
  'down',
  'lp',
  'hp',
  'lk',
  'hk',
  'a',
  'b',
  'c',
  'd',
  'summon',
  'north',
  'south',
]
const mask = (s: Set<string>) => keys.reduce((v, k, i) => (s.has(k) ? v | (1 << i) : v), 0)
const decode = (v: number) => new Set(keys.filter((k, i) => (v & (1 << i)) !== 0))
// Match rules must agree before either peer starts simulating.
const rulesVersion = 7
// Bound divergence even if a tab is suspended. At 60 Hz this bridges a
// short relay outage without letting either machine run a private match.
const MAX_PREDICTION = 36
const DIRECTIONS = mask(new Set(['left', 'right', 'down', 'north', 'south']))
type Prediction = {
  remote: number
  restore: () => void
  check?: string
  captions?: string[]
  ended: boolean
}
type Packet = {
  v: typeof rulesVersion
  game: number
  fast: boolean
  pick: number
  mate: number
  team: boolean
  stage: number
  ready: boolean
  start: number
  keys: number[]
  played: number
  checks: [number, string][]
  vote: number
}
type Hooks = {
  play: (s: string) => void
  choose: (id: number, stage: number) => void
  run: (b: Battle, stage: number) => void
  done: () => void
  error: (reason: string) => void
}
const valid = (k: unknown, n: number) => Number.isSafeInteger(k) && Number(k) >= 0 && Number(k) <= n
function read(s: string): Packet | undefined {
  try {
    if (s.length > 8000) return
    const p = JSON.parse(s)
    if (
      p?.v !== rulesVersion ||
      !valid(p.game, 1e6) ||
      typeof p.fast !== 'boolean' ||
      !valid(p.pick, 8) ||
      !(p.mate === -1 || (valid(p.mate, 8) && p.mate !== p.pick)) ||
      typeof p.team !== 'boolean' ||
      !valid(p.stage, 2) ||
      typeof p.ready !== 'boolean' ||
      !valid(p.vote, 2) ||
      !valid(p.start, 1e8) ||
      !valid(p.played, 1e8) ||
      !Array.isArray(p.keys) ||
      p.keys.length > 180 ||
      !p.keys.every((k: unknown) => valid(k, (1 << keys.length) - 1)) ||
      !Array.isArray(p.checks) ||
      p.checks.length > 4 ||
      !p.checks.every(
        (c: unknown) =>
          Array.isArray(c) &&
          c.length === 2 &&
          valid(c[0], 1e8) &&
          typeof c[1] === 'string' &&
          c[1].length < 200,
      )
    )
      return
    return p
  } catch {
    return
  }
}
function initial(pick: number, stage: number, game = 0, fast = false, team = false, mate = -1): Packet {
  return {
    v: rulesVersion,
    game,
    fast,
    pick,
    mate,
    team,
    stage,
    ready: fast,
    start: 0,
    keys: [],
    played: 0,
    checks: [],
    vote: 0,
  }
}
const partner = (p: Packet) => (p.mate < 0 || p.mate === p.pick ? (p.pick + 1) % 9 : p.mate)
function checksum(b: Battle) {
  const actor = (p: Player) => [
    p.id,
    p.pilot,
    p.fallen,
    p.hp,
    Math.round(p.x * 10),
    Math.round(p.y * 10),
    Math.round(p.z * 10),
    Math.round(p.meter * 10),
    p.stun,
    p.attackRest,
    p.root,
    p.protection,
    p.escapes,
    p.pressureAge,
    p.pressureHits,
    p.assist,
    p.partnerAge,
    p.partnerWait,
    p.slow,
    p.fracture,
    p.jam,
    ...p.cooldowns,
  ]
  // Keep the wire check fixed-size even when every fighter has an active summon.
  const state = JSON.stringify([
    b.state,
    b.round,
    b.time,
    ...b.wins,
    b.winner,
    ...b.roster.map((p) => [actor(p), p.ally && actor(p.ally)]),
  ])
  let sum = 2166136261
  for (let i = 0; i < state.length; i++) sum = Math.imul(sum ^ state.charCodeAt(i), 16777619)
  return (sum >>> 0).toString(36)
}
export class Duel {
  me: Packet
  other?: Packet
  battle?: Battle
  readonly remoteOffset = { x: 0, y: 0, z: 0 }
  private frames: number[] = []
  private lastInput = 0
  private gap = 0
  private catchUpCooldown = 0
  private stopped = false
  private rematch?: Packet
  // me.played always counts *confirmed* ticks. The renderer also sees the
  // following predicted ticks, which never enter an outgoing checksum.
  private pending: Prediction[] = []
  private lastMask = 0
  private barrier = -1
  private finished = false
  private sounds: string[] = []
  private heard = new Map<string, number>()
  get waiting() {
    return this.gap > 28
  }
  constructor(
    public link: Link,
    private hooks: Hooks,
  ) {
    this.me = initial(link.side ? 8 : 0, 0)
    this.send()
  }
  private send() {
    this.link.send(JSON.stringify(this.me))
  }
  private fail(s: string) {
    this.stopped = true
    this.hooks.error(s)
  }
  private compare() {
    for (const [n, s] of this.me.checks) {
      const r = this.other?.checks.find((c) => c[0] === n)
      if (r && r[1] !== s) {
        this.fail('双方战况不一致，本次对局已停止。请重新建房。')
        return false
      }
    }
    return true
  }
  team(enabled: boolean, mate: number) {
    if (this.me.ready || this.stopped || !(mate === -1 || valid(mate, 8))) return
    if (!this.link.side) this.me.team = enabled
    this.me.mate = mate === this.me.pick ? (this.me.pick + 1) % 9 : mate
    this.send()
  }
  pick(id: number, stage: number, lock = false) {
    if (this.me.ready || this.stopped) return
    this.me.pick = id
    if (this.me.mate === id) this.me.mate = partner(this.me)
    if (!this.link.side) this.me.stage = stage
    this.me.ready = lock
    this.send()
    this.begin()
  }
  private begin() {
    if (!this.me.ready || !this.other?.ready || this.battle || this.stopped) return
    const [one, two] = this.link.side ? [this.other, this.me] : [this.me, this.other]
    const ids: [number, number] = [one.pick, two.pick]
    this.battle = one.team
      ? new Battle(ids, 'vs', 1, this.hooks.play, [partner(one), partner(two)], 'rival')
      : new Battle(ids, 'vs', 1, this.hooks.play)
    this.battle.sound = (cue) => this.sounds.push(cue)
    this.me.stage = one.stage
    this.hooks.run(this.battle, one.stage)
  }
  private next(fast: boolean) {
    this.battle = undefined
    this.rematch = fast ? this.other : undefined
    this.other = undefined
    this.frames = []
    this.pending = []
    this.barrier = -1
    this.finished = false
    this.lastMask = 0
    this.remoteOffset.x = this.remoteOffset.y = this.remoteOffset.z = 0
    this.heard.clear()
    this.gap = this.lastInput = this.catchUpCooldown = 0
    this.me = initial(this.me.pick, this.me.stage, this.me.game + 1, fast, this.me.team, this.me.mate)
    this.hooks.choose(this.me.pick, this.me.stage)
    this.send()
  }
  vote(repick: boolean) {
    if (this.me.vote || this.battle?.state !== 'end' || this.pending.length) return
    this.me.vote = repick ? 2 : 1
    this.send()
    if (this.other?.vote) this.next(this.other.vote === 1 && !repick)
  }
  receive(raw: string) {
    if (this.stopped) return
    const p = read(raw)
    if (!p) return this.fail('游戏版本不一致，请双方刷新后重试。')
    if (p.game < this.me.game) return
    if (p.game !== this.me.game) {
      if (!this.me.vote || p.game !== this.me.game + 1 || (p.fast && this.me.vote === 2))
        return this.fail('对局编号不同步，请重新建房。')
      this.next(p.fast)
    }
    const locked = this.other ?? this.rematch
    if (
      p.fast !== this.me.fast ||
      (locked?.ready &&
        (!p.ready ||
          locked.pick !== p.pick ||
          locked.mate !== p.mate ||
          (this.link.side && (locked.stage !== p.stage || locked.team !== p.team))))
    )
      return this.fail('对手的选人状态异常。')
    if (
      p.start > this.lastInput ||
      p.start + p.keys.length > this.me.played + 162 ||
      p.played > p.start + p.keys.length ||
      p.played > this.me.start + this.me.keys.length
    )
      return this.fail('网络中断过久，请重新建房。')
    this.other = p
    this.rematch = undefined
    // Only seat 0 owns the mode. Seat 1 may have locked its roster before
    // the host's final setting arrived, so its echo can legitimately lag.
    if (this.link.side) this.me.team = p.team
    if (!this.compare()) return
    for (let i = this.lastInput; i < p.start + p.keys.length; i++) {
      this.frames.push(p.keys[i - p.start])
      this.lastInput++
    }
    if (this.me.vote && p.vote) {
      this.next(p.vote === 1 && this.me.vote === 1)
      return
    }
    this.begin()
  }
  private simulate(n: number, remote: number, speculative: boolean) {
    const b = this.battle!
    const us = decode(this.me.keys[n - this.me.start])
    const them = decode(remote)
    const wasKO = b.state === 'ko'
    const restore = speculative ? b.checkpoint() : undefined
    this.sounds.length = 0
    b.step(this.link.side ? [them, us] : [us, them])
    if (restore && !wasKO && b.state === 'ko') {
      // Never show or announce a knockout based on a guessed hit.
      restore()
      this.barrier = n
      return
    }
    let captions: string[] | undefined
    for (const cue of this.sounds) {
      if (cue.startsWith('caption:')) {
        captions ??= []
        if (!captions.includes(cue)) captions.push(cue)
        continue
      }
      // A resimulation can cross the same punch or landing several times.
      // Play newly discovered cues, never repeat ones we already heard.
      if ((this.heard.get(cue) ?? -10) + 2 >= n) continue
      this.heard.set(cue, n)
      this.hooks.play(cue)
    }
    const ended = b.state === 'end'
    const check = (n + 1) % 90 === 0 || ended ? checksum(b) : undefined
    return { restore, remote, check, ended, captions }
  }
  private commit(frame: Omit<Prediction, 'restore'>) {
    const m = this.me
    m.played++
    this.lastMask = frame.remote
    // Guessed branches can disappear or shift by many frames on replay.
    // Dialogue plays once, and only on the final confirmed timeline.
    if (frame.captions) for (const cue of frame.captions) this.hooks.play(cue)
    if (frame.check !== undefined) {
      m.checks.push([m.played, frame.check])
      if (m.checks.length > 4) m.checks.shift()
      if (!this.compare()) return false
    }
    if (frame.ended) {
      this.finished = true
      this.send()
      this.hooks.done()
      return false
    }
    return true
  }

  // Ease only distant movement corrections. Keep the locally controlled
  // fighter, hitboxes, close combat and deliberate teleports exact.
  private opponent(b: Battle) {
    const seat = 1 - this.link.side
    const mate = b.mates?.[seat]
    return mate?.pilot === seat ? mate : b.players[seat]
  }
  private smoothOpponent(replayed: boolean, before: Player, oldX: number, oldY: number, oldZ: number) {
    const b = this.battle!,
      offset = this.remoteOffset
    const remote = this.opponent(b)
    if (
      b.state !== 'fight' ||
      b.hitstop ||
      remote !== before ||
      remote.fallen ||
      remote.move ||
      remote.locked ||
      remote.cast ||
      remote.assist ||
      remote.dash ||
      remote.protection ||
      b.roster.some(
        (p) =>
          p.index === this.link.side &&
          !p.fallen &&
          (Math.abs(remote.x - p.x) < 280 || (p.ally && Math.abs(remote.x - p.ally.x) < 280)),
      ) ||
      Math.abs(oldX - remote.x) > 220 ||
      Math.abs(oldZ - remote.z) > 120 ||
      b.effects.some((e) => e.projectile && Math.abs(e.x - remote.x) < 170)
    ) {
      offset.x = offset.y = offset.z = 0
      return
    }
    const ease = (v: number, step: number) =>
      Math.abs(v) <= step ? 0 : Math.sign(v) * Math.min(Math.abs(v) * 0.72, Math.abs(v) - step)
    offset.x = ease(replayed ? oldX - remote.x : offset.x, replayed ? 12 : 6)
    offset.y = ease(replayed ? oldY - remote.y : offset.y, replayed ? 24 : 12)
    offset.z = ease(replayed ? oldZ - remote.z : offset.z, replayed ? 6 : 3)
  }

  step(sample: () => [Set<string>, Set<string>]) {
    const b = this.battle,
      p = this.other,
      m = this.me
    if (!b || !p || this.stopped || this.finished) return
    const remote = this.opponent(b)
    const oldX = remote.x + this.remoteOffset.x,
      oldY = remote.y + this.remoteOffset.y,
      oldZ = remote.z + this.remoteOffset.z
    let replayed = false
    let end = m.start + m.keys.length
    const previous = m.played + this.pending.length
    if (this.catchUpCooldown > 0) this.catchUpCooldown--
    // Sample once, before reconciling. Saved local inputs are the only ones
    // used during replay, even if several packets arrived between paints.
    if (end - this.lastInput < MAX_PREDICTION && end - p.played < 112 && b.state !== 'end') {
      const [one, two] = sample()
      const buttons = mask(one) | mask(two)
      const behind = this.lastInput - end
      m.keys.push(buttons)
      end++
      if (behind > 0 && !this.catchUpCooldown) {
        // Catch up after a late join or a suspended tab. Repeating the held
        // mask advances time without inventing a second rising edge.
        m.keys.push(buttons)
        end++
        this.catchUpCooldown = behind > 8 ? 2 : 5
      }
    }

    // Matching predictions cost no extra simulation work. At the first
    // difference restore the exact pre-input world, including projectiles.
    while (this.frames.length && this.pending.length) {
      const next = this.pending[0]
      if (next.remote !== this.frames[0]) {
        replayed = true
        next.restore()
        this.pending.length = 0
        this.barrier = -1
        break
      }
      this.pending.shift()
      this.frames.shift()
      if (!this.commit(next)) return
    }
    while (this.frames.length && m.played < end) {
      this.barrier = -1
      const result = this.simulate(m.played, this.frames.shift()!, false)!
      if (!this.commit(result)) return
    }
    // Predict continued movement and crouching only. Never invent an
    // attack, jump, summon or vote on behalf of the other player.
    const direction = this.lastMask & DIRECTIONS
    for (let n = m.played + this.pending.length; n < end && n !== this.barrier && b.state !== 'end'; n++) {
      const frame = this.simulate(n, direction, true)
      if (!frame?.restore) break
      this.pending.push({
        remote: direction,
        restore: frame.restore,
        check: frame.check,
        ended: frame.ended,
        captions: frame.captions,
      })
    }
    this.smoothOpponent(replayed, remote, oldX, oldY, oldZ)
    this.gap = m.played + this.pending.length > previous ? 0 : this.gap + 1
    // A delayed mailbox may skip packets, so keep every unacknowledged
    // key. Neither side trims past the last confirmed frame of both peers.
    const trim = Math.min(p.played, m.played) - m.start
    if (trim > 0) {
      m.keys.splice(0, trim)
      m.start += trim
    }
    this.send()
  }
}
