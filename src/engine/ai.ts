import { inZone } from './zones.ts'
import type { Player, Effect } from './battle.ts'
import type { Normal } from '../data/fighters.ts'

// Timings in simulation frames. The CPU sends the same key presses as a human.
// Reaction time, commitment and hit confirms matter more than raw aggression.
const LEVELS = [
  { think: 19, block: 0.27, combo: 0.25, hesitate: 0.36, counter: 0.1, tech: 0.16, chase: 0.18 },
  { think: 10, block: 0.55, combo: 0.65, hesitate: 0.18, counter: 0.33, tech: 0.28, chase: 0.4 },
  { think: 4, block: 0.9, combo: 0.98, hesitate: 0.02, counter: 0.65, tech: 0.42, chase: 0.66 },
]

const SLOT = { a: 0, b: 1, c: 2, d: 3 } as const
type Technique = keyof typeof SLOT
type Button = Normal | Technique | 'summon'
type State = 'approach' | 'guard' | 'feint' | 'jump' | 'attack' | 'recover'
const GROUND = 590
// Aim inside the collision edge to allow a few ticks of target movement.
const AIM = 22
const MELEE = 32
const SHOT = 34
const LANE_EDGE = 88
const depthSpeed = (p: Player) => p.speed * 0.62
const supported = (p: Player) => p.assist > 0 || (p.ally?.hp ?? 0) > 0 || p.ally?.pose === 'ko'
const canSummon = (p: Player) => p.meter >= 100 && !p.banned && !p.silence && !supported(p)

export class CPU {
  private level: (typeof LEVELS)[number]
  private random: () => number
  private state: State = 'approach'
  private remaining = 0
  private held: string[] = []
  private plan: string[][] = []
  private follow = false
  private previousMove: Player['move'] = null
  private previousAge = -1
  private lastAttack: Button | null = null
  private spendDelay = 0
  private rushDelay = 0
  private dodging?: Effect
  private airborneAttack = false
  private saving = false
  private casts = 0
  private guardHabit = 0

  constructor(difficulty: number, random = Math.random) {
    this.level = LEVELS[difficulty] ?? LEVELS[1]
    this.random = random
  }

  // Battle restores the RNG seed and the projectile in place. Preserve
  // its identity for effects.includes() but isolate the mutable input plan.
  checkpoint(): () => void {
    const saved = {
      ...this,
      held: this.held.slice(),
      plan: this.plan.map((keys) => keys.slice()),
      dodging: this.dodging,
    }
    let restored = false
    return () => {
      if (restored) return
      restored = true
      Object.assign(this, saved)
    }
  }

  private roll(chance: number) {
    return this.random() < chance
  }

  private hold(state: State, frames: number, ...keys: string[]) {
    this.state = state
    this.held = keys
    this.remaining = Math.max(0, frames - 1)
    this.plan = []
    return new Set(keys)
  }

  private press(key: Button, direction?: string) {
    this.lastAttack = key
    if (key === 'summon') {
      this.saving = false
      this.casts = 0
    }
    // Separate attack edges even if the previous command didn't connect.
    this.hold('attack', this.level.think)
    return new Set<string>(direction ? [direction, key] : [key])
  }

  private dash(direction: string) {
    this.rushDelay = 42
    this.hold('approach', 8, direction)
    this.plan = [[direction], [], [direction]]
    return new Set<string>()
  }

  private canSpend(p: Player, key: Technique) {
    const slot = SLOT[key]
    if (
      p.banned ||
      p.silence ||
      p.cooldowns[slot] > 0 ||
      p.meter < p.data.specials[slot].cost ||
      canSummon(p)
    )
      return false
    if (p.nextBoost) return key !== 'c' // keep the damage bonus for an attack, not a wall
    return (!this.saving || supported(p)) && this.spendDelay <= 0
  }

  // Weights describe the current opening, not a pre-recorded string. Defensive
  // specials are triggered in danger() so the CPU doesn't shield empty space.
  private special(p: Player, e: Player, d: number): Technique | null {
    if (p.banned || p.silence || (!p.nextBoost && (this.spendDelay > 0 || (this.saving && !supported(p)))))
      return null
    const high = e.y < GROUND - 45
    const blocking = e.guard || this.guardHabit > 0.32
    const safe = d > 295 || e.stun > 12
    const weights = { a: 0, b: 0, c: 0, d: 0 }
    switch (p.id) {
      case 0:
        weights.a = d >= 160 && !e.reflect ? 4 : 0
        weights.b = d < (high ? 205 : 165) ? 7 : 0
        weights.c = e.agree || e.reflect || high ? 0 : 4
        weights.d = high || d > 300 ? 14 : 7
        break
      case 1:
        weights.b = d < 600 ? 5 : 0
        weights.c = !p.rewind && !e.stun && d < 500 ? 3 : 0
        weights.d = d < 550 ? (e.meter > 65 ? 26 : 10) : 0
        break
      case 2:
        weights.a = d > 205 || e.stun ? 4 : 0
        weights.b = !high && d < 245 ? (blocking ? 13 : 6) : 0
        weights.c = !high && !e.crouch ? 4 : 0
        weights.d = high || e.dash ? 18 : 9
        break
      case 3:
        weights.a = d >= 170 ? 5 : 0
        weights.b = d < 180 ? 6 : 0
        weights.d = !p.thinking && safe ? 15 : 0
        break
      case 4:
        weights.a = d < 180 ? 8 : 0
        weights.b = d >= 165 ? 4 : 0
        weights.c = e.reflect ? 0 : blocking ? 18 : 3
        weights.d = !e.reflect ? 12 : 0
        break
      case 5:
        weights.a = d >= 225 && d < 625 && !e.reflect ? 5 : 0
        weights.b = d < 260 ? 5 : 0
        weights.c = !p.coffee && safe && p.hp < p.data.hp - 80 ? 9 : 0
        weights.d = d < 740 ? 9 : 0
        break
      case 6:
        weights.a = d < 185 ? 6 : 0
        weights.b = d > 185 && !e.reflect ? 4 : 0
        weights.c = high || e.reflect ? 0 : 4
        weights.d = d < 420 ? 16 : 0
        break
      case 7:
        weights.a = d < 175 ? 6 : 0
        weights.b = d >= 150 && !e.reflect ? 5 : 0
        weights.d = blocking || p.nextBoost ? 20 : 10
        break
      case 8:
        weights.a = d < 210 ? 9 : 0
        weights.b = d >= 180 && !high && !e.reflect ? 5 : 0
        weights.c = high || e.reflect || e.crouch ? 0 : 5
        weights.d = d < 440 ? 8 + 6 * p.reward : 0
        break
      case 9:
        weights.a = d < 244 ? 8 : 0
        weights.b = d >= 180 && d < 785 && !e.reflect ? 7 : 0
        weights.c = !p.feedBoost && safe && d > 240 ? 5 : 0
        weights.d = safe && d < 720 && !high ? 11 : 0
        break
      case 10:
        weights.a = d > 170 && d < 845 && !e.reflect ? 8 : 0
        weights.b = d < 234 ? (e.museShield || e.pro || e.resolveBuff ? 20 : 10) : 0
        weights.c = !p.resolveBuff && (p.slow || p.jam || p.fracture) ? 15 : 0
        weights.d = safe && d < 800 ? 9 : 0
        break
      case 11:
        weights.a = !high && d < 758 ? 6 : 0
        weights.b = d < 790 && !e.reflect ? (e.meter >= 20 ? 11 : 3) : 0
        weights.c = !p.delegate && d < 280 && !high ? 4 : 0
        weights.d = safe && d < 855 && !e.reflect ? 12 : 0
        break
      case 12:
        weights.a = !high && !e.reflect && d > 189 && d < 835 ? 8 : 0
        weights.b = d < 188 ? (high ? 20 : 6) : 0
        weights.c = d < 332 && !high ? 8 : 0
        weights.d = safe && !high && d < 820 && !e.reflect ? 11 : 0
        break
    }
    const options = (Object.keys(SLOT) as Technique[]).filter((k) => weights[k] && this.canSpend(p, k))
    let pick = this.random() * options.reduce((sum, k) => sum + weights[k], 0)
    for (const k of options) if ((pick -= weights[k]) < 0) return k
    return null
  }

  private confirm(p: Player, e: Player, distance: number) {
    if (Math.abs(p.z - e.z) > MELEE) return null
    if (canSummon(p) && !e.meal && !e.locked && !e.protection) return this.press('summon')
    if (!this.roll(this.level.combo)) return null
    const inRange = (key: Normal) => {
      const attack = p.data.basics[key]
      return distance <= attack.hitbox.reach + (attack.step ?? 0) + e.data.hurtbox.width / 2 - 10
    }
    if (p.move === 'lp' && inRange('lk')) return this.press(this.roll(0.75) ? 'lk' : 'hp')
    if (p.move === 'lk' && inRange('hp')) return this.press(this.roll(0.58) ? 'hp' : 'hk')
    if (p.skill?.cancelToNormal && inRange('hp')) return this.press('hp')
    const special = !p.skill && this.special(p, e, distance)
    if (special && this.roll(0.85)) return this.press(special)
    return null
  }

  private danger(p: Player, e: Player, effects: Effect[], d: number) {
    const level = this.level
    // A bot can react only after the floor marker is visible. Move toward
    // open ground, then stay clear until the indicated strike has landed.
    const hazard = effects.find((f) =>
      (f.kind === 'warning' || f.kind === 'partnerCast') &&
      f.owner !== p.index && f.rx && f.rz && f.age >= level.think / 2 &&
      inZone(p, f.x, f.z, f.rx, f.rz),
    )
    if (hazard && !p.dash && this.roll(level.chase)) {
      const gap = hazard.rz! + 6
      let side = p.z > hazard.z ? 1 : -1
      if (Math.abs(hazard.z + side * gap) > LANE_EDGE) side = -side
      const ticks = Math.ceil((gap - side * (p.z - hazard.z)) / (depthSpeed(p) * 1.6))
      if (hazard.life - hazard.age >= ticks)
        return this.hold('feint', ticks + 2, 'run', side > 0 ? 'south' : 'north')
    }
    const incoming = effects.find(
      (fx) =>
        fx.projectile &&
        fx.owner !== p.index &&
        Math.abs(fx.z - p.z) <= SHOT &&
        Math.abs(fx.y - p.y + 92) < 142 &&
        (p.x - fx.x) * (fx.vx ?? fx.dir) >= 0 &&
        Math.abs(fx.x - p.x) < 490,
    )
    // Step clear only when the projectile's visible travel time permits it.
    // Near the edge, take the longer route toward the middle or guard.
    if (incoming && !p.reflect && !p.dash && incoming.vx) {
      const clearance = SHOT + 9
      let side = p.z === incoming.z ? (p.z > 0 ? -1 : 1) : Math.sign(p.z - incoming.z)
      if (Math.abs(incoming.z + side * clearance) > LANE_EDGE) side = -side
      const steps = Math.ceil((clearance - side * (p.z - incoming.z)) / depthSpeed(p))
      const eta = (Math.abs(p.x - incoming.x) - 105) / Math.abs(incoming.vx)
      if (eta >= steps && this.roll(level.chase)) {
        this.dodging = incoming
        return this.hold('feint', steps, side > 0 ? 'south' : 'north')
      }
    }
    // Building a wall takes longer than a normal guard. React while the
    // projectile is still travelling and reserve the boosted attack.
    if (
      incoming &&
      !p.reflect &&
      !p.mesh &&
      !p.busy &&
      this.canSpend(p, 'c') &&
      (p.id === 3 || p.id === 7) &&
      this.roll(level.block)
    )
      return this.press('c')
    const projectile =
      incoming && Math.abs(incoming.x - p.x) < 85 + Math.abs(incoming.vx ?? 12) * (level.think + 4)
        ? incoming
        : null
    const attack = e.attack
    // A visible charge is a chance to jab, not a reason to hold guard at point-blank range.
    if (e.charging && !projectile && e.chargeFrames >= level.think && !p.attackRest &&
        Math.abs(p.z - e.z) <= MELEE && d < p.data.basics.lp.hitbox.reach + 40 &&
        e.skill!.charge! - e.chargeFrames > p.data.basics.lp.startup && this.roll(level.chase))
      return this.press('lp')
    const windup =
      attack &&
      Math.abs(p.z - e.z) <= (e.directional?.depth ?? MELEE) &&
      attack.damage > 0 &&
      e.moveAge < attack.startup + attack.active &&
      d <
        attack.hitbox.reach +
          ((attack.step ?? 0) + (e.runningBlow ? 42 : 0)) * (1 - e.stepProgress) +
          62 +
          (e.skill?.lunge ? 110 : 0)
    if ((!projectile && !windup) || !this.roll(level.block)) return null

    if (this.roll(level.counter)) {
      // Constitutional Guard, ReAct, armored charge or invulnerable uppercut.
      if ((p.id === 1 || (d < 170 && p.id === 7)) && this.canSpend(p, 'a')) return this.press('a')
      if ((p.id === 0 || p.id === 5) && d < 160 && this.canSpend(p, 'b')) return this.press('b')
      if (p.id === 6 && d < 405 && this.canSpend(p, 'd')) return this.press('d')
    }
    const low = projectile
      ? projectile.y > GROUND - 66
      : e.y >= GROUND &&
        (e.directional
          ? e.directional.level === 'low'
          : e.move === 'lk' || (attack && attack.hitbox.top < 90))
    if (e.skill?.technique === 'banana' && this.roll(level.block)) {
      this.hold('jump', 14, p.x < e.x ? 'right' : 'left')
      return new Set<string>(['up', ...this.held])
    }
    if (projectile && low && d > 245 && this.roll(0.51)) {
      this.hold('jump', 16, p.x < e.x ? 'right' : 'left')
      return new Set<string>(['up', ...this.held])
    }
    const stance = this.roll(level.block + 0.18) ? low : !low
    return this.hold('guard', level.think + 4, stance ? 'down' : 'guard')
  }

  act(p: Player, rival: Player, effects: Effect[]): Set<string> {
    // The fighter faces the opposing captain. Hit an exposed companion
    // blocking that path, but never turn away to chase it or ignore a duel.
    const ally = rival.ally
    const screen =
      ally &&
      ally.hp > 0 &&
      (ally.x - p.x) * (rival.x - p.x) > 0 &&
      Math.abs(ally.z - p.z) <= AIM &&
      Math.abs(ally.x - p.x) < Math.min(200, Math.abs(rival.x - p.x) - 36)
    const e = screen ? ally : rival
    const d = Math.abs(p.x - e.x)
    const forward = p.x < e.x ? 'right' : 'left'
    const back = forward === 'right' ? 'left' : 'right'
    const level = this.level
    const interval = level.think + Math.floor(this.random() * level.think * 0.6)
    const grounded = p.y >= GROUND
    if (grounded) this.airborneAttack = false
    this.spendDelay--
    this.rushDelay--
    // One big technique, or two smaller techniques, then bank the next full
    // gauge. Count only casts that the input buffer actually accepted.
    if (p.skill && p.move !== this.previousMove) {
      this.casts++
      this.spendDelay = 95 + Math.floor(this.random() * 80)
      if (p.move === 'd' || this.casts >= 2) this.saving = true
    }
    if (p.meter >= 70 && !supported(p)) this.saving = true
    this.guardHabit = this.guardHabit * 0.986 + (/guard/.test(e.pose) ? 0.014 : 0)

    // Novices leave a punish window at the end of a string. The CPU is
    // still constrained by exactly the same move data as a local player.
    if (this.previousMove && !p.move && !p.stun && !p.cast) {
      this.hold('recover', level.think >= 15 ? 24 : level.think >= 8 ? 10 : 2)
    }
    if (p.move !== this.previousMove || p.moveAge < this.previousAge) this.follow = false
    this.previousMove = p.move
    this.previousAge = p.moveAge

    if (p.stun || p.root || p.meal || p.cast) {
      this.dodging = undefined
      this.hold('recover', 1)
      return p.stun > 0 && p.stun <= 5 ? new Set<string>([back]) : new Set<string>()
    }
    if (p.guardstun) {
      this.remaining = 0
      return new Set<string>(this.state === 'guard' ? this.held : ['guard'])
    }
    if (p.move) {
      if (p.charging && p.skill?.hold && (e.locked || e.charging || d > 175) && !e.dash)
        return new Set<string>(['b'])
      const fullString = !p.skill?.count || p.contacts >= p.skill.count
      if (p.connected && fullString && !this.follow) {
        this.follow = true
        const chain = this.confirm(p, e, d)
        if (chain) return chain
      }
      return this.hold('recover', 1)
    }

    if (this.plan.length) return new Set<string>(this.plan.shift()!)
    if (!grounded) {
      if (
        p.vy >= 0 &&
        p.y > GROUND - 130 &&
        d < 196 &&
        Math.abs(p.z - e.z) <= MELEE &&
        !this.airborneAttack
      ) {
        this.airborneAttack = true
        return this.press(this.roll(0.8) ? 'hk' : 'hp')
      }
      return new Set<string>(this.held)
    }
    if (this.remaining > 0) {
      this.remaining--
      return new Set<string>(this.held)
    }

    // Don't undo a successful dodge by walking straight back into the shot.
    const shot = this.dodging
    if (
      shot &&
      effects.includes(shot) &&
      shot.owner !== p.index &&
      Math.abs(shot.z - p.z) > SHOT &&
      (p.x - shot.x) * (shot.vx ?? 0) > 0
    ) {
      return this.hold('approach', 3, ...(d > 210 ? [forward] : []))
    }
    this.dodging = undefined

    // A visible counter stance is a cue to wait rather than feed the whale.
    if (e.meal && this.roll(level.block)) return this.hold('guard', 20, 'down')
    if (e.protection) return this.hold('recover', 5)
    const defend = this.danger(p, e, effects, d)
    if (defend) return defend
    const gap = Math.abs(p.z - e.z)
    if (gap > AIM) {
      const diagonal = d > 196
      const speed = depthSpeed(p) * (diagonal ? 0.75 : 1)
      const frames = Math.min(interval, Math.ceil((gap - 6) / speed))
      return this.hold('approach', frames, p.z < e.z ? 'south' : 'north', ...(diagonal ? [forward] : []))
    }
    if (canSummon(p) && !p.dash && !e.locked) {
      if (p.id !== 6 || d < 730) return this.press('summon')
    }
    // Stay near the drop point, or wait out a reasoning beam instead of
    // feeding the opponent damage by throwing attacks into the charge.
    if (p.coffee && d > 165) return this.hold('guard', 6, 'down')
    if (e.thinking && d > 185 && this.roll(level.block)) return this.hold('guard', 12, 'down')
    if (!e.stun && this.roll(level.hesitate))
      return this.hold('feint', interval, ...(this.roll(0.55) ? [back] : []))

    const skill = !screen && this.special(p, e, d)
    if (skill && (p.nextBoost || this.roll(level.tech + (p.id === 2 && this.guardHabit > 0.28 ? 0.3 : 0))))
      return this.press(skill)
    const normals = p.data.basics
    const reach = (key: Normal) =>
      normals[key].hitbox.reach + (normals[key].step ?? 0) + e.data.hurtbox.width / 2 - 6
    if (
      p.dash &&
      p.dashDir === p.dir &&
      d <= reach('hp') + 42 &&
      e.y >= GROUND - 142 &&
      this.roll(level.chase)
    )
      return this.press('hp')
    // Choose a direction and a normal through the same input path as the
    // player. Avoid converting an existing dash into a different attack.
    if (!p.dash && !screen && e.y >= GROUND - 142 && d <= 313) {
      if (d < 160 && (e.dash || !e.grounded) && this.roll(level.counter))
        return this.press(e.grounded ? 'hp' : 'hk', back)
      if (d < 212 && e.guard && this.roll(level.chase)) return this.press(e.crouch ? 'hp' : 'hk', 'south')
      if (d > reach('hk') && this.roll(level.chase * 0.65))
        return this.press(e.crouch || !e.grounded ? 'hk' : this.roll(0.5) ? 'lk' : 'hp', forward)
      if (p.banned && d <= 185 && this.roll(level.tech))
        return this.press(p.z > 0 ? 'hp' : 'hk', p.z > 0 ? 'north' : 'south')
    }
    if (d <= reach('hk') && e.y >= GROUND - 142) {
      // Step into jab range instead of repeatedly throwing a max-range roundhouse.
      if (!e.move && d > reach('lp') && this.roll(level.chase))
        return this.hold('approach', Math.ceil((d - reach('lp') + 10) / p.speed), forward)
      if (e.pose === 'lowguard' && this.guardHabit > 0.24 && this.roll(level.chase)) {
        this.hold('jump', 12)
        return new Set<string>(['up'])
      }
      if (d <= reach('lp') && this.roll(0.61) && e.pose !== 'guard') return this.press('lp')
      if (d <= reach('lk') && e.pose !== 'lowguard' && this.roll(0.65)) return this.press('lk')
      if (d <= reach('hp') && (this.lastAttack === 'hk' || this.roll(0.45))) return this.press('hp')
      return this.press('hk')
    }
    if (d > 280 && this.rushDelay <= 0 && !p.dash && this.roll(level.chase)) {
      // Mix straight rushes with short diagonal entries. The next decision
      // cuts back into range before a punch or kick can start.
      if (this.roll(0.32)) {
        this.rushDelay = 52
        return this.hold('approach', 13, forward, p.z > 0 ? 'north' : 'south')
      }
      return this.dash(forward)
    }
    if (d > 225 && d < 410 && this.roll(0.13)) {
      this.hold('jump', 20, forward)
      return new Set<string>(['up', forward])
    }
    if (d > 330 && !p.dash && this.roll(level.chase))
      return this.hold('approach', Math.min(12, interval), forward, 'run')
    return this.hold('approach', interval, forward)
  }
}
