import type { Player } from './battle.ts'
import type { Normal } from '../data/fighters.ts'
import { partnerSkillStep, type PartnerHooks } from './partner-skills.ts'

type Style = {
  speed: number
  gap: number
  rest: number
  block: number
  role: 'flank' | 'chase'
  attacks: (Normal | 'lift')[]
}

// Individual footwork, guard tendencies and attack rhythms. Rest starts at
// the end of recovery. A partner never cancels a normal into another hit.
const styles: Style[] = [
  { speed: 5.5, gap: 115, rest: 39, block: 2, role: 'chase', attacks: ['lift', 'lp', 'hk', 'lk'] }, // GPT
  { speed: 4.9, gap: 123, rest: 40, block: 4, role: 'chase', attacks: ['hp', 'lk', 'lp', 'lift'] }, // Claude
  { speed: 6.3, gap: 112, rest: 46, block: 1, role: 'chase', attacks: ['lk', 'lift', 'hk'] }, // Gemini
  { speed: 5.1, gap: 127, rest: 41, block: 3, role: 'chase', attacks: ['lk', 'hp', 'lift'] }, // DeepSeek
  { speed: 5.8, gap: 108, rest: 48, block: 1, role: 'flank', attacks: ['lp', 'lk', 'hk', 'lift'] }, // Kimi
  { speed: 5.5, gap: 112, rest: 36, block: 3, role: 'flank', attacks: ['lp', 'hp', 'lk', 'hk'] }, // GLM
  { speed: 5.4, gap: 133, rest: 32, block: 2, role: 'flank', attacks: ['hp', 'hk', 'lp'] }, // MiniMax
  { speed: 5.2, gap: 127, rest: 36, block: 4, role: 'flank', attacks: ['hk', 'lift', 'lk', 'hp'] }, // Hunyuan
  { speed: 6.7, gap: 105, rest: 40, block: 1, role: 'flank', attacks: ['hk', 'lp', 'lift', 'hp'] }, // MiMo
  { speed: 5.8, gap: 120, rest: 42, block: 3, role: 'chase', attacks: ['lp', 'lk', 'lift', 'hp'] }, // Doubao
  { speed: 6.4, gap: 103, rest: 41, block: 1, role: 'flank', attacks: ['lk', 'lp', 'lift', 'hk'] }, // Ani
  { speed: 5.2, gap: 124, rest: 43, block: 3, role: 'chase', attacks: ['lp', 'hp', 'lk'] }, // Jolly
  { speed: 5.9, gap: 112, rest: 46, block: 2, role: 'chase', attacks: ['hk', 'lk', 'hp', 'lift'] }, // G1
]

function targetOf(a: Player, enemy: Player, style: Style) {
  const rival = enemy.ally
  if (!rival || rival.hp <= 0) return enemy
  const rivalRange = Math.abs(a.x - rival.x) + Math.abs(a.z - rival.z) * 1.5
  const enemyRange = Math.abs(a.x - enemy.x) + Math.abs(a.z - enemy.z) * 1.5
  // An intervening opponent is worth engaging. A flanker can instead
  // pressure its captain, particularly when the captain is vulnerable.
  const bias = style.role === 'flank' ? 74 : 0
  return rivalRange + bias < enemyRange ? rival : enemy
}

function limit(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

// The owner is a human or AI fighter. The companion has its own Player state
// so rewind, hitstop and a late packet all use the same simulation clock.
export function partnerStep(
  a: Player,
  owner: Player,
  enemy: Player,
  tick: number,
  hooks: PartnerHooks,
): void {
  const style = styles[a.id]
  const age = ++a.partnerAge
  a.frame++
  a.guard = a.crouch = false
  if (a.partnerWait) a.partnerWait--
  if (a.cooldowns[0]) a.cooldowns[0]--
  if (age <= 18) {
    a.guard = true
    a.anim('guard')
    return
  }

  if (a.move) {
    const m = a.attack!
    const t = ++a.moveAge - m.startup
    if (t < m.active + m.recovery) {
      a.anim(
        m.pose,
        t < 0
          ? (0.45 * a.moveAge) / m.startup
          : t < m.active
            ? 0.45 + (0.1 * t) / m.active
            : 0.55 + (0.45 * (t - m.active)) / m.recovery,
      )
      return
    }
    a.stopAttack()
  }

  if (partnerSkillStep(a, owner, enemy, hooks)) return

  const target = targetOf(a, enemy, style)
  const dx = target.x - a.x,
    dz = target.z - a.z
  const distance = Math.abs(dx)
  if (dx !== 0) a.dir = dx > 0 ? 1 : -1
  const threat = target.attack
  const defend =
    threat &&
    target.dir !== a.dir &&
    distance < threat.hitbox.reach + 60 &&
    Math.abs(dz) < 40 &&
    target.moveAge < threat.startup + threat.active &&
    (target.sequence + a.sequence + a.id) % 6 < style.block
  if (defend) {
    a.dash = 0
    a.guard = true
    a.crouch = target.move === 'lk'
    a.anim('guard')
    return
  }

  const action = style.attacks[a.sequence % style.attacks.length]
  const key = action === 'lift' ? 'hp' : action
  const normal = a.data.basics[key]
  const height = target.y - a.y
  const opening =
    !target.protection && !target.inv && !target.throwAge && !(target.locked && target.pressureHits >= 2)
  // Let the original summoning technique play and let a defender escape.
  // GLM's first autonomous shot and MiniMax's final camera beat
  // both need a little more room than the other opening effects.
  const ready = age >= (a.id === 5 || a.id === 6 ? 108 : 96) && !a.partnerWait
  const offset = Math.abs(owner.x - target.x)
  const flankAt = style.role === 'flank' ? 305 : 245
  let side = owner.x < target.x ? -1 : 1
  const flankSpace = side < 0 ? 1218 - target.x : target.x - 62
  if (offset < flankAt && flankSpace >= 88) side *= -1
  const crossing = (a.x - target.x) * side < 0
  const pinned = offset < flankAt && flankSpace < 88
  const crowded = Math.abs(owner.x - a.x) < 76 && Math.abs(owner.z - a.z) < 45
  if (
    ready &&
    opening &&
    !(crowded && (crossing || (pinned && offset >= 116 && distance > offset / 2 + 4))) &&
    distance > 55 &&
    distance <= normal.hitbox.reach + 30 &&
    Math.abs(dz) <= 30 &&
    height > -normal.hitbox.top &&
    height < 95
  ) {
    a.stopAttack()
    a.move = key
    a.sequence++
    a.boosted = action === 'lift'
    a.contacts = a.hits = a.frame = 0
    a.partnerWait = normal.startup + normal.active + normal.recovery + style.rest + ((tick + a.id) % 11)
    a.anim(key)
    return
  }

  // Slide to the other side when the owner closes in. If a wall blocks
  // that route, stand abreast then advance or withdraw between punches.
  let spacing = style.gap + (a.partnerWait > 12 ? 47 : 0)
  if (pinned) {
    // Use the front of the lane when possible. At the edge of the stage
    // the only space for a third fighter may be between the other two.
    spacing =
      offset >= 116 ? limit(offset / 2, 60, style.gap) : Math.min(normal.hitbox.reach + 24, offset + 94)
    if (a.partnerWait > 12) spacing = offset + 96
  }
  const goal = limit(target.x + side * spacing, 62, 1218)
  const lane = owner.z > target.z || (owner.z === target.z && target.z > 0) ? -1 : 1
  const shoulder = crossing ? 47 : Math.abs(goal - owner.x) < 145 ? 26 : 10
  let goalZ = target.z + lane * shoulder
  if (Math.abs(goalZ) > 88) goalZ = target.z - lane * shoulder
  const x = goal - a.x,
    z = goalZ - a.z
  if (Math.abs(x) > 232 && age >= a.dashUntil) {
    a.dash = 12
    a.dashUntil = age + 64
    a.dashDir = Math.sign(x)
  }
  if (a.dash && (Math.abs(x) < 18 || Math.sign(x) !== a.dashDir)) a.dash = 0
  const dashing = a.dash > 0
  if (dashing) a.dash--
  const speed = style.speed * (dashing ? 2.4 : 1)
  const moving = Math.abs(x) > 3 || Math.abs(z) > 3
  if (moving) {
    const scale = Math.max(1, Math.hypot(x, z / 0.68) / speed)
    a.x = limit(a.x + x / scale, 62, 1218)
    a.z = limit(a.z + z / scale, -88, 88)
  }
  a.anim(dashing ? 'dash' : moving ? 'walk' : 'idle')
}
