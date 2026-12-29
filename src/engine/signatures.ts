import type { Effect, Player, Strike } from './battle.ts'
import { citations, decodeDelay, seedanceZone, inZone, packetRain, patchZone, veoDelay } from './zones.ts'
import type { Special } from '../data/fighters.ts'

/** The same collision, input, counter and meter rules apply to all techniques.
 * Each callback runs on the simulation clock, including the return effects. */
export type Script = {
  p: Player
  q: Player
  skill: Special
  attack: Strike
  hit: (attack: Strike, target?: Player) => boolean
  enemies: () => Player[]
  warn: (x: number, z: number, rx: number, rz: number, delay: number) => Effect
  fx: (kind: string, x: number, y: number, life: number, extra?: Partial<Effect>) => Effect
  shot: (
    kind: string,
    x: number,
    y: number,
    vx: number,
    life: number,
    w: number,
    h: number,
    attack: Strike,
    vy?: number,
    text?: string,
  ) => Effect
  add: (player: Player, amount: number) => void
  label: (player: Player, text: string) => void
  after: (ticks: number, action: () => void) => void
  sound: (key: string) => void
}

const FLOOR = 590
const clamp = (n: number, min = 62, max = 1218) => Math.max(min, Math.min(max, n))

// Unique objects such as a checkpoint or a coffee order cannot stack.
export function occupied(p: Player, skill: Special) {
  switch (skill.technique) {
    case 'rewind':
      return p.rewind > 0
    case 'busy':
      return p.busy > 0
    case 'reason':
      return p.thinking > 0
    case 'delivery':
      return p.coffee > 0
    case 'mesh':
      return p.mesh > 0
    case 'reviewGate':
      return p.resolveBuff > 0
    case 'delegate':
      return p.delegate > 0
    case 'boostFeed':
      return p.feedBoost > 0
    default:
      return false
  }
}

export function signature(s: Script) {
  const { p, q, skill, attack: a, hit, fx, shot, add, label, after, sound } = s
  const facing = p.dir
  const origin = p.x
  const lane = p.z
  const reach = skill.hitbox.reach
  const chest = p.y - 119
  const dx = Math.abs(p.x - q.x)
  const release = p.sequence
  const capture = q.escapes
  // An escape cancels the follow-up on the captured fighter,
  // even if they later step back onto the same spot.
  const escaped = () => q.escapes !== capture
  const aligned = (z: number, radius: number) => Math.abs(q.z - z) <= radius
  switch (skill.technique) {
    case 'reviewGate':
    case 'delegate': {
      const gate = skill.technique === 'reviewGate'
      if (gate) {
        p.slow = p.jam = p.fracture = 0
        p.resolveBuff = 150
      } else p.delegate = 180
      const remaining = () => gate ? p.resolveBuff : p.delegate
      const aura = fx(skill.technique, p.x, p.y, remaining())
      aura.update = (e) => {
        e.x = p.x
        e.y = p.y
        e.z = p.z
        if (!remaining() || p.fallen) e.life = 0
      }
      break
    }
    case 'rollbackPatch': {
      const { rx, rz, first } = patchZone
      const x = clamp(origin + facing * clamp((q.x - origin) * facing, 0, reach))
      const z = q.z
      s.warn(x, z, rx, rz, first)
      const cross = fx('rollbackPatch', x, FLOOR, first + 14, { z })
      cross.update = (e) => {
        if (e.age !== first || p.fallen) return
        for (const foe of s.enemies()) {
          if (foe.y >= FLOOR - 225 && inZone(foe, x, z, rx, rz)) hit({ ...a, dir: facing }, foe)
        }
      }
      break
    }
    case 'vmBurst': {
      for (const [i, offset] of [0, -24, 24].entries()) after(i * 9, () => {
        if (p.fallen || !p.hp) return
        const blast = shot('vmBurst', origin + 55 * facing, chest + offset, 18 * facing, 49, 54, 44,
          { ...a, dir: facing, launch: i === 2 ? 9 : 0 })
        blast.z = clamp(lane + offset, -88, 88)
      })
      break
    }
    case 'g1Drive':
      shot('g1Drive', origin + 60 * facing, FLOOR - 48, facing * 18, 48, 78, 50,
        { ...a, level: 'low', dir: facing })
      break
    case 'boostFeed': {
      p.feedBoost = 180
      const e = fx('boostFeed', origin, p.y, p.feedBoost)
      e.update = (f) => {
        f.x = p.x
        f.y = p.y
        f.z = p.z
        if (!p.feedBoost || p.fallen) f.life = 0
      }
      break
    }
    case 'seedance': {
      // The shot list freezes at release, never following the defender.
      const { rx, rz, first, second, third } = seedanceZone
      const x = clamp(origin + facing * clamp((q.x - origin) * facing, 0, reach))
      const z = q.z
      const e = fx('seedance', x, FLOOR, third + 12, { z })
      s.warn(x, z, rx, rz, first)
      e.update = (f) => {
        if (f.age === first) s.warn(x, z, rx, rz, second - first)
        else if (f.age === second) s.warn(x, z, rx, rz, third - second)
        else if (f.age !== third) return
        for (const foe of s.enemies()) {
          if (foe.fallen || foe.hp <= 0 || foe.y < FLOOR - 220 || !inZone(foe, x, z, rx, rz)) continue
          if (f.age === third) hit({ ...a, dir: facing }, foe)
          else hit({ ...a, dir: facing, damage: f.age === first ? 54 : 60, stun: 6, push: 1, launch: 0, status: undefined }, foe)
        }
      }
      break
    }
    case 'agree':
      // A subsequent successful hit on the marked target is echoed once.
      shot('agree', p.x + facing * 50, chest, facing * 15, 94, 67, 32, { ...a, agree: true })
      break
    case 'research': {
      // Read the post-movement position once, at the end of the interruptible cast.
      const { x, z } = q
      const { rx, rz, first, repeat, hits } = citations
      const last = first + (hits - 1) * repeat
      const e = fx('research', x, FLOOR - 103, last + 13, { z })
      s.warn(x, z, rx, rz, first)
      e.update = (f) => {
        const beat = f.age - first
        if (beat < 0 || beat % repeat || f.age > last) return
        // All three pages land on the same patch of floor. A player can
        // leave after a hit, or walk into a later page in a team fight.
        // The first two pages leave 13 frames to sidestep the next one.
        const blow =
          f.age === last
            ? { ...a, push: 13, launch: 12, stun: 27, heavy: true }
            : { ...a, damage: a.damage + (beat === 0 ? 20 : 0), stun: 7 }
        for (const target of s.enemies()) {
          if (!inZone(target, x, z, rx, rz) || FLOOR - target.y > 148) continue
          hit(blow, target)
        }
        if (f.age < last) s.warn(x, z, rx, rz, repeat)
      }
      break
    }
    case 'rewind': {
      const [health, x, y] = [p.hp, p.x, p.y]
      p.rewind = 120
      fx('rewind', x, y - 119, p.rewind)
      after(120, () => {
        if (p.hp <= 0) return
        const healed = clamp(health - p.hp, 0, 120)
        p.hp += healed
        p.x = x
        p.y = y
        p.z = lane
        p.vx = p.vy = p.throwAge = 0
        p.root = p.stun = p.guardstun = 0
        p.inv = Math.max(p.inv, 8)
        fx('perfect', p.x, p.y - 110, 18)
        label(p, '/rewind +' + healed)
        sound('heal')
      })
      break
    }
    case 'compact': {
      const x = dx > reach ? origin + facing * reach : q.x
      const y = q.y
      const e = fx('compact', x, y - 115, 55)
      const inside = markedArea(s, x, y, lane, 106, 44, 120, 18)
      e.update = (f) => {
        if (escaped()) {
          f.life = 0
          return
        }
        if (f.age === 18) {
          if (
            !inside() ||
            Math.abs(q.x - origin) > reach ||
            !hit({ ...a, damage: 70, push: 0, launch: 0, root: 26, stun: 14 })
          ) {
            f.life = 0
            return
          }
          f.removed = Math.min(30, q.meter)
          add(q, -f.removed)
          label(q, '−' + Math.floor(f.removed) + '% TOKEN')
        }
        if (f.age === 44 && f.removed !== undefined && inside())
          hit({ ...a, damage: a.damage + f.removed * 2 })
      }
      break
    }
    case 'banana': {
      const e = fx('banana', q.x, FLOOR - 16, 144, { z: q.z })
      e.update = (f) => {
        if (f.age >= 12 && aligned(f.z, 32) && Math.abs(q.x - f.x) < 60 && q.grounded && !q.inv) {
          hit({ ...a, level: 'low' })
          f.life = 0
        }
      }
      break
    }
    case 'veo': {
      const [x, y, z] = [q.x, q.y, q.z]
      fx('veo', x, y - 119, veoDelay + 18, { z, targetMate: q.mate })
      const inside = markedArea(s, x, y, z, 112, 44, 135, veoDelay)
      after(veoDelay, () => {
        if (escaped() || !inside() || !hit(a) || q.controlGuard) return
        fx('dust', q.x, q.y, 15, { z: q.z })
        q.x = x
        q.y = y
        q.z = z
        fx('star', x, y - 114, 23, { z })
      })
      break
    }
    case 'busy': {
      p.busy = 75
      p.resolveBuff = 180
      label(p, '高韧 3s')
      const e = fx('busy', p.x, chest, p.busy)
      e.update = (f) => {
        f.x = p.x
        f.y = p.y - 119
        f.z = p.z
        if (!p.busy) f.life = 0
      }
      break
    }
    case 'reason': {
      // The read is complete. A hit before this frame leaves no beam scheduled.
      fx('inference', origin, p.y - 114, 18, { dir: facing, z: lane })
      sound('special')
      const ahead = (q.x - origin) * facing
      if (ahead > 0 && ahead <= reach && aligned(lane, 45) && Math.abs(p.y - q.y) < 184)
        hit({ ...a, damage: a.damage + 24 * p.observed, dir: facing })
      break
    }
    case 'needle':
      shot('needle', p.x + 56 * facing, chest, 27 * facing, 48, 40, 12, { ...a, bypass: true })
      break
    case 'slides': {
      const x = origin + 50 * facing
      for (let i = 0; i < 3; i++)
        after(i * 11, () => {
          const level = (['high', 'mid', 'low'] as const)[i]
          const last = i === 2
          shot(
            'slides',
            x,
            FLOOR - 170 + i * 65,
            20 * facing,
            67,
            47,
            35,
            { ...a, level, launch: last ? 9 : 0, push: last ? 12 : 2 },
            0,
            String(i + 1),
          ).z = lane
        })
      break
    }
    case 'delivery': {
      p.coffee = 240
      const e = fx('delivery', origin, 146, p.coffee)
      const distance = (player: Player) => {
        if (!player.grounded || player.hp <= 0) return Infinity
        return ((player.x - origin) / 83) ** 2 + ((player.z - lane) / 38) ** 2
      }
      e.update = (f) => {
        f.y = 146 + 402 * Math.min(1, f.age / 60) ** 2
        if (f.age < 60) return
        const ownerDistance = distance(p),
          thiefDistance = distance(q)
        if (Math.min(ownerDistance, thiefDistance) > 1) return
        const nearest = ownerDistance <= thiefDistance ? p : q
        nearest.hp = Math.min(nearest.maxHp, nearest.hp + 90)
        nearest.caffeine = 135
        sound('heal')
        label(nearest, nearest === p ? '冰美式续命成功！' : '外卖被截胡了！')
        f.life = 0
        p.coffee = 0
      }
      break
    }
    case 'cursor': {
      const x = origin + clamp(q.x - origin, -reach, reach)
      const y = q.y
      const end = facing > 0 ? 1218 : 62
      const e = fx('cursor', x, y - 125, 63)
      const inside = markedArea(s, x, y, lane, 84, 36, 130, 18)
      e.update = (f) => {
        if (escaped() || (f.dragFrames && (q.controlGuard || !aligned(f.z, 36)))) {
          f.life = 0
          return
        }
        if (f.age === 18) {
          if (
            !inside() ||
            Math.abs(q.x - origin) > reach ||
            !hit({ ...a, damage: 82, push: 0, launch: 0, stun: 29, root: 30 }) ||
            q.controlGuard ||
            !q.root
          ) {
            f.life = 0
            return
          }
          // Match the hold to the actual root applied on contact, even if
          // resolve expires during the throw or the network rewinds it.
          f.dragFrames = Math.min(30, q.root)
        }
        if (!f.dragFrames || f.age > 18 + f.dragFrames) return
        const progress = (f.age - 18) / f.dragFrames
        q.x = x + (end - x) * (1 - Math.pow(1 - progress, 2))
        q.y = y + (FLOOR - y) * progress - 139 * Math.sin(progress * Math.PI)
        q.vx = q.vy = 0
        f.x = q.x
        f.y = q.y - 125
        f.z = q.z
        if (progress === 1) {
          f.age = 48 // Start the landing animation immediately on an abbreviated drag.
          q.y = FLOOR
          hit({ ...a, dir: -facing })
          fx('dust', end, FLOOR, 19, { z: q.z })
        }
      }
      break
    }
    case 'laugh':
      shot('laugh', p.x + 60 * facing, chest, 16 * facing, 85, 60, 40, { ...a, laugh: true })
      break
    case 'longtake': {
      const end = clamp(origin + facing * Math.min(reach, Math.max(0, dx - 105)))
      const e = fx('longtake', p.x, chest, 39)
      e.update = (f) => {
        if (p.sequence !== release || escaped() || p.stun || p.root) {
          f.life = 0
          return
        }
        if (f.age <= 9) p.x = origin + ((end - origin) * f.age) / 9
        f.x = p.x
        f.y = p.y - 119
        f.z = p.z
        if (
          ![10, 20, 30].includes(f.age) ||
          dx > reach ||
          !aligned(f.z, 36) ||
          (q.x - p.x) * facing < 0 ||
          Math.abs(q.x - p.x) > 180 ||
          Math.abs(q.y - p.y) > 145
        )
          return
        if (f.age === 30) {
          if (!hit({ ...a, dir: -facing, launch: 10, push: 15, stun: 25, heavy: true })) return
          const dest = clamp(q.x + facing * 111)
          if (Math.abs(q.x - dest) < 94) {
            if (q.controlGuard) return
            q.x = dest - facing * 99
          }
          p.x = dest
          f.x = dest
          p.dir = facing > 0 ? -1 : 1
        } else hit({ ...a, dir: facing })
      }
      break
    }
    case 'mesh': {
      p.mesh = 180
      p.controlGuard = 90
      p.slow = 0
      label(p, '免控 1.5s')
      const e = fx('mesh', clamp(origin + facing * 147), FLOOR - 109, p.mesh, { durability: 2 })
      e.update = (f) => {
        if (!p.mesh) f.life = 0
      }
      break
    }
    case 'packet': {
      // Each drop samples the same opponent afresh. The two envelopes in a
      // pair leave together at different heights and cannot steer in flight.
      const { interval, rx, rz, first, gap } = packetRain
      for (let wave = 0; wave < 3; wave++) {
        after(wave * interval, () => {
          if (q.fallen || !q.hp) return
          const { x, z } = q
          const last = wave === 2
          // Deferred waves run before the effect clock, the first one after it.
          // Compensate for the same-tick update so every cue gives 16 frames.
          const landing = first + (wave ? 1 : 0)
          s.warn(x, z, rx, rz, last ? landing : landing + gap)
          for (const offset of last ? [0] : [-16, 16]) {
            const flight = landing + (offset > 0 ? gap : 0)
            const parcel = shot(
              'packet',
              clamp(x + facing * offset),
              FLOOR - 148 - 18 * flight,
              0,
              flight,
              20,
              26,
              {
                ...a,
                level: 'high',
                refund: 5,
                damage: a.damage + (last ? 12 : 0),
                stun: last ? a.stun : 5,
                push: last ? 12 : 1,
                launch: last ? 11 : 0,
              },
              18,
              last ? 'bonus' : undefined,
            )
            parcel.dropX = x
            parcel.z = z
            parcel.dir = facing
          }
        })
      }
      break
    }
    case 'vacuum':
      shot('vacuum', origin, FLOOR - 26, facing * 19, 145, 49, 26, { ...a, level: 'low' })
      break
    case 'decode': {
      const count = 3 + p.reward
      // Skip the unused slash slots on a miss or after the last earned cut.
      const recover = () => {
        if (p.sequence === release && p.move === 'd') p.moveAge = skill.startup + skill.active
      }
      if (dx > reach || !aligned(lane, 38) || Math.abs(p.y - q.y) > 195) {
        fx('decode', origin + facing * reach, chest, 17, { dir: facing })
        recover()
        return
      }
      // Extra predictions extend the series at the original point. Missing
      // the first cut must never teleport MiMo onto a fleeing opponent.
      const x = q.x
      const y = q.y
      const inside = markedArea(s, x, y, lane, 110, 38, 135, decodeDelay)
      for (let i = 0; i < count; i++)
        after(decodeDelay + skill.spacing! * i, () => {
          if (
            p.sequence !== release ||
            p.move !== 'd' ||
            escaped() ||
            p.stun ||
            p.root ||
            p.hp <= 0 ||
            p.fallen
          )
            return
          const dir = i % 2 ? -facing : facing
          const last = i === count - 1
          // Keep the actual last slash visible through hitstop at every RL level.
          if (last) after(1, recover)
          fx('decode', x, y - 119, 17, { dir, z: lane })
          if (!inside() || Math.abs(q.x - origin) > reach) return
          const landed = hit({
            ...a,
            dir,
            heavy: last,
            push: last ? 14 : 1.5,
            launch: last ? 12 : 0,
            damage: a.damage + (last ? 24 : 0),
            stun: last ? 24 : 15,
          })
          if (landed && i === 0) {
            p.x = clamp(x - facing * 108)
            p.y = y
          }
        })
      break
    }
  }
}

// Share the same footprint between the telegraph and its collision check.
function markedArea(
  s: Script,
  x: number,
  y: number,
  z: number,
  rx: number,
  rz: number,
  height: number,
  delay: number,
) {
  s.warn(x, z, rx, rz, delay)
  return () => Math.abs(s.q.y - y) <= height && inZone(s.q, x, z, rx, rz)
}
