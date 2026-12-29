import { fighters, type Move, type Special } from '../data/fighters.ts'
import { summons } from '../data/summons.ts'
import { partnerStep } from './partner.ts'
import { advanceFinish, finishAction, finishFrames, ordinaryKoFrames } from './finish.ts'
import {
  readDirection,
  getDirectionMove,
  stepDirection,
  type CommandDirection,
  type DirectionMove,
} from './directions.ts'
import { inZone, doubaoZone, packetRain, labelZone, g1SpinTicks } from './zones.ts'
import { CPU } from './ai.ts'
import { occupied, signature } from './signatures.ts'
import {
  afterDamage, afterSpend, onBlock, onEscape, onFastMove, passiveDamage, tickPassive, type PassiveHooks,
} from './passives.ts'

// Two allied Claudes split their coverage while both are on the field.
// Derive the radius from the live roster so a KO or rollback restores it immediately.
const singleField = { rx: 180, rz: 54 }
const sharedField = { rx: 172, rz: 50 }
export function banField(claude: Player, roster: Player[]) {
  return roster.some(
    (p) =>
      p.index === claude.index &&
      !p.fallen &&
      p.hp > 0 &&
      p.ally &&
      p.ally !== claude &&
      p.ally.id === 1 &&
      p.ally.hp > 0,
  )
    ? sharedField
    : singleField
}
export function inBanField(claude: Player, target: Player, roster: Player[]) {
  if (!claude.model || claude.id !== 1 || claude.hp <= 0 || claude.index === target.index) return false
  const { rx, rz } = banField(claude, roster)
  return inZone(target, claude.x, claude.z, rx, rz)
}

// All durations are simulation frames. The renderer and the AI see the same world.
const slot = { a: 0, b: 1, c: 2, d: 3 } as const
type SpecialKey = keyof typeof slot
type Action = 'lp' | 'lk' | 'hp' | 'hk' | SpecialKey
const isSpecial = (key: string): key is SpecialKey => key in slot
type Button = Action | 'summon' | 'up'
export type TeamMode = 'solo' | 'rival' | 'coop'
type Mode = 'ai' | 'vs' | 'training'
type Direction = 1 | -1
type Level = 'high' | 'mid' | 'low'
export type Strike = {
  damage: number
  stun: number
  push: number
  launch: number
  level?: Level
  bypass?: boolean
  heavy?: boolean
  basic?: boolean
  // Captured on release so a trade or a delayed projectile retains its original input.
  input?: Action
  status?: 'fracture' | 'slow' | 'jam'
  partner?: boolean
  root?: number
  pull?: boolean
  mark?: boolean
  pro?: boolean
  dir?: number
  fold?: boolean
  agree?: boolean
  laugh?: boolean
  refund?: number
  removeBuffs?: boolean
  stealMeter?: number
  burnMeter?: number
}
type Shot = [string, number, number, number, number, number, number, Strike, number, string?]
type Snapshot = {
  x: number
  y: number
  z: number
  dir: Direction
  pose: string
  phase: number
  events: Array<
    | { attack: Strike; hitbox: Move['hitbox']; depth?: number }
    | { scroll: number; attack: Strike }
    | { shot: Shot }
  >
}
export type Effect = {
  z: number
  x: number
  y: number
  age: number
  life: number
  owner: number
  mate?: boolean
  targetMate?: boolean
  kind: string
  dir: number
  durability?: number
  vx?: number
  vy?: number
  projectile?: boolean
  dropX?: number
  rx?: number
  rz?: number
  // Mutable script state lives on each effect so a correction can rewind it.
  returning?: boolean
  swept?: boolean
  removed?: number
  dragFrames?: number
  text?: string
  pose?: string
  phase?: number
  // Optional per-effect script, called only on simulation ticks.
  update?: (effect: Effect, p: Player, target: Player) => void
}
// Count actual loss of control on the combat clock, regardless of the
// attacker's identity. Hitstop, cinematics and actionable gaps add no time.
export const controlLimit = 42
export const immunityDuration = 90
export const skillCooldowns = [90, 120, 150, 240]
// Claude can silence both enemies and inherits 12% defense. Make punching out the field viable.
export const partnerHP = [540, 420, 360, 580, 400, 600, 530, 590, 420, 480, 390, 460, 610]
const GROUND = 590
const clamp = (x: number, a = 62, b = 1218) => Math.max(a, Math.min(x, b))
const actions: Button[] = ['up', 'lp', 'lk', 'hp', 'hk', 'a', 'b', 'c', 'd', 'summon']
const swing = { lp: 'jab', hp: 'cross', lk: 'lowkick', hk: 'highkick' }
const priorities = { lp: 1, lk: 2, hp: 3, hk: 3, a: 4, b: 4, c: 4, d: 4, summon: 5, up: 0 }

export class Player {
  index: number
  id: number
  x: number
  y = GROUND
  // X and Z locate the feet. Y stays vertical for jumps and knockups.
  z = 0
  model = false
  mate = false
  // Pilots identify input streams. The index still identifies the team.
  pilot?: 0 | 1 | 2 | 3
  fracture = 0
  slow = 0
  jam = 0
  fallen = false
  lastAttacker = -1
  ally?: Player
  partnerRetry = false
  partnerAge = 0
  partnerWait = 0
  cooldowns = [0, 0, 0, 0]
  directional: DirectionMove | undefined = undefined
  lastDirectional = ''
  runningBlow = false
  get maxHp() {
    return this.model ? partnerHP[this.id] : this.data.hp
  }
  vx = 0
  vy = 0
  dir: Direction
  hp: number
  meter = 25
  passiveCooldown = 0
  passiveSpent = false
  passiveFlash = 0
  passiveActive = 0
  passiveCount = 0
  passiveWindow = 0
  passiveMemory = 0
  passiveTarget = -1
  pose = 'idle'
  frame = 0
  phase = 0
  flash = 0
  impactLevel: Level = 'mid'
  freezeAtHit = 0
  combo = 0
  comboClock = 0
  comboSource = -1
  // The HUD streak is cosmetic. Count loss of control on the defender,
  // including short gaps which are too small to start a normal response.
  pressureAge = 0
  pressureHits = 0
  pressureMoves = 0
  consecutiveJabs = 0
  retreatUntil = -1
  lastSource = -1
  freeTicks = 0
  protection = 0
  escapes = 0
  get locked() {
    return !!(this.stun || this.root || this.guardstun || this.throwAge)
  }
  get canEscape() {
    return (
      this.locked &&
      (this.pressureHits >= 2 || (this.pressureAge >= 16 && (this.root > 0 || this.guardstun > 0)))
    )
  }
  clearPressure() {
    this.pressureAge = this.pressureHits = this.pressureMoves = this.freeTicks = 0
    this.lastSource = this.retreatUntil = -1
    this.consecutiveJabs = 0
  }
  move: Action | null = null
  moveAge = 0
  chargeFrames = 0
  observed = 0
  get charging() {
    return !!this.skill?.charge && !this.started && this.moveAge < this.skill.startup
  }
  get chargeProgress() {
    return this.skill?.charge ? Math.min(1, this.chargeFrames / this.skill.charge) : 0
  }
  // The next unrestricted attack can start a few ticks after movement returns.
  attackRest = 0
  stepProgress = 0
  started = false
  sequence = 0
  lastSpecial = 0
  specialTimer = 0
  agree = 0
  busy = 0
  resolveBuff = 0
  controlGuard = 0
  rewind = 0
  thinking = 0
  coffee = 0
  caffeine = 0
  laugh = 0
  mesh = 0
  connected = false
  contacts = 0
  recordedBeats = 0
  hits = 0
  inv = 0
  stun = 0
  guardstun = 0
  dash = 0
  root = 0
  silence = 0
  meal = 0
  assist = 0
  mark = 0
  haste = 0
  feedBoost = 0
  museShield = 0
  delegate = 0
  pro = 0
  armor = 0
  ward = 0
  banned = false
  shield = 0
  reward = 0
  reflect = 0
  nextBoost = false
  boosted = false
  intercept = false
  drain = 0
  drainTarget = false
  aim?: { x: number; z: number }
  follow = 0
  recovery = 0
  throwAge = 0
  dashDir = 0
  airDir = 0
  jumping = false
  landing = 0
  cast = 0
  guard = false
  guardTap = -999
  sprinting = false
  stride = 0
  heading: Direction | 0 = 0
  // Travel facing is independent of the target used for directional attacks.
  // Releasing the stick or passing the opponent doesn't snap the sprite around.
  get look(): Direction {
    return (!this.model && this.heading) || this.dir
  }
  crouch = false
  mistake = 0
  trace: Snapshot[] = []
  recorded: Snapshot['events'] = []
  held = new Set<string>()
  buffer: { key: Button; until: number; direction?: CommandDirection }[] = []
  dashUntil = 0
  taps = [-999, -999]
  dashRequest = 0
  constructor(id: number, index: number) {
    this.id = id
    this.index = index
    this.x = index === 0 ? 335 : 945
    this.dir = index === 0 ? 1 : -1
    this.hp = this.data.hp
  }
  get data() {
    return fighters[this.id]
  }
  get skill(): Special | undefined {
    return this.move && isSpecial(this.move) ? this.data.specials[slot[this.move]] : undefined
  }
  get attack(): Move | undefined {
    if (!this.move) return undefined
    if (this.directional) return this.directional
    return isSpecial(this.move) ? this.skill : this.data.basics[this.move]
  }
  get releaseFrame() {
    const m = this.attack!
    return m.startup + m.active + (this.skill ? m.recovery : Math.floor(m.recovery * 0.75))
  }
  get grounded() {
    return this.y >= GROUND
  }
  get back() {
    return this.dir === 1 ? 'left' : 'right'
  }
  get speed() {
    return (
      (this.slow ? 0.75 : 1) *
      (this.haste ? 1.13 : 1) *
      (this.feedBoost ? 1.2 : 1) *
      (this.pro ? 1.25 : 1) *
      (this.caffeine ? 1.18 : 1) *
      this.data.speed
    )
  }
  get recordsAttacks() {
    return this.data.specials.some((s) => s.technique === 'rhythm')
  }
  get statuses(): string[] {
    const b: string[] = []
    if (this.banned) b.push('封号中')
    if (this.controlGuard) b.push('免控')
    if (this.resolveBuff) b.push('高韧')
    if (this.ward) b.push('法典护甲')
    if (this.protection) b.push('脱身保护')

    if (this.fracture) b.push('破甲')
    if (this.slow) b.push('减速')
    if (this.jam) b.push('封能')
    if (this.silence) b.push('沉默')
    if (this.agree) b.push('附和')
    if (this.busy) b.push('缓存')
    if (this.rewind) b.push('回档')
    if (this.thinking) b.push('思考')
    if (this.coffee) b.push('待取餐')
    if (this.caffeine) b.push('咖啡因')
    if (this.laugh) b.push('笑场')
    if (this.mesh) b.push('3D 墙')
    if (this.root) b.push('定身')
    if (this.mark) b.push('Z 易伤')
    if (this.armor) b.push('霸体')
    if (this.shield) b.push('宪法护盾')
    if (this.drain) b.push('算力吞噬')
    if (this.haste) b.push('双瞳同步')
    if (this.feedBoost) b.push('流量加热')
    if (this.museShield) b.push('助手护盾')
    if (this.delegate) b.push('后台接管')
    if (this.meal) b.push('带薪干饭')
    if (this.follow) b.push('代打中')
    if (this.recordsAttacks && this.assist) b.push('回放中')
    if (this.reflect) b.push('太极反弹')
    if (this.nextBoost) b.push('最优解')
    if (this.reward) b.push('RL ×' + this.reward)
    if (this.pro) b.push('超频')
    return b
  }
  anim(pose: string, phase = 0) {
    if (pose !== 'walk') this.sprinting = false
    if (pose !== 'walk' && pose !== 'dash' && pose !== 'idle' && pose !== 'jump') this.heading = 0
    else if (!this.heading && !this.model) this.heading = this.dir
    if (this.pose !== pose) {
      this.pose = pose
      this.frame = 0
    }
    this.phase = clamp(phase, 0, 1)
  }
  stopAttack() {
    this.directional = undefined
    this.aim = undefined
    this.move = null
    this.runningBlow = false
    this.chargeFrames = this.observed = this.thinking = 0
    this.moveAge = this.stepProgress = 0
    this.started = false
    this.connected = false
    this.dash = 0
    this.armor = 0
    this.shield = 0
    this.boosted = false
  }
}

export class Battle {
  players!: [Player, Player]
  mode: Mode
  sound: (name: string) => void
  tick = 0
  shake = 0
  round = 1
  wins = [0, 0]
  state: 'intro' | 'fight' | 'cutin' | 'ko' | 'end' = 'intro'
  age = 0
  summoner = 0
  winner = -1
  private practiceMode = 0
  get dummy() {
    return this.practiceMode
  }
  set dummy(value: number) {
    if (this.mode === 'training' && this.practiceMode !== value) {
      this.players[1].meter = value === 2 ? 25 : 100
    }
    this.practiceMode = value
  }
  effects: Effect[] = []
  hitstop = 0
  mates?: [Player, Player]
  private bots: CPU[] = []
  private rng = 47
  get roster(): Player[] {
    return this.mates ? [...this.players, ...this.mates] : this.players
  }
  get caster() {
    return this.roster[this.summoner]
  }
  private get living() {
    return this.roster.filter((p) => !p.fallen)
  }
  private cpu!: CPU
  private difficulty: number
  private clock = 0
  private deferred: { frame: number; run: () => void }[] = []
  private ids: [number, number]
  private readonly humanSeats?: readonly boolean[]
  get time() {
    return this.mode === 'training' ? 99 : Math.max(0, 99 - Math.floor(this.clock / 60))
  }
  // Resolve from the settled round, after simultaneous hits, partners and healing.
  // An online duel may hold the last frame in 'end' until both peers catch up.
  get finisher(): Player | undefined {
    if ((this.state !== 'ko' && this.state !== 'end') || this.mode === 'training' || this.mates) return
    if (this.winner < 0 || !this.time || this.players[1 - this.winner].hp > 0) return
    return this.players[this.winner]
  }
  constructor(
    ids: [number, number],
    mode: Mode,
    difficulty: number,
    sound: (name: string) => void = () => {},
    private mateIds?: [number, number],
    public teamMode?: TeamMode,
    humanSeats?: readonly boolean[],
  ) {
    if (humanSeats) {
      if (mode !== 'vs' || teamMode !== 'rival' || !mateIds || humanSeats.length !== 4)
        throw new Error('Online team battles require a four-seat roster')
      // Snapshot the room at match start. A new round resets control, even
      // after a human took over their CPU teammate in the previous round.
      this.humanSeats = humanSeats.slice()
    }
    this.ids = ids
    this.mode = mode
    this.sound = sound
    this.difficulty = difficulty
    this.start()
  }
  /** One-shot rewind point for an unconfirmed network frame. Effect callbacks
   * keep references to the original fighters and emitters. Restore those same
   * objects, including the previous round's objects if we crossed its boundary.
   * Replay samples and scheduled commands are immutable once appended. */
  checkpoint(): () => void {
    if (this.mode !== 'vs') throw new Error('Only versus battles can rewind')
    const saved = {
      ...this,
      wins: this.wins.slice(),
      effects: this.effects.slice(),
      deferred: this.deferred.slice(),
    }
    const undoAI = this.bots.map((cpu) => cpu.checkpoint())
    const actors = this.roster.flatMap((p) => (p.ally ? [p, p.ally] : [p]))
    const players = actors.map((p) => ({
      ...p,
      cooldowns: p.cooldowns.slice(),
      held: new Set(p.held),
      buffer: p.buffer.map((b) => ({ ...b })),
      taps: p.taps.slice(),
      trace: p.trace.slice(),
      recorded: p.recorded.slice(),
    }))
    const effects = this.effects.map((e) => ({ ...e }))
    return () => {
      Object.assign(this, saved)
      for (const restore of undoAI) restore()
      for (let i = 0; i < players.length; i++) Object.assign(actors[i], players[i])
      for (let i = 0; i < effects.length; i++) {
        const effect = this.effects[i],
          data = effects[i]
        // Remove optional fields added by the discarded branch.
        for (const k of Object.keys(effect)) if (!(k in data)) delete effect[k as keyof Effect]
        Object.assign(effect, data)
      }
    }
  }
  private start() {
    this.players = [new Player(this.ids[0], 0), new Player(this.ids[1], 1)]
    this.cpu = new CPU(this.difficulty)
    this.players[0].pilot = 0
    if (this.mode === 'vs' && (!this.teamMode || this.teamMode === 'rival')) this.players[1].pilot = 1
    if (this.teamMode && this.mateIds) {
      this.mates = [new Player(this.mateIds[0], 0), new Player(this.mateIds[1], 1)]
      this.rng = 0x763a4200 + this.round
      this.bots = Array.from(
        { length: 4 },
        () =>
          new CPU(this.difficulty, () => {
            this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0
            return this.rng / 4294967296
          }),
      )
      for (const i of [0, 1] as const) {
        const p = this.players[i],
          m = this.mates[i]
        p.z = 42
        m.z = -44
        m.x = p.x - p.dir * 104
        m.mate = true
        if (!i && this.teamMode === 'coop') m.pilot = 1
      }
      if (this.humanSeats) {
        // Stable network order: blue, red, blue teammate, red teammate.
        const roster = this.roster
        for (const seat of [0, 1, 2, 3] as const)
          roster[seat].pilot = this.humanSeats[seat] ? seat : undefined
      }
    }
    this.effects = []
    this.deferred = []
    this.hitstop = this.shake = this.tick = this.clock = this.age = 0
    this.winner = -1
    this.state = 'intro'
    if (this.mode === 'training') {
      this.players[0].meter = 100
      this.players[1].meter = this.dummy === 2 ? 25 : 100
      this.state = 'fight'
      this.players[0].x = 476
      this.players[1].x = 804
    } else this.sound('round')
  }
  resetTraining() {
    if (this.mode === 'training') this.start()
  }
  opponent(p: Player, x = p.x, z = p.z): Player {
    const q = this.players[1 - p.index],
      r = this.mates?.[1 - p.index]
    if (!r || r.fallen || r.hp <= 0) return q
    if (q.fallen || q.hp <= 0) return r
    const distance = (f: Player) => Math.hypot(x - f.x, (z - f.z) * 2.5) + (Math.abs(z - f.z) > 34 ? 85 : 0)
    return distance(r) < distance(q) ? r : q
  }
  // Recompute before commands and after movement / KOs. No lingering silence
  // when stepping out of the circle, and allied Claudes never lock teammates.
  private refreshFields() {
    const roster = this.roster
    for (const p of roster)
      p.banned =
        p.hp > 0 && roster.some((o) => o.hp > 0 && !o.fallen && o.ally && inBanField(o.ally, p, roster))
  }
  private fx(p: Player, kind: string, x: number, y: number, life: number, extra: Partial<Effect> = {}) {
    const e: Effect = { owner: p.index, mate: p.mate, kind, x, y, z: p.z, dir: p.dir, age: 0, life, ...extra }
    this.effects.push(e)
    return e
  }
  private warn(p: Player, x: number, z: number, rx: number, rz: number, delay: number) {
    return this.fx(p, 'warning', x, GROUND, delay + 1, { z, rx, rz })
  }
  private readonly passive: PassiveHooks = {
    add: (p, n) => this.add(p, n),
    cue: (p, text) => {
      // Replace the priming icon if the benefit is consumed immediately.
      for (const e of this.effects)
        if (e.kind === 'passive' && e.owner === p.index && e.mate === p.mate) e.life = 0
      const marker = this.fx(p, 'passive', p.x, p.y, 54, { text })
      marker.update = (e, actor) => {
        e.x = actor.x
        e.y = actor.y
        e.z = actor.z
        e.dir = actor.dir
      }
    },
  }
  private label(p: Player, text: string) {
    this.fx(p, 'label', clamp(p.x, 166, 1114), Math.max(190, p.y - 285), 54, { text })
  }
  private after(ticks: number, run: () => void) {
    if (ticks === 0) run()
    else this.deferred.push({ frame: this.clock + ticks, run })
  }
  private add(p: Player, n: number) {
    if (n > 0 && p.jam) n *= 0.5
    if (p.meter < 100 && p.meter + n >= 100) this.sound('ready')
    p.meter = clamp(p.meter + n, 0, 100)
  }
  private input(p: Player, keys: Set<string>) {
    // Queue actual press edges in order. Two followups are enough for a fast
    // jab → low kick → cross, while an old whiff cannot fire a long macro.
    for (const key of actions) {
      if (!keys.has(key) || p.held.has(key)) continue
      if (p.buffer.length >= 3) p.buffer.shift()
      // A second jab tapped as soon as its key is released must survive
      // through the new repeat window. Keep other early whiffs short.
      const keep = key === 'lp' && p.move === 'lp' ? 12 : 10
      const direction =
        p.grounded && key !== 'up' && key !== 'summon' && !isSpecial(key)
          ? readDirection(keys, p.dir)
          : undefined
      p.buffer.push({ key, until: this.clock + Math.max(keep, p.cast), ...(direction ? { direction } : {}) })
    }
    const blocking = keys.has('guard') || keys.has('down')
    if (blocking && !p.held.has('guard') && !p.held.has('down')) p.guardTap = this.clock
    // A sprint can reverse as often as needed without banking a double tap.
    if (keys.has('run') || blocking) {
      p.taps[0] = p.taps[1] = -999
      p.dashRequest = 0
    } else
      for (const [i, key] of ['left', 'right'].entries()) {
        if (keys.has(key) && !p.held.has(key)) {
          if (this.clock - p.taps[i] <= 14) {
            p.dashRequest = i ? 1 : -1
            p.dashUntil = this.clock + 5
          }
          p.taps[i] = this.clock
        }
      }
    if (p.locked && keys.has(p.x < this.opponent(p).x ? 'left' : 'right')) p.retreatUntil = this.clock + 6
    p.held = new Set(keys)
  }
  private controllers(inputs: readonly Set<string>[]) {
    for (const p of this.roster) if (p.pilot !== undefined && !p.fallen) this.input(p, inputs[p.pilot])
  }
  step(inputs: readonly Set<string>[]) {
    if (this.state === 'end') return
    this.shake = Math.max(0, this.shake - 0.7)
    if (this.state === 'ko') {
      this.age++
      const finisher = this.finisher
      // Hold the winning move at its actual contact pose while the victim
      // launches. We only integrate motion here, never another attack.
      if (finisher && this.age === finishAction) {
        finisher.stopAttack()
        finisher.anim('win')
      }
      if (finisher ? advanceFinish(this.age) : this.age % 3 === 0 || this.age > 72) {
        this.tick++
        for (const p of this.living) {
          p.frame++
          p.flash = Math.max(0, p.flash - 1)
          this.physics(p)
          if (p !== finisher || this.age >= finishAction) p.phase = Math.min(1, p.frame / 18)
        }
        this.effects = this.effects.filter((e) => ++e.age < e.life)
      }
      if (this.age >= (finisher ? finishFrames : ordinaryKoFrames)) {
        if (this.mode === 'training') {
          this.resetTraining()
        } else if (this.winner >= 0 && this.wins[this.winner] >= 2) {
          this.state = 'end'
          this.age = 0
        } else {
          this.round++
          this.start()
        }
      }
      return
    }
    if (this.state === 'intro') {
      if (this.age < 65) {
        this.tick++
        this.age++
        for (const p of this.living) p.frame++
        if (this.age >= 60) this.controllers(inputs)
        return
      }
      // Execute the first move on the very frame FIGHT! appears.
      this.state = 'fight'
      this.age = -1
      this.sound('fight')
    }
    if (this.state === 'cutin') {
      this.age++
      if (this.age >= 67) this.controllers(inputs)
      if (this.age >= 72) {
        this.state = 'fight'
        this.age = 0
        this.castAssist(this.caster)
        this.refreshFields()
      }
      return
    }
    const [one, two] = this.players
    this.controllers(inputs)
    if (this.hitstop > 0) {
      this.hitstop--
      return
    }
    this.tick++
    this.age++
    this.clock++
    this.refreshFields()
    if (this.mates) {
      this.roster.forEach((p, i) => {
        if (!p.fallen && p.pilot === undefined)
          this.input(p, this.bots[i].act(p, this.opponent(p), this.effects))
      })
    } else if (this.mode === 'ai' || (this.mode === 'training' && this.dummy === 2)) {
      this.input(two, this.cpu.act(two, one, this.effects))
    } else if (this.mode === 'training') {
      const keys = new Set<string>()
      if (this.dummy === 1) {
        keys.add('guard')
        if (
          ((one.directional ? one.directional.level === 'low' : one.move === 'lk') && one.grounded) ||
          this.effects.some(
            (e) =>
              e.kind === 'car' ||
              e.kind === 'vacuum' ||
              e.kind === 'banana' ||
              (e.kind === 'slides' && e.text === '3'),
          )
        )
          keys.add('down')
      }
      this.input(two, keys)
    }
    // Resolve both defenders' escape requests before either new attack.
    for (const p of this.living) {
      tickPassive(p)
      this.resolvePressure(p)
    }
    for (const p of this.living) this.advance(p)
    for (const p of this.living) {
      this.act(p)
      if ((this.state as string) === 'cutin') return
    }
    for (const p of this.living) this.physics(p)
    const active = this.living
    for (let i = 0; i < active.length; i++)
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i],
          b = active[j]
        if (a.index !== b.index) this.separate(a, b)
        else if (Math.abs(a.x - b.x) < 82 && Math.abs(a.z - b.z) < 39) {
          const dir = a.z >= b.z ? 1 : -1
          a.z = clamp(a.z + dir * 2, -88, 88)
          b.z = clamp(b.z - dir * 2, -88, 88)
        }
      }
    for (const p of active) if (p.ally) this.drivePartner(p, p.ally)
    const due = this.deferred.filter((job) => job.frame <= this.clock)
    this.deferred = this.deferred.filter((job) => job.frame > this.clock)
    for (const job of due) job.run()
    // Effects added by another effect or a melee attack begin on the following tick.
    for (const e of this.effects.slice()) {
      const p = e.mate && this.mates ? this.mates[e.owner] : this.players[e.owner]
      if (++e.age <= e.life) e.update?.(e, p, this.opponent(p, e.dropX ?? e.x, e.z))
    }
    // Resolve both normal hitboxes from the same frame before applying
    // hitstun. A simultaneous exchange should not inherently favor 1P.
    const normals: [Player, Strike, Player][] = []
    const order = active
      .slice()
      .sort(
        (p, q) =>
          Number(q.skill?.technique === 'constitution') - Number(p.skill?.technique === 'constitution'),
      )
    for (const p of order) if (p.move && p.hp > 0) this.execute(p, normals)
    for (const [p, a, q] of normals) this.land(p, a, q)
    for (const p of active) if (p.ally) this.partnerHit(p, p.ally)
    this.refreshFields()
    this.effects = this.effects.filter((e) => e.age < e.life)
    for (const p of this.living) {
      if (p.meal && --p.meal === 0) {
        p.hp = Math.min(p.hp + Math.round(p.data.hp * 0.2), p.data.hp)
        this.add(p, 40)
        this.sound('heal')
        this.label(p, '干饭真香！HP+20% 算力+40%')
      }
      if (p.recordsAttacks) {
        p.trace.push({ x: p.x, y: p.y, z: p.z, dir: p.dir, pose: p.pose, phase: p.phase, events: p.recorded })
        if (p.trace.length > 240) p.trace.shift()
        p.recorded = []
      }
      if (this.mode === 'training') {
        if (!p.assist && !p.cast && (p.index === 0 || this.dummy !== 2)) p.meter = 100
        // Sparring has a full life bar per attempt. Passive dummies still
        // refill between strings so practicing a combo is never interrupted.
        if (this.dummy !== 2) {
          p.hp = Math.max(1, p.hp)
          if (!p.recovery && !p.stun && !p.root) p.hp = p.data.hp
        }
      }
    }
    if (this.mates) {
      for (const p of active)
        if (p.hp <= 0) {
          const survivor = p.mate ? this.players[p.index] : this.mates[p.index]
          p.fallen = true
          p.specialTimer = p.combo = p.comboClock = 0
          this.effects = this.effects.filter(
            (e) =>
              e.owner !== p.index ||
              e.mate !== p.mate ||
              ['hit', 'heavy', 'blast', 'dust', 'label'].includes(e.kind),
          )
          p.stopAttack()
          p.ally = undefined
          this.fx(p, 'blast', p.x, p.y - 90, 26)
          this.label(p, p.data.short + ' 退场')
          if (p.pilot !== undefined && survivor.hp > 0 && survivor.pilot === undefined) {
            survivor.pilot = p.pilot
            survivor.buffer = []
            survivor.held.clear()
            survivor.taps = [-999, -999]
            this.label(survivor, p.pilot + 1 + 'P 接管')
          }
          p.pilot = undefined
        }
      if (!this.time || this.teamHealth(0) === 0 || this.teamHealth(1) === 0) this.ko()
    } else if (one.hp <= 0 || two.hp <= 0 || this.time === 0) this.ko()
  }
  teamHealth(i: number) {
    const p = this.players[i],
      mate = this.mates?.[i]
    return mate ? (p.hp + mate.hp) / (p.maxHp + mate.maxHp) : p.hp / p.maxHp
  }
  private ko() {
    const delta = this.teamHealth(0) - this.teamHealth(1)
    this.winner = delta > 0 ? 0 : delta < 0 ? 1 : -1
    if (this.winner >= 0 && this.mode !== 'training') this.wins[this.winner]++
    this.state = 'ko'
    this.age = 0
    this.shake = 15
    const finisher = this.finisher
    this.sound(finisher ? 'finish' + finisher.id : 'ko')
    this.effects = this.effects.filter((e) => ['hit', 'heavy', 'blast', 'dust'].includes(e.kind))
    for (const p of this.living) {
      p.throwAge = 0
      if (p === finisher) continue
      p.stopAttack()
      p.anim(p.index === this.winner ? 'win' : 'ko')
      if (p.index !== this.winner && !p.hp) {
        p.vy = -11
        p.vx = -p.dir * 9
      }
    }
  }
  private resolvePressure(p: Player) {
    const attacker = this.roster[p.lastAttacker] ?? this.opponent(p)
    if (!p.locked) {
      if (p.pressureAge && ++p.freeTicks >= 10) p.clearPressure()
      return
    }
    p.freeTicks = 0
    p.pressureAge++
    const back = p.x < attacker.x ? 'left' : 'right'
    const jump = p.held.has('up') || p.buffer.some((b) => b.key === 'up' && b.until >= this.clock)
    const manual = p.canEscape && (jump || p.held.has(back) || p.retreatUntil >= this.clock)
    // A scripted attack is still one move, but it cannot override the time
    // limit. Repeated jabs and chained moves may trip the safeguard earlier.
    const repeat = p.consecutiveJabs >= 3 || p.pressureMoves >= 4
    const automatic = p.pressureAge >= controlLimit || repeat
    if (!manual && !automatic) return
    // Preserve the short escape window for manual breaks and stacked attacks.
    // A single sustained skill loses control but can still hit its original area.
    const breakCombo = manual || repeat || p.pressureMoves > 1
    if (automatic) {
      p.slow = 0
      // Unlike the short escape invulnerability, this stays on when the
      // player attacks. advance() consumes the first tick immediately.
      p.controlGuard = Math.max(p.controlGuard, immunityDuration + 1)
    }
    p.clearPressure()
    p.escapes++
    onEscape(p, this.passive)
    p.stun = p.guardstun = p.root = p.throwAge = p.flash = p.cast = 0
    p.dashRequest = p.landing = 0
    p.taps = [-999, -999]
    // No stored attack or stale double-tap should spend the escape window.
    p.buffer.length = 0
    if (jump && p.grounded) p.buffer.push({ key: 'up', until: this.clock + 1 })
    p.vx = 0
    p.vy = p.grounded ? 0 : Math.max(0, p.vy)
    p.airDir = 0
    p.dir = p.x < attacker.x ? 1 : -1
    if (breakCombo) {
      p.protection = 25 // decremented once below, then 24 playable ticks
      p.inv = Math.max(p.inv, p.protection)
      p.vx = -p.dir * 5
      attacker.combo = attacker.comboClock = 0
      attacker.connected = false
      if (!attacker.controlGuard && Math.abs(attacker.x - p.x) < 265 && Math.abs(attacker.z - p.z) < 55) {
        // The attacker takes the larger share of pushback near a wall.
        const room = p.dir === 1 ? p.x - 62 : 1218 - p.x
        attacker.vx = p.dir * (room < 55 ? 21 : 15)
      }
    }
    this.fx(p, automatic ? 'breakout' : 'perfect', p.x, p.y - 111, 19)
    this.fx(p, 'dust', p.x, p.y, 12)
    this.label(p, automatic ? '解控！免控 ' + immunityDuration / 60 + 's' : '脱身！')
    this.sound('perfect')
  }
  private advance(p: Player) {
    const q = this.opponent(p)
    p.frame++
    for (let i = 0; i < 4; i++) if (p.cooldowns[i]) p.cooldowns[i]--
    for (const key of [
      'flash',
      'attackRest',
      'ward',
      'fracture',
      'slow',
      'jam',
      'protection',
      'landing',
      'stun',
      'guardstun',
      'inv',
      'root',
      'silence',
      'mark',
      'haste',
      'feedBoost',
      'museShield',
      'delegate',
      'pro',
      'follow',
      'reflect',
      'assist',
      'recovery',
      'mistake',
      'cast',
      'specialTimer',
      'throwAge',
      'busy',
      'resolveBuff',
      'controlGuard',
      'rewind',
      'laugh',
      'coffee',
      'caffeine',
      'mesh',
      'thinking',
      'agree',
    ] as const) {
      if (p[key] > 0) p[key]--
    }
    if (p.comboClock > 0 && --p.comboClock === 0) p.combo = 0
    if (!p.follow) p.intercept = false
    if (p.drain > 0 && --p.drain % 60 === 0) {
      const victim = (p.drainTarget && this.mates ? this.mates : this.players)[1 - p.index]
      if (victim.hp <= 0 || victim.fallen) p.drain = 0
      else {
        const n = Math.min(victim.meter, 15)
        this.add(victim, -n)
        this.add(p, n)
        if (n > 0) this.label(p, '+' + Math.round(n) + '%')
      }
    }
    if (!p.move && !p.stun && !p.root && !p.dash && !p.guardstun) p.dir = p.x <= q.x ? 1 : -1
    if (this.clock % 60 === 0) this.add(p, 1)
    if (p.move) {
      const m = p.attack!
      const speed = (1 + 0.1 * p.reward) * (p.haste ? 1.13 : 1) * (p.laugh ? 0.75 : 1)
      // Camera cuts and speculative punches use delayed callbacks. Once
      // released, keep the actor on their clock even under a speed buff.
      const syncedVolley = ['slides', 'mergeRain', 'labelBox', 'rollbackPatch', 'flipKick'].includes(p.skill?.technique ?? '')
      const scheduled = syncedVolley || p.skill?.technique === 'longtake' || p.skill?.technique === 'decode'
      const before = p.moveAge
      const delta = speed * (p.pro && p.moveAge >= m.startup + m.active ? 2 : 1)
      // Charge windows run on the combat clock. Speed buffs cannot skip counterplay.
      // MoE may release after its tap startup or fire automatically at the cap.
      const charging = p.skill
      if (charging?.charge && p.charging) {
        p.chargeFrames++
        const holding = charging.hold && p.held.has(p.move!) && p.chargeFrames < charging.charge
        p.moveAge = Math.min(m.startup - (holding ? 1 : 0), p.chargeFrames)
      } else if (scheduled && !p.started) p.moveAge = Math.min(m.startup, p.moveAge + delta)
      else if (scheduled && (p.moveAge < m.startup + m.active || syncedVolley)) p.moveAge++
      else p.moveAge += delta
      // Count from the original movement window, even when no direction is
      // held. Walking, guarding or dashing cannot skip the extra spacing.
      if (before < p.releaseFrame && p.moveAge >= p.releaseFrame) {
        p.attackRest = p.move === 'hp' || p.move === 'hk' ? 5 : 4
      }
      if (p.moveAge >= m.startup + m.active + m.recovery) p.stopAttack()
    }
    p.guard = p.crouch = p.sprinting = false
  }
  private act(p: Player) {
    const q = this.opponent(p)
    const dash = this.clock <= p.dashUntil ? p.dashRequest : 0
    if (!dash) p.dashRequest = 0
    const x = Number(p.held.has('right')) - Number(p.held.has('left'))
    const z = Number(p.held.has('south')) - Number(p.held.has('north'))
    const diagonal = x && z ? 0.75 : 1
    const low = p.held.has('down')
    const blocking = low || p.held.has('guard')
    if (p.stun || p.root) {
      p.anim('hit')
      return
    }
    if (p.guardstun) {
      p.guard = true
      p.crouch = low
      p.anim(low ? 'lowguard' : 'guard')
      return
    }
    if (p.cast || p.meal) {
      p.anim('cast', 0.45)
      return
    }
    if (p.buffer.length) p.buffer = p.buffer.filter((press) => press.until >= this.clock)
    // A confirmed hit can still link to a stronger move. Leave three extra
    // frames of follow-through before the next strike, four for repeat jabs.
    for (let i = 0; i < p.buffer.length; i++) {
      const { key: k, direction } = p.buffer[i]
      if (k === 'up' && !p.grounded) continue
      if (p.move) {
        const m = p.move,
          skill = p.skill
        const lastBeat = skill?.cancelToNormal ? (skill.count! - 1) * skill.spacing! : 0
        const link =
          p.connected &&
          p.moveAge >= p.attack!.startup + lastBeat + 4 &&
          (priorities[k] > priorities[m] ||
            (skill?.cancelToNormal && p.contacts === skill.count && k !== 'up' && !isSpecial(k)) ||
            (k === 'lp' && m === 'lp' && p.moveAge >= 13))
        if (!link) {
          if (p.moveAge < p.releaseFrame || (k !== 'up' && p.attackRest)) continue
          p.stopAttack()
        }
      } else if (k !== 'up' && p.attackRest) continue
      p.buffer.splice(0, i + 1)
      i = -1
      if (k === 'up') {
        p.vy = -21.5
        p.jumping = true
        p.landing = p.dashRequest = 0
        p.airDir = x
        if (x) p.heading = x > 0 ? 1 : -1
        p.dash = 0
        this.sound('jump')
        this.fx(p, 'dust', p.x, GROUND, 16)
        break
      }
      if (p.banned && (isSpecial(k) || k === 'summon')) {
        if (!p.mistake) {
          this.label(p, '封号中 · 离开橙圈')
          p.mistake = 32
        }
        continue
      }
      const special = isSpecial(k) ? p.data.specials[slot[k]] : undefined
      if (isSpecial(k) && p.cooldowns[slot[k]] > 0) {
        if (p.cooldowns[slot[k]] <= 9) {
          p.buffer.unshift({ key: k, until: this.clock + 9 })
          break
        }
        if (!p.mistake) {
          this.label(p, '冷却 ' + (p.cooldowns[slot[k]] / 60).toFixed(1) + 's')
          p.mistake = 24
        }
        continue
      }
      if (k === 'summon' && p.ally && (p.ally.hp > 0 || p.ally.pose === 'ko')) {
        if (!p.mistake) {
          this.label(p, '队友在场')
          p.mistake = 32
        }
        continue
      }
      const cost = k === 'summon' ? 100 : (special?.cost ?? 0)
      if (special && occupied(p, special)) {
        if (!p.mistake) {
          this.label(p, '正在运行')
          p.mistake = 30
        }
        continue
      }
      if (cost && (p.silence || p.meter < cost || (k === 'summon' && p.assist > 0))) {
        if (!p.mistake) {
          this.label(p, p.silence ? '沉默中' : p.assist && k === 'summon' ? '助战中' : '需要 ' + cost + '%')
          p.mistake = 45
        }
        continue
      }
      // Starting an attack spends remaining escape protection.
      if (p.protection) {
        if (p.inv === p.protection) p.inv = 0
        p.protection = 0
      }
      this.add(p, -cost)
      if (p.connected) {
        // The next explicit input survives its predecessor's startup.
        for (const press of p.buffer) press.until = Math.max(press.until, this.clock + 10)
      }
      const runningBlow = k === 'hp' && p.dash > 0 && p.dashDir === p.dir
      p.stopAttack()
      p.runningBlow = runningBlow
      if (runningBlow) this.fx(p, 'dust', p.x - p.dir * 30, p.y, 19)
      p.attackRest = 0
      p.dashRequest = 0
      p.frame = 0
      if (k === 'summon') {
        this.summoner = p.index + (p.mate ? 2 : 0)
        this.state = 'cutin'
        this.age = 0
        p.cast = 12
        for (const fighter of this.roster) {
          fighter.buffer.length = 0
          fighter.dashRequest = 0
          fighter.taps = [-999, -999]
        }
        p.anim('cast', 0.45)
        this.sound('summon')
        return
      }
      p.move = k
      if (direction && !isSpecial(k) && p.grounded && !runningBlow) {
        p.directional = getDirectionMove(direction, k, p.data.basics[k])
        p.lastDirectional = p.directional.name
        p.specialTimer = 46
      }
      p.hits = p.contacts = p.recordedBeats = 0
      p.sequence++
      if (special && isSpecial(k)) {
        afterSpend(p, this.passive)
        p.lastSpecial = slot[k]
        if (this.mode !== 'training' || (p.index === 1 && this.dummy === 2))
          p.cooldowns[p.lastSpecial] = special.cooldown ?? skillCooldowns[p.lastSpecial]
        p.lastDirectional = ''
        p.specialTimer = 100
        this.sound('special')
        p.boosted = p.nextBoost && special.damage > 0
        if (p.boosted) p.nextBoost = false
        const spec = special
        // Shadows commit on press. Ground warnings take their own snapshot at release.
        if (spec.technique === 'shadows') p.aim = { x: q.x, z: q.z }
        if (spec.technique === 'reason') {
          const first = q.sequence
          const cast = p.sequence
          p.thinking = spec.startup
          const cue = this.fx(p, 'reason', p.x, p.y - 119, spec.startup + 1)
          cue.update = (e) => {
            if (!p.thinking || p.sequence !== cast) {
              e.life = 0
              return
            }
            p.observed = Math.max(0, Math.min(3, q.sequence - first))
            e.text = String(p.observed)
          }
        }
        p.inv = Math.max(p.inv, spec.inv ?? 0)
        p.armor = spec.armor ?? 0
        if (spec.retreat) {
          p.vx = -p.dir * spec.retreat
          this.label(p, 'THINK')
        }
      } else if (!isSpecial(k)) this.sound(p.grounded ? swing[k] : 'air')
      break
    }
    if (p.move && (x || z || blocking || dash) && p.moveAge >= p.releaseFrame) p.stopAttack()
    if (p.move) {
      const m = p.attack!
      const t = p.moveAge - m.startup
      p.anim(
        m.pose,
        t < 0
          ? (0.45 * p.moveAge) / m.startup
          : t < m.active
            ? 0.45 + (t / m.active) * 0.1
            : 0.55 + (0.45 * (t - m.active)) / m.recovery,
      )
      const skill = p.skill
      if (skill) {
        if (t >= 0 && t < m.active) {
          // A shoulder check stops at impact. A flurry can chase the next
          // blow but never slides through a blocking or cornered opponent.
          if (skill.lunge && (!p.contacts || skill.spacing)) {
            const gap = (q.x - p.x) * p.dir
            p.x += p.dir * clamp(gap - 124, 0, skill.lunge)
          }
          if (skill.spacing) p.phase = 0.45 + ((t % skill.spacing) / skill.spacing) * 0.54
        }
      } else if (!p.grounded) {
        // A jump attack must not get a second ground step on landing.
        p.stepProgress = 1
        this.steerAir(p, x)
      } else {
        p.crouch = !!m.lowProfile && t < m.active
        if (p.directional) stepDirection(p, q, p.directional)
        else if (m.step && p.stepProgress < 1) {
          // Integrate the step by pose progress so haste and slowdown
          // change timing, never total distance. Stop at close quarters.
          const u = Math.min(1, (p.moveAge + 1) / m.startup)
          const progress = u * (0.5 + 0.5 * u)
          const travel = (progress - p.stepProgress) * (m.step + (p.runningBlow ? 42 : 0))
          p.stepProgress = progress
          p.x += p.dir * Math.min(travel, Math.max(0, (q.x - p.x) * p.dir - 120))
        }
      }
      return
    }
    if (p.grounded && p.vy >= 0) {
      p.dashRequest = 0
      if (dash && !p.dash) {
        p.dash = 12
        p.dashDir = dash
        this.sound('dash')
        this.fx(p, 'dust', p.x, GROUND, 15, { dir: dash })
      }
      if (p.dash) {
        p.dash--
        p.heading = p.dashDir > 0 ? 1 : -1
        const x0 = p.x, z0 = p.z
        p.x += p.dashDir * p.speed * 2.6 * (z ? 0.84 : 1)
        p.z = clamp(p.z + z * p.speed * 0.95, -88, 88)
        if (x0 !== clamp(p.x) || z0 !== p.z) onFastMove(p, this.passive)
        p.anim('dash')
        return
      }
      if (blocking) {
        p.guard = true
        p.crouch = low
        p.anim(low ? 'lowguard' : 'guard')
        return
      }
      if (x) p.heading = x > 0 ? 1 : -1
      // Immediate acceleration and braking. Keep depth foreshortening;
      // sprinting changes travel only, never strike or recovery timing.
      const running = p.held.has('run')
      const speed = p.speed * (running ? 1.6 : 1) * diagonal
      const x0 = p.x,
        z0 = p.z
      p.x = clamp(p.x + x * speed)
      p.z = clamp(p.z + z * 0.62 * speed, -88, 88)
      const distance = Math.hypot(p.x - x0, (p.z - z0) / 0.62)
      if (distance > 0) {
        p.stride = (p.stride + distance) % 144
        if (running) onFastMove(p, this.passive)
        p.sprinting = running
        p.anim('walk')
      } else p.anim('idle')
    } else {
      this.steerAir(p, x)
      p.anim('jump', clamp(0.5 + p.vy / 45, 0, 1))
    }
  }
  private steerAir(p: Player, x: number) {
    // Keep jump momentum through a punch or kick, with light air control.
    p.airDir = x ? p.airDir * 0.88 + x * 0.12 : p.airDir * 0.975
    p.x += p.speed * p.airDir
    const axis = Number(p.held.has('south')) - Number(p.held.has('north'))
    p.z = clamp(p.z + axis * p.speed * 0.33, -88, 88)
  }
  private physics(p: Player) {
    if (p.throwAge) {
      const q = this.roster[p.lastAttacker] ?? this.opponent(p)
      const theta = (p.throwAge / 14) * Math.PI
      p.x = clamp(q.x - Math.cos(theta) * 105 * q.dir)
      p.z = q.z
      p.y = GROUND - 240 * Math.sin(theta)
      if (p.throwAge === 1) {
        p.y = GROUND
        p.vx = -q.dir * 11
        p.vy = -7
        this.fx(p, 'dust', p.x, GROUND, 20)
        this.shake = 10
        this.sound('heavy')
      }
      return
    }
    p.x = clamp(p.x + p.vx)
    p.vx *= p.grounded ? 0.825 : 0.91
    if (Math.abs(p.vx) < 0.1) p.vx = 0
    p.y = clamp(p.y + p.vy, 272, GROUND)
    if (p.y === 272) p.vy = Math.max(0, p.vy)
    p.vy = p.grounded ? 0 : p.vy + 1
    if (p.grounded) {
      p.airDir = 0
      if (p.jumping && !p.stun && !p.throwAge && this.state === 'fight') {
        p.landing = 5
        if (p.pose === 'jump') p.anim('idle')
        this.sound('land')
        this.fx(p, 'dust', p.x, GROUND, 11)
      }
      p.jumping = false
    }
  }
  private separate(a: Player, b: Player) {
    if (Math.abs(a.y - b.y) > 146 || a.throwAge || b.throwAge) return
    // Leave room for both stances even when the opponent is at the wall.
    const dz = Math.abs(a.z - b.z)
    if (dz >= 48) return
    const space =
      Math.max(120, (a.data.hurtbox.width + b.data.hurtbox.width) / 2) * Math.sqrt(1 - (dz / 48) ** 2)
    const dist = Math.abs(b.x - a.x)
    if (dist >= space) return
    const [left, right] = a.x < b.x ? [a, b] : [b, a]
    left.x = clamp(left.x - (space - dist) / 2, 62, 1218 - space)
    right.x = left.x + space
  }

  // A common hit resolver for normals, throws, projectiles, timed bursts and replays.
  // Returns true for an actual hit (not a block or counter).
  private strike(p: Player, a: Strike, q = this.opponent(p)): boolean {
    if (p.fallen || q.fallen) return false
    if (q.inv || q.hp <= 0) return false
    const dir = a.dir ?? (p.x < q.x ? 1 : -1)
    const impactX = q.x - dir * clamp(Math.abs(p.x - q.x) - 130, 3, 34)
    const impactY = q.y - (a.level === 'low' ? 60 : a.level === 'high' ? 166 : q.crouch ? 93 : 145)
    if (q.meal) {
      q.meal = q.assist = q.cast = 0
      q.inv = 20
      const helper = this.effects.find((e) => e.owner === q.index && e.mate === q.mate && e.kind === 'assist')
      if (helper) helper.life = 0
      this.label(q, '敢抢我白米饭？！')
      const { x, z } = p
      const retaliate = () => {
        if (q.fallen || !q.hp) return
        this.fx(q, 'whale', x, GROUND - 110, 54, { z })
        if (inZone(p, x, z, 124, 41))
          this.strike(q, { damage: 330, stun: 35, push: 24, launch: 17, bypass: true, heavy: true }, p)
      }
      if (Math.abs(q.x - x) < 192 && Math.abs(q.z - z) <= 40) retaliate()
      else {
        this.warn(q, x, z, 124, 41, 24)
        this.after(24, retaliate)
      }
      return false
    }
    if (q.shield && !a.bypass) {
      const counter = q.skill!
      q.stopAttack()
      q.inv = 12
      this.fx(q, 'perfect', impactX, impactY, 22)
      // Distant projectiles can be parried, but a shockwave cannot cross the map.
      if (Math.abs(q.x - p.x) <= counter.hitbox.reach + 50 && Math.abs(q.z - p.z) <= 40) {
        this.label(q, '不合规！已封号！')
        this.strike(q, { ...counter, bypass: true, heavy: true, status: 'fracture' }, p)
      }
      return false
    }
    const guard =
      q.guard &&
      q.grounded &&
      !q.move &&
      !q.cast &&
      !q.dash &&
      !q.root &&
      !q.stun &&
      (q.held.has('guard') || q.held.has('down')) &&
      dir === -q.dir
    const blocked =
      guard && !a.bypass && (a.level === 'low' ? q.crouch : a.level === 'high' ? !q.crouch : true)
    // Resolve shortens only incoming effects. Existing timers never change retroactively.
    const resolve = q.resolveBuff ? 0.5 : 1
    if (blocked) {
      p.combo = p.comboClock = 0
      const perfect = this.clock - q.guardTap <= 6
      q.guardstun = q.controlGuard ? 0 : Math.round((perfect ? 5 : 11) * resolve)
      q.anim(q.crouch ? 'lowguard' : 'guard')
      if (!q.controlGuard) q.vx = dir * a.push * (perfect ? 0.09 : 0.48)
      onBlock(p, q, a, perfect, this.passive)
      if (!perfect && !a.basic) {
        const before = q.hp
        q.hp = Math.max(1, q.hp - Math.ceil(a.damage * 0.075))
        q.recovery = 120
        afterDamage(q, before, this.passive)
      }
      this.add(q, perfect ? 19 : 5)
      if (a.basic) this.add(p, 5 * p.data.gain)
      this.sound(perfect ? 'perfect' : 'block')
      this.fx(q, perfect ? 'perfect' : 'block', impactX, impactY, 18)
      if (perfect) this.label(q, 'JUST GUARD')
      this.hitstop = Math.max(this.hitstop, perfect ? 6 : 3)
      this.shake = Math.max(this.shake, 3)
      return false
    }
    if (guard && a.bypass) {
      this.sound('break')
      this.label(q, '破防！')
    }
    if (a.removeBuffs) {
      // Strip combat buffs only after parry and block. Escape protection and
      // automatic control immunity do not belong to a character's kit.
      q.haste = q.feedBoost = q.pro = q.caffeine = q.reflect = q.resolveBuff = 0
      q.ward = q.delegate = q.museShield = q.reward = q.armor = q.follow = 0
      q.nextBoost = q.intercept = false
      this.label(q, '增益已删除')
    }
    if (a.stealMeter || a.burnMeter) {
      // Transfer before adding the normal meter award for taking a hit.
      const amount = Math.min(q.meter, a.stealMeter ?? a.burnMeter!)
      this.add(q, -amount)
      if (a.stealMeter) this.add(p, amount)
      if (amount) this.label(q, '算力 -' + Math.round(amount))
    }
    if (q.ward && !a.bypass && a.damage > 0) {
      q.ward = 0
      a = { ...a, damage: a.damage * 0.5 }
      this.fx(q, 'perfect', impactX, impactY, 18)
      this.label(q, '法典减伤')
    }
    const heavy = a.heavy || a.damage >= 75
    const defense = a.basic ? (1 + p.data.power / 100) * (1 - q.data.defense / 100) : 1
    const bonus = a.basic && !a.partner && p.delegate ? 18 : 0
    const scale = (q.mark ? 1.25 : 1) * (q.fracture ? 1.12 : 1) * (q.museShield ? 0.75 : 1)
    const base = Math.max(1, Math.round((a.damage * defense + bonus) * scale))
    if (a.status && !(q.controlGuard && a.status === 'slow')) {
      const duration = Math.round((a.status === 'slow' ? 75 : 90) * (1 - q.data.tenacity / 100))
      q[a.status] = Math.max(q[a.status], Math.round(duration * resolve))
    }
    q.lastAttacker = p.index + (p.mate ? 2 : 0)
    const before = q.hp
    q.hp = Math.max(0, before - passiveDamage(p, q, a, base, this.passive))
    afterDamage(q, before, this.passive)
    // Damage breaks concentration even during control immunity. Consume the
    // original cost and cooldown once, with no delayed cast left behind.
    if (q.charging) {
      if (q.thinking) {
        for (const e of this.effects)
          if (e.kind === 'reason' && e.owner === q.index && e.mate === q.mate) e.life = 0
      }
      q.stopAttack()
      q.specialTimer = 0
      this.label(q, '蓄力打断')
      this.sound('break')
    }
    q.recovery = 120
    q.flash = 4
    // Do not extend the on-screen combo with a new attack after a
    // playable gap. A returning projectile still belongs to its original cast.
    if (!q.pressureAge && p.comboSource !== p.sequence) p.combo = 0
    p.comboSource = p.sequence
    p.combo++
    p.comboClock = 42
    this.hitstop = Math.max(this.hitstop, heavy ? 7 : 4)
    q.freezeAtHit = this.hitstop
    q.impactLevel = a.level ?? 'mid'
    this.shake = Math.max(this.shake, heavy ? 8 : 4)
    this.sound(heavy ? 'heavy' : 'hit')
    this.fx(p, heavy ? 'heavy' : 'hit', impactX, impactY, heavy ? 13 : 9, { dir, z: q.z })
    if (a.basic) this.add(p, (heavy ? 16 : 12) * p.data.gain + (p.feedBoost ? 6 : 0))
    this.add(q, (heavy ? 10 : 6) * q.data.gain)
    if (a.mark) q.mark = 180
    if (a.laugh) q.laugh = 120
    if (a.refund) this.add(p, a.refund)
    if (a.agree) q.agree = 180
    else if (q.agree) {
      q.agree = 0
      this.after(9, () => {
        this.label(q, '你真是个天才！')
        this.strike(p, { damage: a.damage / 2, stun: 12, push: 4, launch: 2 }, q)
      })
    }
    if (a.pro && p.id === 8) p.pro = 300
    // The hit still connected and dealt damage. Skip only control and forced movement.
    if (q.controlGuard) return true
    if (q.armor && !a.bypass) {
      q.armor = 0
      this.label(q, '霸体')
      return true
    }
    const source = p.sequence * 4 + (p.mate ? 1 : 0) + (a.partner ? 2 : 0)
    if (q.lastSource !== source) q.pressureMoves++
    q.lastSource = source
    q.consecutiveJabs = a.basic && p.move === 'lp' ? q.consecutiveJabs + 1 : 0
    q.pressureHits++
    q.freeTicks = 0
    q.stopAttack()
    q.jumping = false
    q.landing = q.dashRequest = 0
    // Preserve a recent jump request across a second hit, including hitstop.
    q.buffer = q.buffer.filter((b) => b.key === 'up' && b.until >= this.clock)
    q.guard = q.crouch = false
    q.guardstun = q.cast = q.throwAge = 0
    q.stun = Math.max(q.stun, Math.round(a.stun * resolve))
    q.root = Math.max(q.root, Math.round((a.root ?? 0) * resolve))
    q.anim('hit')
    q.frame = 0
    q.vx = dir * a.push
    if (a.launch) q.vy = -a.launch
    if (a.pull) {
      q.z = p.z
      q.vx = q.vy = 0
      q.y = GROUND
      q.x = clamp(p.x + dir * 120)
    }
    if (a.fold) {
      q.throwAge = 14
      this.fx(p, 'fold', q.x, q.y - 115, 23, { z: q.z, targetMate: q.mate })
    }
    // A cornered defender has no room for pushback. The attacker recoils instead.
    if (a.basic && (q.x <= 63 || q.x >= 1217)) p.vx = -dir * Math.max(5, a.push * 0.65)
    return true
  }
  private overlaps(q: Player, x: number, y: number, w: number, h: number) {
    return (
      Math.abs(x - q.x) <= w + q.data.hurtbox.width / 2 &&
      y - h <= q.y &&
      y + h >= q.y - q.data.hurtbox.height * (q.crouch ? 0.62 : 1)
    )
  }
  private melee(
    p: Player,
    x: number,
    y: number,
    dir: number,
    box: Move['hitbox'],
    z = p.z,
    target = this.opponent(p),
    thickness = 32,
  ) {
    return (
      Math.abs(z - target.z) <= thickness &&
      this.overlaps(
        target,
        x + (dir * box.reach) / 2,
        y - (box.top + box.bottom) / 2,
        box.reach / 2,
        (box.top - box.bottom) / 2,
      )
    )
  }
  private missile(
    p: Player,
    kind: string,
    x: number,
    y: number,
    vx: number,
    life: number,
    w: number,
    h: number,
    a: Strike,
    vy = 0,
    text?: string,
    replay = false,
    z = p.z,
  ) {
    if (p.recordsAttacks && !replay && (kind === 'slides' || kind === 'needle'))
      p.recorded.push({ shot: [kind, x, y, vx, life, w, h, a, vy, text] })
    const e = this.fx(p, kind, x, y, life, { z, vx, vy, text, projectile: true, dir: vx >= 0 ? 1 : -1 })
    e.update = (f, owner, target) => {
      f.x += f.vx!
      f.y += f.vy!
      if (
        kind === 'vacuum' &&
        !f.returning &&
        ((f.x - target.x) * f.dir >= 145 || f.x <= 28 || f.x >= 1252)
      ) {
        f.dir *= -1
        f.vx = -f.vx!
        f.returning = true
        f.swept = false
      }
      if (kind === 'go2') f.y = GROUND - 35 - Math.round(23 * Math.abs(Math.sin(f.age * Math.PI / 14)))
      if (kind === 'bomb') {
        f.vy! += 1.05
        if (f.y > GROUND - 21) {
          f.y = GROUND - 21
          f.vy = -9
        }
      }
      if (f.x < -135 || f.x > 1415 || f.y < -140 || f.y > GROUND + 80) {
        f.life = 0
        return
      }
      if (!target.busy && !target.reflect && !target.intercept && !target.mesh) {
        for (const foe of this.mates ? this.living : [target]) {
          const buddy = foe.ally
          if (foe.index === owner.index || !buddy || buddy.hp <= 0 || buddy.partnerAge < 35 || buddy.inv)
            continue
          if (Math.abs(buddy.z - f.z) > 34 || !this.overlaps(buddy, f.x, f.y, w, h)) continue
          this.hurtPartner(owner, buddy, a.damage, a.level)
          f.life = 0
          return
        }
      }
      if (target.mesh) {
        const wall = this.effects.find(
          (t) => t.owner === target.index && t.mate === target.mate && t.kind === 'mesh' && t.life > 0,
        )
        if (
          wall &&
          Math.abs(wall.z - f.z) < 47 &&
          Math.abs(wall.x - f.x) <= w + 35 &&
          Math.abs(wall.y - f.y) <= h + 104
        ) {
          f.life = 0
          wall.durability = (wall.durability ?? 2) - 1
          if (!wall.durability) {
            wall.life = 0
            target.mesh = 0
          }
          this.fx(target, 'block', f.x, f.y, 19, { z: f.z })
          this.sound('block')
          return
        }
      }
      const width = kind === 'matrix' || kind === 'prism' ? 50 : 34
      const aligned = Math.abs(f.z - target.z) <= width
      if (aligned && this.overlaps(target, f.x, f.y, w + 55, h + 55)) {
        if (target.busy) {
          target.busy = 0
          f.life = 0
          this.add(target, 30)
          this.label(target, '503 服务器繁忙 +30%')
          this.fx(target, 'perfect', f.x, f.y, 19)
          this.sound('perfect')
          return
        }
        if (target.reflect) {
          f.owner = target.index
          f.mate = target.mate
          f.vx = -f.vx!
          f.dir *= -1
          if (kind === 'vacuum') {
            f.returning = true
            f.swept = false
          }
          f.age = 0
          f.x = target.x + f.dir * (w + 103)
          // A falling attack needs a new trajectory, not just inverted X.
          if (kind === 'packet' || kind === 'text') {
            // A reflected envelope leaves the marked floor and travels like a normal shot.
            if (kind === 'packet') {
              f.dropX = undefined
              f.life = 41
            }
            f.dir = owner.x < target.x ? -1 : 1
            f.x = target.x + f.dir * (w + 103)
            const travel = clamp(Math.abs(owner.x - f.x) / 18, 5, Math.max(6, f.life - 1))
            f.vx = (owner.x - f.x) / travel
            f.vy = (owner.y - 115 - f.y) / travel
          }
          // Keep the caption on the existing spark. Extra effects change the network checksum.
          this.fx(target, 'perfect', f.x, f.y, 15, { text: '充 Q 币了吗？反弹！' })
          this.sound('perfect')
          return
        }
        if (target.intercept) {
          target.intercept = false
          f.life = 0
          this.fx(target, 'block', f.x, f.y, 18)
          this.sound('block')
          return
        }
      }
      // The staggered pair shares one marked footprint. Only the landing
      // tick can damage its occupants, never a sprite lingering after expiry.
      const contact = f.dropX === undefined
        ? aligned && this.overlaps(target, f.x, f.y, w, h)
        : f.age === f.life && inZone(target, f.dropX, f.z, packetRain.rx, packetRain.rz)
      if (contact && !target.inv) {
        if (kind === 'vacuum' && !f.returning) {
          if (!f.swept) this.strike(owner, { ...a, dir: f.dir }, target)
          f.swept = true
          return
        }
        f.life = 0
        if (kind === 'bomb') this.fx(owner, 'blast', f.x, f.y, 20, { z: f.z })
        this.strike(owner, { ...a, dir: f.dir }, target)
      } else if (kind === 'bomb' && f.age === f.life) {
        this.fx(owner, 'blast', f.x, f.y, 20, { z: f.z })
        if (Math.abs(f.z - target.z) <= 56 && this.overlaps(target, f.x, f.y, 95, 95))
          this.strike(owner, { ...a, dir: f.dir }, target)
      }
    }
    return e
  }
  private falling(p: Player, kind: 'go' | 'scroll', x: number, attack: Strike, z = this.opponent(p).z) {
    const go = kind === 'go'
    const e = this.fx(p, kind, x, GROUND, go ? 44 : 33, { z })
    const delay = go ? 30 : 18
    const radius = go ? 120 : 100
    this.warn(p, x, z, radius, 40, delay)
    e.update = (f, owner, target) => {
      if (f.age !== delay || !inZone(target, x, z, radius, 40)) return
      this.shake = Math.max(5, this.shake)
      if (target.y >= GROUND - 280) this.strike(owner, attack, target)
    }
  }
  private execute(p: Player, normals: [Player, Strike, Player][]) {
    const m = p.attack!
    const t = p.moveAge - m.startup
    if (t < 0 || t >= m.active) return
    const q = this.opponent(p)
    const skill = p.skill
    const basic = !skill
    const a: Strike = {
      damage: m.damage * (p.boosted ? 1.4 : 1),
      push: m.push,
      stun: m.stun,
      launch: m.launch,
      basic,
      input: p.move ?? undefined,
      status: p.move === 'a' ? 'fracture' : p.move === 'b' ? 'slow' : p.move === 'd' ? 'jam' : undefined,
      pull: basic && p.grounded && m.pull,
      bypass: p.boosted,
      level:
        p.directional?.level ?? (!p.grounded || p.move === 'hk' ? 'high' : p.move === 'lk' ? 'low' : 'mid'),
    }
    if (skill?.hold && skill.charge) {
      const power = Math.max(0, (p.chargeFrames - m.startup) / (skill.charge - m.startup))
      a.damage = Math.round(a.damage * (1 + 0.5 * power))
      a.launch += Math.round(6 * power)
      a.push += Math.round(8 * power)
    }
    if (skill) {
      // The first active frame instantiates each single-shot skill once.
      const tech = skill.technique
      if (!p.started) {
        p.started = true
        // Servo uses the standard travelling melee collision, including partner hits.
        if ((p.move === 'c' && tech !== 'servo') || p.move === 'd') {
          p.contacts++
          signature({
            p,
            q,
            skill,
            attack: a,
            fx: (...args) => this.fx(p, ...args),
            shot: (...args) => this.missile(p, ...args),
            warn: (x, z, rx, rz, delay) => this.warn(p, x, z, rx, rz, delay),
            enemies: () => (this.mates ? this.living.filter((t) => t.index !== p.index) : [q]),
            hit: (attack, target = q) => this.strike(p, { status: a.status, ...attack }, target),
            add: (player, n) => this.add(player, n),
            label: (player, text) => this.label(player, text),
            sound: (key) => this.sound(key),
            after: (n, action) => this.after(n, action),
          })
          return
        }
        switch (tech) {
          case 'mergeRain': {
            const { dir, z, y, sequence } = p
            const x = p.x + dir * 46
            for (let i = 0; i < 3; i++) this.after(i * 9, () => {
              if (p.fallen || !p.hp || p.sequence !== sequence || p.move !== 'a') return
              this.missile(p, tech, x, y - 108 - i * 12, dir * 20, 44, 42, 24,
                { ...a, status: undefined }, 0, String(i + 1), false, z)
            })
            p.contacts++
            return
          }
          case 'prune':
            this.fx(p, tech, p.x, p.y, 16)
            break
          case 'labelBox': {
            const { rx, rz, first } = labelZone
            const dir = p.dir
            const x = clamp(p.x + dir * clamp((q.x - p.x) * dir, 0, m.hitbox.reach))
            const z = q.z
            this.warn(p, x, z, rx, rz, first)
            const box = this.fx(p, tech, x, GROUND, first + 14, { z })
            box.update = (e, owner) => {
              if (e.age !== first || owner.fallen) return
              for (const foe of this.living)
                if (foe.index !== owner.index && foe.y >= GROUND - 220 && inZone(foe, x, z, rx, rz))
                  this.strike(owner, { ...a, dir }, foe)
            }
            p.contacts++
            return
          }
          case 'poach':
            this.missile(p, tech, p.x + 55 * p.dir, p.y - 117, 16 * p.dir, 51, 55, 35,
              { ...a, status: undefined, root: 20, stealMeter: 20 })
            p.contacts++
            return
          case 'go2':
            this.missile(p, tech, p.x + 48 * p.dir, GROUND - 35, 21 * p.dir, 42, 57, 33,
              { ...a, level: 'low', status: undefined })
            p.contacts++
            return
          case 'servo':
          case 'flipKick': {
            if (tech === 'flipKick') {
              p.jumping = true
              p.vy = -14
              p.vx = 7 * p.dir
            }
            const ring = this.fx(p, tech, p.x, p.y, tech === 'flipKick' ? 16 : 14)
            ring.update = (e) => {
              e.x = p.x
              e.y = p.y
              e.z = p.z
            }
            break
          }
          case 'swipeUp':
            this.fx(p, 'swipeUp', p.x, p.y, 14)
            break
          case 'okr': {
            // Snapshot both lanes on release so crossing behind the caster beats the second wave.
            const { dir, z, y } = p
            const x = p.x + 52 * dir
            const wave = { ...a, dir, status: undefined }
            this.missile(p, 'okr', x, y - 126, 17 * dir, 46, 39, 35, wave, 0, 'A', false, z - 10)
            this.after(10, () => {
              if (!p.fallen && p.hp > 0)
                this.missile(p, 'okr', x, y - 95, 17 * dir, 46, 39, 35, wave, 0, 'B', false, z + 10)
            })
            p.contacts++
            return
          }
          case 'funding':
            this.missile(p, 'wave', p.x + 60 * p.dir, p.y - 115, 17 * p.dir, 77, 55, 46, a)
            p.contacts++
            return
          case 'uppercut':
            p.vy = -15
            p.vx = p.dir * 7
            break
          case 'constitution': {
            p.shield = 1
            const e = this.fx(p, 'shield', p.x, p.y - 115, 35)
            e.update = (f, owner) => {
              f.x = owner.x
              f.z = owner.z
              f.y = owner.y - 115
              if (!owner.shield || f.age === f.life) {
                owner.shield = 0
                f.life = 0
              }
            }
            p.contacts++
            return
          }
          case 'beam':
            this.fx(p, 'beam', p.x, p.y - 115, 14)
            break
          case 'go':
            this.falling(p, 'go', q.x, a)
            p.contacts++
            return
          case 'blink': {
            const from = p.x
            const destination = clamp(from + p.dir * 460)
            this.fx(p, 'candles', from, p.y - 75, 24, { vx: destination - from })
            p.x = destination
            p.dir = p.x <= q.x ? 1 : -1
            p.contacts++
            return
          }
          case 'scroll': {
            const attack = { ...a, damage: a.damage * (1 + (99 - this.time) / 99) }
            this.falling(p, 'scroll', q.x, attack)
            p.recorded.push({ scroll: q.x, attack })
            p.contacts++
            return
          }
          case 'chain':
            this.missile(p, 'chain', p.x + 50 * p.dir, p.y - 115, 31 * p.dir, 18, 27, 38, {
              ...a,
              pull: true,
              root: 48,
            })
            p.contacts++
            return
          case 'sonic':
            this.missile(p, 'sonic', p.x + 54 * p.dir, p.y - 115, 18 * p.dir, 77, 46, 55, a)
            p.contacts++
            return
          case 'react':
            this.label(p, 'ACT')
            break
          case 'tree':
            for (const h of [-1, 0, 1])
              this.missile(
                p,
                'blade',
                p.x + 62 * p.dir,
                p.y - 115 + h * 73,
                (18 + h) * p.dir,
                74,
                27,
                26,
                { ...a, launch: h === 0 ? a.launch : 0 },
                h < 0 ? -2.25 : 0,
              )
            p.contacts++
            return
          case 'car':
            this.missile(p, 'car', p.x, GROUND - 36, p.dir * 25, 56, 78, 34, { ...a, level: 'low' })
            p.contacts++
            return
        }
      }
      if (tech === 'prune') {
        a.status = 'fracture'
        a.removeBuffs = true
      }
      if (tech === 'flipKick') a.level = 'high'
      if (tech === 'fold') {
        a.fold = true
        a.bypass = true
      }
      if (tech === 'shadows') {
        if (p.contacts >= skill.count! || t < p.contacts * skill.spacing!) return
        const dir = p.contacts ? -p.dir : p.dir
        const aim = p.aim!
        const x = clamp(p.x + p.dir * clamp((aim.x - p.x) * p.dir, 0, m.hitbox.reach))
        this.fx(p, 'echo', clamp(x - dir * 124), p.y, 18, {
          pose: p.contacts ? 'hk' : 'hp',
          phase: 0.45,
          dir,
        })
        p.contacts++
        if (
          Math.abs(q.x - x) <= 64 &&
          this.melee(p, p.x, p.y, p.dir, m.hitbox, p.z, q, 38) &&
          this.strike(p, { ...a, dir }, q)
        )
          p.connected = true
        return
      }
      if (skill.count && skill.spacing) {
        // Missing one beat must not stack two contacts on adjacent ticks.
        const beat = Math.floor(t / skill.spacing)
        if (beat >= skill.count || p.contacts > beat) return
        p.contacts = beat
      } else if (p.contacts) return
    } else if (p.contacts) return

    if (p.runningBlow) {
      a.launch = 16
      a.push = 4
      a.stun = 24
      a.heavy = true
    }
    const collides = (target: Player) =>
      !target.inv &&
      !target.fallen &&
      target.hp > 0 &&
      this.melee(p, p.x, p.y, p.dir, m.hitbox, p.z, target, p.directional?.depth ?? (skill ? 39 : 32))
    // A nearby opponent behind us must not steal a swing from an enemy in front.
    const touching = collides(q)
      ? q
      : this.mates && this.living.find((other) => other.index !== p.index && collides(other))
    // Record one strike per active window, including a whiff. The replay
    // performs a new collision check against the opponent's current position.
    // A slowed swing advances by fractions and may never land on an exact frame.
    const beat = skill?.spacing ? Math.floor(t / skill.spacing) : 0
    if (p.recordsAttacks && (!skill || skill.spacing) && beat >= p.recordedBeats) {
      p.recordedBeats = beat + 1
      p.recorded.push({ attack: a, hitbox: m.hitbox, depth: p.directional?.depth })
    }
    let caught = false
    for (const foe of this.mates ? this.living : [q]) {
      if (foe.index === p.index) continue
      const buddy = foe.ally
      if (
        !buddy ||
        buddy.hp <= 0 ||
        buddy.inv ||
        !this.melee(p, p.x, p.y, p.dir, m.hitbox, p.z, buddy, p.directional?.depth ?? 34)
      )
        continue
      this.hurtPartner(p, buddy, a.damage, a.level)
      caught = true
    }
    if (!touching) {
      if (caught) p.contacts++
      return
    }
    p.contacts++
    if (basic) normals.push([p, a, touching])
    else this.land(p, a, touching)
  }
  private land(p: Player, a: Strike, q: Player) {
    if (this.strike(p, a, q)) {
      p.hits++
      p.connected = !!p.move
      if (p.skill?.technique === 'reward' && p.hits === p.skill.count) {
        p.reward = Math.min(3, p.reward + 1)
        this.label(p, 'RL +' + p.reward * 10 + '%')
      }
    }
  }

  private drivePartner(owner: Player, a: Player) {
    if (a.hp <= 0) {
      if (++a.frame >= 28) {
        owner.ally = undefined
        owner.assist = 0
        this.effects = this.effects.filter(
          (e) => e.owner !== owner.index || e.mate !== owner.mate || e.kind !== 'assist',
        )
      }
      return
    }
    if (a.inv) a.inv--
    if (a.flash) a.flash--
    if (a.id === 12 && a.partnerAge < g1SpinTicks.end) {
      // The entry script owns the landing arc. Start normal pursuit afterwards.
      a.partnerAge++
      a.frame++
      return
    }
    a.x = clamp(a.x + a.vx)
    a.vx *= 0.74
    if (a.stun || a.guardstun) {
      a.frame++
      if (a.stun) a.stun--
      if (a.guardstun) a.guardstun--
      return
    }
    partnerStep(a, owner, this.opponent(a), this.tick, {
      teammate: this.mates && (owner.mate ? this.players : this.mates)[owner.index],
      label: (target, text) => this.label(target, text),
      fx: (kind, x, y, life, extra) => this.fx(owner, kind, x, y, life, extra),
      hit: (target, attack) => this.strike(owner, attack, target),
      sound: this.sound,
      add: (target, n) => this.add(target, n),
    })
  }
  private partnerHit(owner: Player, a: Player) {
    const m = a.attack
    if (
      !m ||
      a.contacts ||
      a.hp <= 0 ||
      owner.hp <= 0 ||
      a.moveAge < m.startup ||
      a.moveAge >= m.startup + m.active
    )
      return
    const q = this.opponent(a)
    const targets = [q, q.ally].filter(
      (t): t is Player =>
        !!t &&
        t.hp > 0 &&
        !t.inv &&
        !t.protection &&
        (t.model || (!t.throwAge && t.pressureHits < 2)) &&
        this.melee(a, a.x, a.y, a.dir, m.hitbox, a.z, t, 34),
    )
    targets.sort((b, c) => Math.abs(b.x - a.x) - Math.abs(c.x - a.x))
    const t = targets[0]
    if (!t) return
    const heavy = a.move === 'hp' || a.move === 'hk'
    const level = a.move === 'lk' ? 'low' : a.move === 'hk' ? 'high' : 'mid'
    const damage = a.boosted ? 82 : heavy ? 72 : 48
    a.contacts++
    if (t.model) this.hurtPartner(a, t, damage, level)
    else
      this.strike(
        owner,
        {
          damage,
          level,
          stun: heavy ? 12 : 8,
          push: a.boosted ? 3 : 6,
          launch: a.boosted ? 11 : 0,
          partner: true,
          dir: a.dir,
        },
        t,
      )
  }
  private hurtPartner(p: Player, a: Player, damage: number, level?: Level) {
    if (a.hp <= 0 || a.inv) return
    const guard = a.guard && (level === 'low' ? a.crouch : level === 'high' ? !a.crouch : true)
    const loss = Math.max(1, Math.round(damage * (1 - a.data.defense / 100) * (guard ? 0.2 : 1)))
    a.hp = Math.max(0, a.hp - loss)
    if (a.id === 12 && a.hp && !guard && (a.partnerAge <= g1SpinTicks.end || a.move)) {
      a.flash = 4
      a.inv = 8
      this.fx(a, 'block', a.x, a.y - 92, 11)
      this.sound('block')
      if (!p.model) this.add(p, 6)
      return
    }
    a.stopAttack()
    if (a.cast) a.partnerRetry = true
    a.cast = 0
    a.inv = guard ? 5 : 8
    a.flash = guard ? 0 : 4
    a.vx = (p.x < a.x ? 1 : -1) * (guard ? 3 : a.id === 12 ? 5 : 9)
    a.stun = guard ? 0 : a.id === 12 ? 6 : 10
    a.guardstun = guard ? 6 : 0
    a.anim(!a.hp ? 'ko' : guard ? 'guard' : 'hit')
    a.frame = 0
    const kind = guard ? 'block' : damage >= 75 ? 'heavy' : 'hit'
    this.fx(a, kind, a.x, a.y - 92, 11)
    this.sound(kind)
    if (!p.model) this.add(p, guard ? 2 : 6)
    if (!a.hp) {
      this.fx(a, 'blast', a.x, a.y - 75, 21)
    }
  }

  // Assisted attacks are scheduled in simulation time. No JS timers survive
  // a round reset, and hitstop freezes the support actor and its targets alike.
  private castAssist(p: Player) {
    const q = this.opponent(p)
    const aimX = q.x,
      aimZ = q.z,
      facing = p.dir,
      lane = p.z
    // The opening aims once. A teammate can step into a marked area, but a
    // defender who leaves it must not drag the next beat along with them.
    const area = (rx: number, rz: number, delay: number, x = aimX) => {
      this.warn(p, x, aimZ, rx, rz, delay)
      const inside = (foe: Player) =>
        foe.index !== p.index && !foe.fallen && foe.hp > 0 && inZone(foe, x, aimZ, rx, rz)
      return () => {
        const nearest = this.opponent(p, x, aimZ)
        return inside(nearest) ? nearest : this.mates && this.roster.find(inside)
      }
    }
    const summon = summons[p.id]
    const buddy = (p.ally = new Player(p.id, p.index))
    buddy.mate = p.mate
    buddy.model = true
    buddy.hp = buddy.maxHp
    buddy.inv = 24
    buddy.dir = p.dir
    buddy.x = clamp(p.x - p.dir * 106)
    buddy.z = clamp(p.z + (p.z > 0 ? -40 : 40), -88, 88)
    p.assist = summon.duration
    p.inv = 12
    const floating = () => clamp(p.x - p.dir * 106, 100, 1180)
    const helper = this.fx(p, 'assist', floating(), GROUND - 30, p.assist)
    const scripted = (run: (age: number) => void) => {
      helper.update = (f) => {
        if (buddy.hp <= 0 || p.fallen) {
          f.life = 0
          return
        }
        f.x = buddy.x
        f.y = buddy.y - 30
        f.z = buddy.z
        f.dir = buddy.dir
        run(f.age)
      }
    }
    const quick = (damage: number, opts: Partial<Strike> = {}): Strike => ({
      damage,
      stun: 16,
      push: 1.2,
      launch: 0,
      ...opts,
    })
    const finisher = (damage: number, opts: Partial<Strike> = {}): Strike => ({
      damage,
      stun: 28,
      push: 15,
      launch: 13,
      heavy: true,
      ...opts,
    })
    const cast = (kind: string, speed: number, w: number, h: number, a: Strike, y = GROUND - 100) => {
      const missile = this.missile(p, kind, helper.x, y, speed * facing, Math.ceil(1360 / speed), w, h, a)
      missile.z = kind === 'matrix' ? helper.z : lane
    }
    summon.onCast({
      ani: () => {
        scripted((t) => {
          if (t !== 8 && t !== 20 && t !== 34) return
          const hit = t === 34 ? finisher(84, { stun: 17, push: 9 }) :
            quick(46, { push: 2, stun: 7, burnMeter: t === 8 ? 20 : 0 })
          cast('aniPulse', 21, 40, 34, { ...hit, partner: true }, GROUND - (t === 20 ? 145 : 103))
        })
      },
      jolly: () => {
        p.museShield = 300
        const bubble = this.fx(p, 'museShield', p.x, p.y, p.museShield)
        bubble.update = (e) => {
          e.x = p.x
          e.y = p.y
          e.z = p.z
          if (p.fallen || !p.museShield) e.life = 0
        }
        scripted((t) => {
          if (t !== 14 && t !== 38 && t !== 62) return
          // Each orb aims independently. A released orb cannot turn around.
          const target = this.opponent(p, buddy.x, buddy.z)
          const dir = target.x < buddy.x ? -1 : 1
          const orb = this.missile(p, 'jollyOrb', buddy.x, GROUND - 118, dir * 14, 84, 37, 37,
            quick(49, { partner: true, push: 3, stun: 8 }), 0, undefined, false, buddy.z)
          const travel = Math.max(10, Math.abs(target.x - buddy.x) / 14)
          const dz = (target.z - buddy.z) / travel
          const advance = orb.update!
          orb.update = (e, owner, victim) => {
            e.z = clamp(e.z + dz, -88, 88)
            advance(e, owner, victim)
          }
        })
      },
      unitree: () => {
        const { first, flip, second, end } = g1SpinTicks
        const x = clamp(p.x + facing * clamp((aimX - p.x) * facing, 0, 690))
        const start = buddy.x, startZ = buddy.z
        const landing = clamp(x - facing * 112)
        const rx = 132, rz = 41
        const target = area(rx, rz, first, x)
        const spin = this.fx(p, 'g1Spin', buddy.x, GROUND, end, { z: buddy.z })
        scripted((t) => {
          const k = Math.min(1, t / first)
          buddy.x = start + k * (landing - start)
          buddy.z = startZ + k * (aimZ - startZ)
          const turn = clamp((t - flip + 1) / (second - flip + 1), 0, 1)
          buddy.y = GROUND - Math.round(145 * (1 - k) ** 2 + 116 * 4 * turn * (1 - turn))
          buddy.dir = facing
          spin.x = buddy.x
          spin.y = buddy.y
          spin.z = buddy.z
          if (t === flip) this.warn(p, x, aimZ, rx, rz, second - t)
          if (t !== first && t !== second) return
          const foe = target()
          if (!foe || foe.y < GROUND - 206) return
          const kick = t === first ? quick(79, { stun: 12, push: 3 }) : finisher(118)
          this.strike(p, { ...kick, level: 'high', dir: facing, partner: true }, foe)
        })
        spin.update = (e) => {
          if (buddy.hp <= 0 || p.fallen) e.life = 0
        }
      },
      doubao: () => {
        const { rx, rz, first, rain } = doubaoZone
        const target = area(rx, rz, first)
        const shot = this.fx(p, 'doubao', aimX, GROUND, p.assist, { z: aimZ })
        scripted((t) => {
          if (t > 0 && t % 15 === 0) this.add(p, 2)
          if (t !== first && !rain.includes(t)) return
          const foe = target()
          if (!foe || foe.y < GROUND - 215) return
          if (t === first) this.strike(p, quick(68, { status: 'slow', stun: 9, push: 2 }), foe)
          else if (t === rain[rain.length - 1]) this.strike(p, finisher(41, { launch: 9 }), foe)
          else this.strike(p, quick(26, { stun: 4, push: 1 }), foe)
        })
        shot.update = (e) => {
          if (buddy.hp <= 0 || p.fallen) e.life = 0
        }
      },
      sora: () => {
        const occupant = area(136, 48, 18)
        const rain = this.fx(p, 'rain', aimX, 230, 78, { z: aimZ })
        rain.update = (f) => {
          if (!buddy.hp || p.fallen) {
            f.life = 0
            return
          }
          if (f.age < 18 || f.age > 63 || (f.age - 18) % 9) return
          const foe = occupant()
          if (!foe || !this.strike(p, f.age === 63 ? finisher(73) : quick(27), foe)) return
          // Record the first successful contact on the rewindable effect.
          if (f.targetMate === undefined) {
            f.targetMate = foe.mate
            p.drainTarget = foe.mate
            p.drain = 240
          }
        }
        scripted(() => {
          helper.y = GROUND - 105
        })
      },
      judge: () => {
        const occupant = area(114, 40, 20)
        scripted((t) => {
          if (t !== 20) return
          const foe = occupant()
          if (!foe || foe.inv || foe.protection || foe.throwAge || !foe.grounded) return
          this.fx(p, 'bars', aimX, GROUND - 115, 34, { z: aimZ })
          if (this.strike(p, quick(25, { push: 0, stun: 18, dir: facing }), foe) && !foe.controlGuard)
            this.label(foe, '403 钱不退号已封！')
          // The low follow-up can break a guard, but only travels across
          // the original lane and never turns around to chase a sidestep.
          const crab = this.missile(
            p,
            'crab',
            aimX - facing * 210,
            GROUND - 35,
            22 * facing,
            14,
            56,
            37,
            finisher(160, { bypass: true, level: 'low' }),
          )
          crab.z = aimZ
        })
      },
      star: () => {
        p.haste = 300
        const occupant = area(124, 42, 18)
        const glyph = this.fx(p, 'text', aimX, GROUND - 380, 18, { z: aimZ })
        glyph.update = (f) => {
          f.y += 13
        }
        scripted((t) => {
          if (![18, 22, 32, 43, 49, 55, 64].includes(t)) return
          const foe = occupant()
          if (t === 18 && foe) this.strike(p, quick(32), foe)
          if (t === 22 || t === 32) {
            const side = t === 22 ? 1 : -1
            this.fx(p, 'clone', aimX - 135 * side, GROUND, 22, { z: aimZ, dir: side })
            if (foe) this.strike(p, quick(27, { dir: side }), foe)
          }
          if (t === 43 || t === 49 || t === 55) {
            this.fx(p, 'sound', aimX, GROUND - 115, 23, { z: aimZ })
            if (foe) this.strike(p, quick(18), foe)
          }
          if (t === 64) {
            this.fx(p, 'star', aimX, GROUND - 115, 37, { z: aimZ })
            if (foe) this.strike(p, finisher(78), foe)
          }
        })
      },
      rice: () => {
        p.meal = 90
        p.inv = 0
        helper.y = GROUND
        helper.x = clamp(p.x + p.dir * 75)
        scripted(() => {
          helper.y = GROUND
          helper.x = clamp(p.x + p.dir * 75)
          if (!p.meal) helper.life = 0
        })
      },
      replay: () => {
        const samples = p.trace.slice()
        const echo = this.fx(p, 'echo', p.x, p.y, 240, { pose: 'idle', phase: 0 })
        echo.update = (f) => {
          const s = samples[f.age - 1]
          if (!s) {
            f.pose = 'idle'
            f.phase = 0
            return
          }
          f.z = s.z
          f.x = s.x
          f.y = s.y
          f.dir = s.dir
          f.pose = s.pose
          f.phase = s.phase
          for (const event of s.events) {
            if ('scroll' in event) this.falling(p, 'scroll', event.scroll, event.attack, s.z)
            else if ('shot' in event) {
              const [kind, x, y, vx, life, w, h, a, vy, text] = event.shot
              this.missile(p, kind, x, y, vx, life, w, h, a, vy, text, true, s.z)
            } else {
              const foe = this.opponent(p, s.x, s.z)
              if (this.melee(p, s.x, s.y, s.dir, event.hitbox, s.z, foe, event.depth))
                this.strike(p, { ...event.attack, dir: s.dir, basic: false, input: undefined }, foe)
            }
          }
        }
        scripted((t) => {
          if (t === 10) cast('prism', 23, 65, 92, quick(109, { push: 5, stun: 26 }))
        })
      },
      agent: () => {
        p.follow = 300
        p.intercept = true
        scripted((t) => {
          helper.y = GROUND - 66
          if (t === 8) cast('matrix', 23, 56, 81, quick(72, { mark: true }))
          if (t % 48 === 0) {
            const cube = this.missile(
              p,
              'cube',
              helper.x,
              helper.y - 105,
              12 * helper.dir,
              105,
              23,
              23,
              quick(21, { mark: true, stun: 11 }),
            )
            cube.z = helper.z
          }
        })
      },
      record: () => {
        this.label(p, '别长六根手指！ACTION!')
        const center = Math.abs(p.x - aimX) < 805 ? aimX : p.x + facing * 430
        const occupant = area(162, 44, 18, center)
        this.fx(p, 'camera', center, GROUND - 115, 95, { z: aimZ })
        const escapes = this.roster.map((fighter) => fighter.escapes)
        scripted((t) => {
          if (t < 18 || t > 90 || (t - 18) % 12) return
          const foe = occupant()
          if (t < 90) this.fx(p, 'sound', center, GROUND - 98, 20, { z: aimZ })
          if (!foe || foe.escapes !== escapes[foe.index + (foe.mate ? 2 : 0)]) return
          if (t === 90) this.strike(p, finisher(76, { bypass: true }), foe)
          else this.strike(p, quick(24, { push: 0, stun: 5, root: t === 18 ? 15 : 0 }), foe)
        })
      },
      reflect: () => {
        p.reflect = 180
        p.nextBoost = true
        const shield = this.fx(p, 'taiji', p.x, p.y - 115, 180)
        shield.update = (f) => {
          f.x = p.x
          f.z = p.z
          f.y = p.y - 115
        }
        scripted((t) => {
          if (t === 14) cast('penguin', 21, 64, 75, finisher(153, { root: 38, launch: 10 }), GROUND - 68)
        })
      },
      flash: () => {
        const start = p.x
        const end = clamp(aimX - facing * 188)
        scripted((t) => {
          helper.x = start + (end - start) * clamp(t / 13, 0, 1) * (1 - clamp((t - 55) / 15, 0, 1))
          helper.y = GROUND - 21
          helper.z = lane
          helper.dir = facing
          if (t === 14 || t === 27 || t === 40) {
            const bomb = this.missile(
              p,
              'bomb',
              helper.x,
              GROUND - 105,
              facing * clamp(Math.abs(aimX - helper.x) / 24, 6, 30),
              40,
              26,
              26,
              quick(39, { pro: true }),
              -5,
            )
            bomb.z = lane
          }
          if (t === 72) {
            this.fx(p, 'laser', helper.x, GROUND - 116, 30, { dir: facing, z: lane })
            const foe = this.roster.find(
              (f) =>
                f.index !== p.index &&
                !f.fallen &&
                f.hp > 0 &&
                (f.x - helper.x) * facing >= 0 &&
                Math.abs(f.z - lane) < 54 &&
                f.y > GROUND - 224,
            )
            if (foe) this.strike(p, finisher(106, { pro: true, dir: facing }), foe)
          }
        })
      },
    })
  }
}
