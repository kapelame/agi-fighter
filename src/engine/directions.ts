import type { Move, Normal } from '../data/fighters.ts'
import type { Player } from './battle.ts'

// The guide, keyboard and virtual stick all use the same ordering. North and
// south are fixed stage directions. Forward and back follow the fighter.
export const directions = ['forward', 'back', 'north', 'south'] as const
export type CommandDirection = (typeof directions)[number]
export const directionKeys = ['lp', 'hp', 'lk', 'hk'] as const

export function readDirection(keys: ReadonlySet<string>, facing: number): CommandDirection | undefined {
  const x = Number(keys.has('right')) - Number(keys.has('left'))
  if (x) return x === facing ? 'forward' : 'back'
  const z = Number(keys.has('south')) - Number(keys.has('north'))
  if (z) return z > 0 ? 'south' : 'north'
}

export type DirectionMove = Move & {
  direction: CommandDirection
  key: Normal
  name: string
  desc: string
  level: 'low' | 'mid' | 'high'
  travel: number // signed travel toward the rival, in pixels
  lane: number // signed travel along the stage's depth axis
  depth: number // collision tolerance at full extension
  arc: number // vertical lift of the attack cel, independent of jump physics
}

function move(
  direction: CommandDirection,
  key: Normal,
  name: string,
  desc: string,
  level: DirectionMove['level'],
  [startup, active, recovery]: [number, number, number],
  [damage, stun, push, launch]: [number, number, number, number],
  [reach, top, bottom]: [number, number, number],
  [travel, lane, depth, arc]: [number, number, number, number],
  extras: Pick<Move, 'pull' | 'lowProfile'> = {},
): DirectionMove {
  return {
    direction,
    key,
    name,
    desc,
    level,
    pose: direction === 'north' && key === 'hp' ? 'upper' : key,
    startup,
    active,
    recovery,
    damage,
    stun,
    push,
    launch,
    hitbox: { reach, top, bottom },
    travel,
    lane,
    depth,
    arc,
    step: travel,
    extension: Math.max(8, reach - { lp: 111, hp: 122, lk: 123, hk: 137 }[key]),
    ...extras,
  }
}

// One strike per press. Keep the original forward follow-up windows: the extra
// range is paid for in damage or knockback, never in extra turns of hitstun.
// prettier-ignore
export const directionMoves: Record<CommandDirection, Record<Normal, DirectionMove>> = {
  forward: {
    lp: move('forward', 'lp', '突进刺拳', '抢步起手，接轻脚', 'mid',
      [4, 4, 7], [38, 13, 3, 0], [138, 178, 110], [98, 0, 30, 0]),
    hp: move('forward', 'hp', '冲肩重拳', '长距离撞退', 'mid',
      [9, 6, 16], [79, 21, 19, 5], [154, 179, 76], [153, 0, 31, 0]),
    lk: move('forward', 'lk', '贴地滑铲', '低姿滑进，破站防', 'low',
      [5, 5, 9], [39, 13, 5, 0], [158, 78, 7], [144, 0, 28, 0], { lowProfile: true }),
    hk: move('forward', 'hk', '飞身侧踢', '远身踢飞，破蹲防', 'high',
      [11, 6, 17], [76, 21, 15, 10], [174, 210, 114], [164, 0, 33, 36]),
  },
  back: {
    lp: move('back', 'lp', '撤步直拳', '退半步截击', 'mid',
      [5, 4, 9], [41, 13, 6, 0], [154, 182, 121], [-20, 0, 33, 0]),
    hp: move('back', 'hp', '回身勾拳', '先撤后勾，拉回身前', 'mid',
      [11, 5, 18], [77, 19, 0, 0], [155, 180, 87], [14, 0, 37, 0], { pull: true }),
    lk: move('back', 'lk', '退身截腿', '退步踢胫，截住追击', 'low',
      [7, 6, 11], [47, 15, 10, 0], [163, 110, 18], [-32, 0, 35, 0]),
    hk: move('back', 'hk', '后仰翻踢', '后翻踢起，迎击跳入', 'high',
      [10, 7, 20], [84, 24, 7, 15], [166, 257, 91], [-36, 0, 38, 38]),
  },
  north: {
    lp: move('north', 'lp', '侧闪掌', '上移拍掌，切入侧面', 'mid',
      [5, 4, 10], [40, 14, 4, 0], [128, 171, 93], [47, -30, 42, 0]),
    hp: move('north', 'hp', '斜挑升龙', '上移挑空，追击空敌', 'mid',
      [9, 7, 20], [81, 24, 5, 16], [134, 266, 59], [69, -27, 38, 24]),
    lk: move('north', 'lk', '移步膝撞', '斜进顶膝，接重拳', 'mid',
      [6, 5, 10], [49, 15, 3, 0], [120, 152, 61], [88, -24, 36, 12]),
    hk: move('north', 'hk', '旋风摆腿', '上移横扫，击退侧敌', 'high',
      [13, 8, 19], [87, 22, 17, 8], [170, 210, 110], [72, -42, 56, 20]),
  },
  south: {
    lp: move('south', 'lp', '潜身腹击', '下移压身，近身抢攻', 'mid',
      [4, 4, 10], [39, 12, 2, 0], [125, 121, 60], [50, 28, 36, 0], { lowProfile: true }),
    hp: move('south', 'hp', '俯冲砸拳', '下移重砸，破蹲防', 'high',
      [14, 5, 19], [95, 24, 10, 0], [152, 218, 79], [111, 38, 45, 28]),
    lk: move('south', 'lk', '切步扫踝', '下移扫踝，破站防', 'low',
      [6, 5, 12], [48, 14, 7, 0], [143, 73, 5], [66, 34, 39, 0], { lowProfile: true }),
    hk: move('south', 'hk', '沉身旋扫', '大范围扫堂，绊倒对手', 'low',
      [12, 8, 21], [83, 21, 9, 7], [176, 81, 5], [79, 40, 57, 0], { lowProfile: true }),
  },
}

// Keep each fighter's timing, power and reach differences within the move's
// budget. Construct once at the press, never during collision or rendering.
const baseline: Record<Normal, [number, number, number]> = {
  lp: [4, 42, 119],
  hp: [9, 83, 132],
  lk: [5, 46, 133],
  hk: [11, 78, 149],
}
export function getDirectionMove(direction: CommandDirection, key: Normal, base: Move): DirectionMove {
  const m = directionMoves[direction][key]
  const [startup, damage, reach] = baseline[key]
  const extra = Math.max(-5, Math.min(9, base.hitbox.reach - reach))
  return {
    ...m,
    startup: m.startup + base.startup - startup,
    damage: m.damage + base.damage - damage,
    hitbox: { ...m.hitbox, reach: m.hitbox.reach + extra },
    extension: (m.extension ?? 0) + extra,
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const smooth = (t: number) => t * t * (3 - 2 * t)

function offset(move: DirectionMove, t: number) {
  // Wind the hook up out of punching range before closing for the pull.
  if (move.pull) return t < 0.4 ? -34 * smooth(t / 0.4) : -34 + (34 + move.travel) * smooth((t - 0.4) / 0.6)
  if (move.travel < 0) return move.travel * (1 - (1 - t) ** 2)
  if (move.lowProfile) return move.travel * t
  return move.travel * smooth(t)
}

// Integrate cumulative distances over pose progress. Haste, hitstop, recovery
// cancels and rollbacks must never duplicate a step or extend its distance.
export function stepDirection(p: Player, q: Player, move: DirectionMove) {
  if (p.stepProgress >= 1) return
  const start = p.stepProgress
  const end = Math.min(1, (p.moveAge + 1) / move.startup)
  p.stepProgress = end
  const travel = offset(move, end) - offset(move, start)
  const room = Math.max(0, (q.x - p.x) * p.dir - 120)
  p.x = clamp(p.x + p.dir * Math.min(travel, room), 62, 1218)
  if (move.lane) {
    let step = move.lane * (smooth(end) - smooth(start))
    // Holding W or S through a confirmed J → U → K should stop on the
    // opponent's flank. Never reverse a step or chase an escaping opponent.
    if (q.pressureHits && q.lastAttacker === p.index + (p.mate ? 2 : 0)) {
      const sign = Math.sign(step)
      const space = Math.max(0, 31 + (q.z - p.z) * sign)
      step = sign * Math.min(Math.abs(step), space)
    }
    p.z = clamp(p.z + step, -88, 88)
  }
}
