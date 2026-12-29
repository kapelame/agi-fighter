import type { Move, Special, Normal } from '../data/fighters.ts'
import { decodeDelay, labelZone, patchZone } from '../engine/zones.ts'
import type { CommandDirection, DirectionMove } from '../engine/directions.ts'

export type Motion = {
  attack?: Move
  directional?: DirectionMove
  skill?: Special
  moveAge: number
  grounded?: boolean
  runningBlow?: boolean
  sprinting?: boolean
  stride?: number
  model?: boolean
  held?: ReadonlySet<string>
  landing?: number
  guard?: boolean
  reward?: number
  dir?: number
  dashDir?: number
  guardstun?: number
  impactLevel?: string
  stun?: number
  sequence?: number
}
type Technique = Special['technique']
type Track = [
  windup: number,
  launch: number,
  contact: number,
  follow: number,
  recover: number,
  travel: number,
]
const body = (cel: number, dx = 0, dy = 0, stroke = -1, tilt = 0) => ({ cel, dx, dy, stroke, tilt })
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const ease = (t: number) => t * t * (3 - 2 * t)

// 16–19: stance, passing foot, stride and sprint. 20–23: draw, extend,
// strike and return. 24–25: knee and kick. 26–27: signature pair.
// The travel column is local weight transfer at a drawing height of 248.
const specials: Record<Technique, Track> = {
  funding: [20, 21, 10, 21, 23, 12],
  uppercut: [26, 26, 27, 2, 24, 16],
  agree: [23, 21, 4, 21, 23, 8],
  research: [20, 23, 11, 10, 23, 4],
  constitution: [26, 26, 27, 26, 16, 3],
  beam: [20, 21, 10, 22, 23, 13],
  rewind: [23, 26, 26, 23, 16, -10],
  compact: [26, 27, 22, 10, 23, 8],
  go: [26, 26, 27, 14, 23, 13],
  fold: [20, 16, 22, 23, 16, 17],
  banana: [20, 21, 25, 24, 23, 5],
  veo: [23, 16, 10, 22, 16, 6],
  blink: [14, 14, 19, 3, 23, 8],
  moe: [26, 20, 27, 22, 23, 15],
  busy: [23, 23, 26, 13, 16, -6],
  reason: [20, 23, 26, 26, 16, -4],
  rhythm: [20, 24, 6, 24, 23, 9],
  scroll: [23, 26, 27, 27, 23, 8],
  needle: [20, 21, 4, 21, 23, 10],
  slides: [26, 26, 27, 26, 23, 5],
  chain: [20, 21, 10, 4, 23, 13],
  shoulder: [20, 26, 27, 22, 23, 18],
  delivery: [23, 20, 11, 21, 23, -4],
  cursor: [26, 20, 4, 21, 16, 7],
  shadows: [26, 26, 22, 24, 23, 6],
  sonic: [23, 20, 27, 27, 16, 9],
  laugh: [20, 26, 27, 26, 23, 4],
  longtake: [26, 26, 19, 23, 16, 10],
  react: [23, 26, 27, 22, 16, 17],
  tree: [26, 20, 22, 27, 23, 12],
  mesh: [23, 26, 10, 26, 16, 4],
  packet: [26, 23, 11, 22, 16, 5],
  reward: [26, 21, 4, 23, 16, 12],
  car: [23, 20, 4, 21, 16, 10],
  vacuum: [20, 26, 26, 14, 23, 7],
  decode: [23, 26, 27, 23, 16, 16],
  swipeUp: [20, 24, 27, 2, 23, 13],
  okr: [23, 21, 4, 22, 16, 8],
  boostFeed: [16, 26, 10, 26, 23, -5],
  seedance: [20, 26, 11, 27, 23, 10],
  mergeRain: [20, 21, 4, 10, 23, 12],
  prune: [14, 26, 27, 21, 14, 19],
  reviewGate: [23, 13, 10, 13, 16, -5],
  rollbackPatch: [20, 26, 27, 5, 23, 11],
  labelBox: [20, 21, 26, 22, 23, 4],
  poach: [18, 20, 22, 10, 23, 16],
  delegate: [23, 26, 11, 26, 16, -7],
  vmBurst: [14, 20, 27, 10, 23, 13],
  go2: [18, 14, 10, 21, 17, 7],
  flipKick: [26, 24, 27, 2, 14, 17],
  servo: [20, 26, 3, 22, 23, 19],
  g1Drive: [26, 11, 14, 8, 23, 12],
}
export const styleNames = [
  ['刺拳', '转腰重拳', '前踢', '转身侧踹'],
  ['短桥拳', '立掌', '截腿', '高鞭腿'],
  ['直拳', '双手擒拿', '扫脚', '上段踢'],
  ['快拳', '俯身重拳', '贴地横扫', '高扫腿'],
  ['弹拳', '转身背拳', '低踢', '倒立飞踢'],
  ['冲拳', '顶肘', '下蹬腿', '高踢'],
  ['点拳', '反手劈掌', '前踢', '旋身后踢'],
  ['冲拳', '弓步推掌', '低踢', '白鹤亮翅'],
  ['快拳', '腾空冲拳', '前踢', '腾空飞踹'],
  ['点按拳', '推流重拳', '下滑扫腿', '上划高踢'],
  ['连敲拳', '合并重拳', '截流踢', '回滚鞭腿'],
  ['点选拳', '定框直拳', '划线扫腿', '上界高踢'],
  ['脉冲拳', '扭矩冲拳', '低位扫踢', '电驱侧踹'],
]
const lowKicks = [6, 25, 25, 25, 6, 25, 6, 6, 6, 25, 6, 25, 25]
const highKicks = [25, 7, 7, 7, 25, 7, 25, 25, 25, 7, 7, 7, 7]

// Each command has a separate anticipation, launch, strike, follow-through
// and reset. The last two values describe weight on the lead foot and lean
// at extension. Travel across the floor belongs entirely to stepDirection.
type CommandTrack = [...Track, lean: number]
const commands: Record<CommandDirection, Record<Normal, CommandTrack>> = {
  forward: {
    lp: [19, 21, 4, 21, 17, 18, 0],
    hp: [19, 3, 22, 21, 23, 17, 0.06],
    lk: [3, 14, 6, 14, 8, 16, 0],
    hk: [19, 24, 7, 24, 14, 9, 0.22],
  },
  back: {
    lp: [13, 20, 5, 20, 13, -7, 0],
    hp: [18, 20, 22, 4, 13, 13, -0.06],
    lk: [17, 24, 6, 24, 18, 20, 0.06],
    hk: [14, 24, 7, 2, 14, 11, -0.19],
  },
  north: {
    lp: [17, 23, 10, 23, 18, 18, 0],
    hp: [20, 14, 4, 2, 14, 22, -0.28],
    lk: [18, 19, 24, 17, 23, 30, 0.07],
    hk: [18, 2, 7, 6, 17, 14, 0],
  },
  south: {
    lp: [8, 14, 4, 14, 23, 7, 0],
    hp: [20, 2, 5, 14, 8, -10, 0.22],
    lk: [17, 14, 6, 8, 18, -2, 0.36],
    hk: [20, 8, 6, 14, 23, 19, 0.29],
  },
}
function directionPose(id: number, m: DirectionMove, age: number) {
  const { direction, key, startup, active, recovery, arc } = m
  const [wind, launch, hit, carry, reset, weight, lean] = commands[direction][key]
  const beat = age - startup
  const diving = direction === 'south' && key === 'hp'
  const rising = m.pose === 'upper'
  const sweeping = !!m.lowProfile && key !== 'lp'
  // The dive lands on its active frames. Launchers keep climbing past
  // contact and use the first part of recovery to get back to the floor.
  const start = startup * (diving ? 0.64 : rising ? 0.21 : 0.43)
  const end = diving ? 0.65 * active : active + 0.23 * recovery
  const flight = clamp((beat + start) / (start + end))
  const y = -arc * 4 * flight * (1 - flight)
  if (beat < 0) {
    const u = age / startup
    const plant = diving ? 0.36 : rising ? 0.61 : direction === 'back' ? 0.46 : 0.52
    const windup = ease(clamp(u / plant))
    const drive = ease(clamp((u - plant) / (1 - plant)))
    const shift = (direction === 'back' ? -10 : -6) * windup * (1 - drive)
    return body(u < plant ? wind : launch, shift + weight * drive * 0.55, y)
  }
  if (beat < active) {
    const t = beat / active
    let cel = hit
    let tilt = lean
    if (sweeping && key === 'hk') {
      cel = lowKicks[id]
      tilt = cel === 25 ? (id === 2 || id === 5 ? 0.03 : 0.15) : -lean * (1 - t)
    } else if (rising && (id === 0 || id === 11)) {
      cel = 27
      tilt = 0
    } else if (direction === 'forward' && key === 'hp' && id === 5) {
      cel = 27
    } else if (direction === 'north' && key === 'hk') {
      cel = highKicks[id]
      tilt = 0.25 * (t - 0.5) - (id === 8 ? 0.11 : 0)
    } else if (diving) tilt = 0.1 + t * 0.25
    else if (direction === 'back' && key === 'hk') tilt *= 0.35 + t
    const follow = m.pull ? -17 * ease(t) : (sweeping ? 7 : 4) * Math.sin(t * Math.PI)
    return body(cel, weight + follow, y, -1, tilt)
  }
  const u = clamp((beat - active) / recovery)
  const cel = u < 0.25 ? carry : u < 0.6 ? reset : u < 0.8 ? 23 : 16
  return body(cel, (m.pull ? -4 : weight) * (1 - ease(clamp(u * 2.1))), y)
}
// Keep close to the ground when sweeping. Heavy kick never reuses
// the low strike in its anticipation, so the guard cue stays readable.
function normal(id: number, key: Normal, air: boolean, sequence = 1): Track {
  switch (key) {
    case 'lp':
      return [air ? 2 : 23, 21, sequence % 2 === 0 && (id === 0 || id === 8 || id === 10) ? 5 : 4, 21, 23, 7]
    case 'hp':
      return [
        air ? 2 : 20,
        [21, 23, 16, 21, 18, 26, 20, 26, 26, 21, 21, 26, 19][id],
        22,
        23,
        16,
        [14, 10, 16, 9, 13, 21, 8, 13, 19, 16, 12, 17, 18][id],
      ]
    case 'lk':
      return [
        air ? 2 : id === 3 ? 14 : 17,
        id === 3 && !air ? 14 : 24,
        air ? 6 : lowKicks[id],
        air ? 2 : id === 3 ? 14 : 24,
        23,
        9,
      ]
    case 'hk':
      return [air ? 2 : 20, 24, highKicks[id], air ? 2 : 24, 23, 12]
  }
}
const series: Partial<Record<Technique, number[]>> = {
  rhythm: [6, 7, 25],
  reward: [4, 5, 4, 27],
  shadows: [22, 25],
  longtake: [19, 22, 25, 5],
  decode: [27, 4, 5, 4, 5, 22],
}
function attackPose(id: number, motion: Motion) {
  const { skill, moveAge: age } = motion
  if (motion.directional) return directionPose(id, motion.directional, age)
  const m = motion.attack!
  const tech = skill?.technique
  const air = motion.grounded === false && !tech
  const [wind, launch, hit, carry, recover, weight] = tech
    ? specials[tech]
    : normal(id, m.pose as Normal, air, motion.sequence)
  const { startup, active, recovery } = m
  const travel = weight + (m.extension ?? 0)
  const beat = age - startup
  if (motion.runningBlow) {
    // Sprint through the plant, drive from a low stance and rise at contact.
    if (beat < 0) {
      const u = age / startup
      return body(u < 0.3 ? 19 : u < 0.68 ? 14 : launch, -6 + 15 * u, -4 * u)
    }
    if (beat < active) {
      const u = beat / active
      return body(hit, travel + 8 * Math.sin(u * Math.PI), -10 - 14 * u, 0.3 + 0.46 * u)
    }
    const u = clamp((beat - active) / recovery)
    return body(
      u < 0.15 ? carry : u < 0.4 ? 24 : u < 0.67 ? 14 : 23,
      travel * (1 - ease(clamp(u * 2.5))),
      -24 * (1 - ease(clamp(u * 2.5))),
    )
  }
  if (beat < 0) {
    const u = age / startup
    const fire = [0.49, 0.63, 0.54, 0.74, 0.55, 0.44, 0.6, 0.42, 0.53, 0.57, 0.42, 0.64, 0.57][id]
    const rock = u < fire ? -ease(u / fire) : 1.6 * ease((u - fire) / (1 - fire)) - 1
    const takeoff = !air && id === 8 && (hit === 22 || hit === 25)
    const lift = takeoff ? -(hit === 25 ? 50 : 31) * clamp((u - 0.54) / 0.46) ** 2 : 0
    return body(u < fire ? wind : launch, rock * Math.abs(rock > 0 ? travel : weight) * 0.62, lift)
  }
  // The second and third PRs leave the hand during nominal recovery.
  if (tech === 'mergeRain') {
    const volley = Math.floor(beat / 9)
    const pulse = (beat % 9) / 9
    if (volley >= 2) return body(carry, travel * (1 - ease(clamp((beat - 18) / 4))))
    const cel = pulse < 0.4 ? (volley ? 5 : hit) : pulse < 0.7 ? 21 : 20
    return body(cel, travel * Math.cos(Math.PI * pulse), 0, pulse)
  }
  // Mark the floor on release. Wind the shoulder back while the warning
  // is live, and throw the follow-through only when the marked area fires.
  if (tech === 'labelBox' || tech === 'rollbackPatch') {
    const delay = tech === 'labelBox' ? labelZone.first : patchZone.first
    const lead = delay - beat
    if (lead > 5) return body(hit, travel - ease(beat / (delay - 5)) * 5)
    if (lead > 0) return body(wind, -7 + 17 * ease(1 - lead / 5))
    return body(carry, 17 + 4 * lead, 0, 0.4)
  }
  if (tech === 'flipKick') {
    // The engine supplies the ballistic arc. Keep the extended leg in
    // front until the last active frame, then tuck and roll at the apex.
    if (beat < active) {
      const u = beat / active
      return body(hit, travel * (1 - u), 0, 0.3 + 0.4 * u, -0.36 * u * u)
    }
    const turn = (beat - active) / Math.max(1, recovery - 4)
    if (turn >= 1) return body(motion.grounded ? recover : carry)
    return body(carry, 0, -5, -1, -0.36 - (Math.PI * 2 - 0.36) * ease(turn))
  }
  const run = tech && series[tech]
  if (run && skill?.spacing && beat < active) {
    const elapsed = tech === 'decode' ? beat - decodeDelay : beat
    if (elapsed < 0) return body(elapsed < -8 ? wind : launch, -8 + (beat / decodeDelay) * 14)
    const slot = Math.floor(elapsed / skill.spacing)
    const count = tech === 'decode' ? 3 + (motion.reward ?? 0) : run.length
    if (slot >= count) return body(23)
    const f = (elapsed % skill.spacing) / skill.spacing
    if (tech === 'longtake' && !slot)
      return body(f < 0.46 ? 19 : f < 0.8 ? 3 : 20, 5, -Math.sin(f * Math.PI) * 8)
    const k = tech === 'decode' && slot === count - 1 ? 22 : run[slot]
    const next = run[slot + 1]
    const leg = next === 25 || next === 7
    const prepare = leg ? 24 : slot === count - 1 ? carry : tech === 'longtake' ? 19 : 21
    const lift = id === 8 && k === 22 ? -30 * (1 - f) : 0
    return body(f < 0.58 ? k : prepare, travel * (1 - 1.34 * ease(f)), lift, f)
  }
  // Second and third slides are emitted on the simulation clock, 11 ticks apart.
  if (tech === 'slides' && beat < 25) {
    const f = beat % 11
    return body(f < 6 ? 27 : 26, Math.cos((f * Math.PI * 2) / 11) * 7)
  }
  if (beat < active) {
    const f = beat / active
    const lift =
      !air && id === 8 && hit === 22
        ? -32
        : !air && id === 8 && hit === 25
          ? -59
          : id === 0 && hit === 27
            ? -15
            : 0
    const glide = tech === 'fold' || tech === 'shoulder' || tech === 'react' || tech === 'servo'
    return body(
      hit,
      travel * (1 + 0.18 * Math.sin(f * Math.PI)),
      lift - (glide ? 2 : 0) * Math.sin(f * Math.PI),
      0.27 + 0.43 * f,
    )
  }
  const u = clamp((beat - active) / recovery)
  if (air && u > 0.33) return body(2)
  if (tech === 'uppercut' && motion.grounded) return body(u < 0.87 ? 14 : 23)
  if (!air && id === 8 && (hit === 22 || hit === 25) && u < 0.38) {
    return body(u < 0.14 ? hit : 2, travel * (1 - u), -(hit === 25 ? 59 : 32) * (1 - ease(u / 0.38)))
  }
  const relaxed = u < 0.5 ? carry : u < 0.83 ? recover : 16
  return body(
    relaxed,
    travel * (1 - ease(clamp(u * 1.45))) - Math.sin(u * Math.PI) * 2,
    0,
    u < 0.3 ? 0.7 + u : -1,
  )
}

// At smaller battle sizes, recover part of the space lost to the shorter
// arm or leg by shifting weight forward. Don't stretch the sprite or
// change the simulation, and stay centred on the feet outside the strike.
export function strikeWeight(motion: Motion, scale: number) {
  const m = motion.attack
  if (!m || motion.model || motion.skill || scale >= 1) return 0
  const age = motion.moveAge - m.startup
  const load = clamp(1 + Math.min(age / Math.min(4, m.startup), (m.active - age) / 5, 0))
  const ratio = motion.directional ? 0.78 : 0.56
  return Math.min(22, m.hitbox.reach * (1 - scale) * ratio) * ease(load)
}

// The stride counter travels with the fighter, so a slowed runner, a
// speeding one and a replay of either all plant their feet in the same place.
function sprintPose(id: number, stride: number) {
  const beat = (stride % 144) / 36
  const i = Math.floor(beat)
  const u = beat - i
  const flight = i % 2 ? Math.sin(u * Math.PI) : 0
  const push = i % 2 ? 0 : Math.sin(u * Math.PI)
  const lift = [8, 5, 7, 6, 10, 5, 7, 9, 13, 9, 10, 6, 12][id]
  const cel = [3, 19, 1, 17][i]
  // In contact, weight passes over a planted foot. The trailing toe
  // and leading heel recover this displacement on the airborne beats.
  const shift = (i % 2 ? u - 0.5 : 0.5 - u) * 22
  const dx = [-26, -19, 21, 2][i] + shift
  const tilt = [0.47, 0.48, 0.43, 0.5, 0.49, 0.43, 0.45, 0.47, 0.42, 0.49, 0.45, 0.43, 0.5][id]
  return body(cel, dx, flight ? -lift * flight : 0, -1, i < 2 ? 0 : tilt + 0.05 * push)
}

export function samplePose(id: number, pose: string, frame: number, phase: number, motion?: Motion) {
  if (motion?.attack && pose === motion.attack.pose) return attackPose(id, motion)
  const cycle = [39, 69, 70, 55, 47, 74, 63, 76, 31, 48, 37, 66, 45][id]
  const beat = (frame * Math.PI * 2) / cycle
  const sway = Math.sin(beat)
  const bounce = (1 - Math.cos(beat)) * 0.5
  switch (pose) {
    case 'walk': {
      const stride = [5, 6, 6, 4, 5, 6, 5, 6, 4, 6, 4, 6, 5][id]
      if (motion?.sprinting) return sprintPose(id, motion.stride ?? frame * 9)
      const t = motion?.stride !== undefined && !motion.model ? motion.stride / 36 : frame / stride
      const index = Math.floor(t) % 4
      const cel = [17, 1, 23, 18][index]
      return body(cel, 0, -2.5 * (1 + Math.cos(t * Math.PI)))
    }
    case 'dash': {
      const back = motion?.dir && motion.dashDir === -motion.dir
      const i = Math.min(3, Math.floor(frame / 3))
      return body(
        (back ? [24, 17, 18, 23] : [3, 19, 3, 18])[i],
        back ? -6 : 7,
        -Math.abs(Math.sin((frame * Math.PI) / 6)) * 8,
      )
    }
    case 'jump':
      return body(phase < 0.14 || phase > 0.88 ? 24 : 2, Math.sin(phase * Math.PI) * 4)
    case 'crouch':
      return body(14)
    case 'guard':
    case 'lowguard':
      return body(pose === 'guard' ? 13 : 8, -Math.min(8, motion?.guardstun ?? 0))
    case 'ko':
      return body(phase > 0.89 ? 15 : 9)
    case 'win':
      return body(11, 0, -Math.abs(Math.sin(frame * 0.078)) * 6)
    case 'hit':
      if (motion?.grounded && motion.stun && frame > 3) {
        if (motion.impactLevel === 'low') return body(frame < 8 ? 14 : 23, -4)
        if (motion.stun <= 4) return body(23, -5)
      }
      return body(9, -Math.max(0, 7 - frame) * 1.5)
    // Assists and recorded ghosts may only have a normalized phase.
    case 'upper':
      return body(phase < 0.45 ? 26 : phase < 0.63 ? 27 : 2)
    case 'cast':
      return body(phase < 0.3 ? 20 : phase < 0.77 ? 10 : 23)
    case 'hp':
    case 'lp':
    case 'lk':
    case 'hk': {
      const track = normal(id, pose, false)
      return body(track[phase < 0.2 ? 0 : phase < 0.45 ? 1 : phase < 0.61 ? 2 : phase < 0.82 ? 3 : 4])
    }
    default: {
      if (motion?.landing) return body(motion.landing >= 3 ? 14 : 23)
      // Bounce on the balls of the feet, rock in a low stance, or wait
      // with an open palm. Keep planted fighters on the ground.
      const breathing = [3, 1, 1, 2, 4, 1, 2, 2, 5, 3, 4, 1, 2][id]
      return body(16, sway * breathing, id === 0 ? -3 * bounce : id === 8 ? -10 * bounce : 0)
    }
  }
}
