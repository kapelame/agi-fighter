import type { Effect, Player, Strike } from './battle.ts'
import type { Special } from '../data/fighters.ts'

/** The same collision, input, counter and meter rules apply to all techniques.
 * Each callback runs on the simulation clock, including the return effects. */
export type Script = {
  p: Player
  q: Player
  skill: Special
  attack: Strike
  hit: (attack: Strike) => boolean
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
  // Delayed locks belong to the captured fighter. An escape breaks
  // the lock even if they later step back onto the same spot.
  const escaped = () => q.escapes !== capture
  const aligned = (z: number, radius: number) => Math.abs(q.z - z) <= radius
  switch (skill.technique) {
    case 'agree':
      // A subsequent successful hit on the marked target is echoed once.
      shot('agree', p.x + facing * 50, chest, facing * 15, 94, 67, 32, { ...a, agree: true })
      break
    case 'research': {
      const e = fx('research', q.x, q.y - 119, 72, { z: q.z })
      e.update = (f) => {
        if (escaped()) {
          f.life = 0
          return
        }
        // Tracking speed is deliberately capped so a dash can evade a citation.
        f.x += clamp(q.x - f.x, -9, 9)
        f.y += clamp(q.y - 119 - f.y, -13, 13)
        f.z += clamp(q.z - f.z, -1.25, 1.25)
        if (![18, 34, 50].includes(f.age)) return
        if (!aligned(f.z, 34) || Math.abs(q.x - f.x) > 96 || Math.abs(q.y - 119 - f.y) > 148) return
        hit(f.age === 50 ? { ...a, push: 13, launch: 12, stun: 27, heavy: true } : a)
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
      const e = fx('compact', dx > reach ? origin + facing * reach : q.x, q.y - 115, 45)
      e.update = (f) => {
        if (escaped() || (f.removed !== undefined && !aligned(f.z, 44))) {
          f.life = 0
          return
        }
        if (f.age === 8 && aligned(f.z, 44) && Math.abs(q.x - f.x) < 106 && Math.abs(q.x - origin) <= reach) {
          if (hit({ ...a, damage: 22, push: 0, launch: 0, root: 26, stun: 14 })) {
            f.removed = Math.min(30, q.meter)
            add(q, -f.removed)
            label(q, '−' + Math.floor(f.removed) + '% TOKEN')
          }
        }
        if (f.removed !== undefined) {
          f.x = q.x
          f.y = q.y - 115
          f.z = q.z
          if (f.age === 34) hit({ ...a, damage: a.damage + f.removed * 2 })
        }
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
      fx('veo', x, y - 119, 62, { z, targetMate: q.mate })
      after(44, () => {
        if (escaped() || !aligned(z, 44) || !hit(a)) return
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
      const previous = q.sequence
      p.thinking = 63
      const e = fx('reason', p.x, chest, p.thinking)
      e.update = (f) => {
        f.x = p.x
        f.y = p.y - 119
        f.z = p.z
        const observed = Math.min(3, q.sequence - previous)
        f.text = String(observed)
        if (f.age !== 63) return
        const dir = p.x < q.x ? 1 : -1
        fx('inference', p.x, p.y - 114, 18, { dir })
        sound('special')
        if (aligned(f.z, 45) && Math.abs(p.y - q.y) < 184) hit({ ...a, damage: a.damage + 24 * observed, dir })
      }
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
        label(nearest, nearest === p ? '外卖已送达！' : '截胡成功！')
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
      e.update = (f) => {
        if (escaped() || (f.grabbed && !aligned(f.z, 36))) {
          f.life = 0
          return
        }
        if (
          f.age === 18 &&
          aligned(f.z, 36) &&
          Math.abs(q.x - x) < 79 &&
          Math.abs(q.y - y) < 130 &&
          Math.abs(q.x - origin) <= reach
        ) {
          f.grabbed = hit({ ...a, damage: 27, push: 0, launch: 0, stun: 29, root: 30 })
        }
        if (!f.grabbed || f.age > 48) return
        const progress = clamp((f.age - 18) / 30, 0, 1)
        q.x = x + (end - x) * (1 - Math.pow(1 - progress, 2))
        q.y = y + (FLOOR - y) * progress - 139 * Math.sin(progress * Math.PI)
        q.vx = q.vy = 0
        f.x = q.x
        f.y = q.y - 125
        f.z = q.z
        if (f.age === 48) {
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
          Math.abs(q.x - p.x) > 180 ||
          Math.abs(q.y - p.y) > 145
        )
          return
        if (f.age === 30) {
          const dest = clamp(q.x + facing * 111)
          if (Math.abs(q.x - dest) < 94) q.x = dest - facing * 99
          p.x = dest
          f.x = dest
          p.dir = facing > 0 ? -1 : 1
          hit({ ...a, dir: -facing, launch: 10, push: 15, stun: 25, heavy: true })
        } else hit({ ...a, dir: facing })
      }
      break
    }
    case 'mesh': {
      p.mesh = 180
      const e = fx('mesh', clamp(origin + facing * 147), FLOOR - 109, p.mesh, { durability: 2 })
      e.update = (f) => {
        if (!p.mesh) f.life = 0
      }
      break
    }
    case 'packet': {
      for (let i = 0; i < 5; i++)
        after(i * 9, () => {
          // New aim per packet. Red envelopes fall vertically in a loose spread.
          const drift = [-40, 38, 0, -29, 25][i]
          const last = i === 4
          shot(
            'packet',
            clamp(q.x + drift),
            125,
            facing * 0.1,
            39,
            20,
            26,
            { ...a, level: 'high', refund: 4, push: last ? 12 : 1, launch: last ? 11 : 0 },
            16,
          ).z = q.z
        })
      break
    }
    case 'vacuum':
      shot('vacuum', origin, FLOOR - 26, facing * 19, 145, 49, 26, { ...a, level: 'low' })
      break
    case 'decode': {
      const count = 3 + p.reward
      if (dx > reach || !aligned(lane, 38) || Math.abs(p.y - q.y) > 195) {
        fx('decode', origin + facing * reach, chest, 17, { dir: facing })
        return
      }
      // A longer RL streak validates more speculative predictions.
      for (let i = 0; i < count; i++)
        after(5 * i, () => {
          if (
            p.sequence !== release ||
            escaped() ||
            !aligned(p.z, 38) ||
            p.stun ||
            p.root ||
            Math.abs(q.x - origin) > reach + 90
          )
            return
          const dir = i % 2 ? -facing : facing
          const last = i === count - 1
          fx('decode', q.x, q.y - 119, 17, { dir, z: q.z })
          if (i === 0) {
            p.x = clamp(q.x - facing * 108)
            p.y = q.y
          }
          hit({
            ...a,
            dir,
            heavy: last,
            push: last ? 14 : 1.5,
            launch: last ? 12 : 0,
            damage: a.damage + (last ? 24 : 0),
            stun: last ? 24 : 15,
          })
        })
      break
    }
  }
}
