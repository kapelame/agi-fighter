import { passiveWindowFrames, passives } from '../data/passives.ts'
import type { Normal } from '../data/fighters.ts'
import type { Player, Strike } from './battle.ts'

// All memory lives on the fighter, including the priming hit. A network
// correction can therefore undo both halves of a passive activation.
export type PassiveHooks = {
  add: (p: Player, n: number) => void
  cue: (p: Player, text: string) => void
}

function resetChain(p: Player) {
  p.passiveWindow = p.passiveCount = p.passiveMemory = 0
  p.passiveTarget = -1
}

export function tickPassive(p: Player) {
  if (p.passiveCooldown) p.passiveCooldown--
  if (p.passiveActive) p.passiveActive--
  if (p.passiveFlash) p.passiveFlash--
  if (p.passiveWindow > 0 && --p.passiveWindow === 0) resetChain(p)
}

function ready(p: Player) {
  return !p.passiveCooldown && !p.passiveSpent && p.hp > 0 && !p.fallen && !p.model
}

function trigger(p: Player, hooks: PassiveHooks, text: string, duration = 0) {
  resetChain(p)
  p.passiveCooldown = passives[p.id].cooldown
  p.passiveSpent = !p.passiveCooldown
  p.passiveActive = duration
  p.passiveFlash = 54
  hooks.cue(p, text)
}

// React to the crossing, never just to a low reading. A lethal blow wins.
export function afterDamage(q: Player, before: number, hooks: PassiveHooks) {
  if (q.id !== 0 || !ready(q)) return
  const threshold = q.maxHp * 0.35
  if (before > threshold && q.hp <= threshold) {
    q.cooldowns.fill(0)
    heal(q, 120)
    hooks.add(q, 30)
    trigger(q, hooks, '融资 +120 HP')
  }
}

export function onBlock(p: Player, q: Player, a: Strike, perfect: boolean, hooks: PassiveHooks) {
  if (perfect && q.id === 1 && ready(q)) trigger(q, hooks, '减伤待命', 180)
  if (p.id === 2 && a.basic && ready(p)) trigger(p, hooks, '先手待命', 180)
}

export function afterSpend(p: Player, hooks: PassiveHooks) {
  if (p.id === 3 && p.meter <= 5 && ready(p)) trigger(p, hooks, '返还待命', 180)
}

function heal(p: Player, points: number) {
  const gain = Math.min(points, p.maxHp - p.hp)
  p.hp += gain
  return gain
}

export function onEscape(p: Player, hooks: PassiveHooks) {
  if (p.id !== 7 || !ready(p)) return
  p.fracture = p.jam = 0
  const gain = heal(p, 30)
  trigger(p, hooks, gain ? '净化 +' + gain : '净化')
}

export function onFastMove(p: Player, hooks: PassiveHooks) {
  if (p.id === 8 && ready(p) && ++p.passiveCount === passives[8].goal)
    trigger(p, hooks, '动能充满', 180)
}

const bits: Record<Normal, number> = { lp: 1, hp: 2, lk: 4, hk: 8 }

// Only personal, unblocked hits on an enemy fighter qualify. Never call
// strike() recursively: even a powered-up light button stays a light hit.
function bonus(p: Player, q: Player, a: Strike, hooks: PassiveHooks): number {
  if (!a.input || a.partner || p.model) return 0
  if (p.id === 10 && ready(p)) {
    if (a.basic) p.passiveWindow = passiveWindowFrames(p.id)
    else if (p.passiveWindow) {
      hooks.add(p, 10)
      trigger(p, hooks, p.jam ? '合并 +5' : '合并 +10')
    }
  }
  // Sample before the defender earns meter for taking this hit.
  if (p.id === 11 && a.basic && q.meter >= 60 && ready(p)) {
    hooks.add(q, -8)
    hooks.add(p, 8)
    trigger(p, hooks, '偷取 8')
  }
  if (p.id === 9 && ready(p)) {
    if (!p.passiveWindow) p.passiveWindow = passiveWindowFrames(p.id)
    if (++p.passiveCount === passives[9].goal) {
      for (let i = 0; i < p.cooldowns.length; i++) p.cooldowns[i] = Math.max(0, p.cooldowns[i] - 75)
      trigger(p, hooks, '冷却 -1.25 秒')
    }
  }
  if (!a.basic) return 0
  const key = a.input as Normal
  if (p.passiveActive && p.id !== 1) {
    if (p.id === 8 && key !== 'hp' && key !== 'hk') return 0
    p.passiveActive = 0
    if (p.id === 3 && p.hp > 0) {
      hooks.add(p, 12)
      hooks.cue(p, p.jam ? '算力 +6' : '算力 +12')
    }
    if (p.id === 2 || p.id === 8) {
      const damage = p.id === 2 ? 15 : 32
      hooks.cue(p, '伤害 +' + damage)
      return damage
    }
  }
  if (!ready(p)) return 0
  if (p.id === 4) {
    if (!p.passiveWindow) p.passiveWindow = passiveWindowFrames(p.id)
    const bit = bits[key]
    if (!(p.passiveMemory & bit)) {
      p.passiveMemory |= bit
      if (++p.passiveCount === passives[4].goal) {
        trigger(p, hooks, '续写 +25')
        return 25
      }
    }
  } else if (p.id === 6) {
    const kind = key === 'lp' || key === 'hp' ? 1 : 2
    if (p.passiveMemory && kind !== p.passiveMemory) {
      const gain = heal(p, 36)
      trigger(p, hooks, gain ? '生命 +' + gain : '混音完成')
    } else {
      p.passiveMemory = kind
      p.passiveWindow = passiveWindowFrames(p.id)
    }
  }
  return 0
}

export function passiveDamage(p: Player, q: Player, a: Strike, base: number, hooks: PassiveHooks) {
  const damage = base + bonus(p, q, a, hooks)
  if (q.id === 12 && a.launch > 0 && ready(q)) {
    trigger(q, hooks, '减伤 30%')
    return Math.max(1, Math.round(damage * 0.7))
  }
  if (q.id === 1 && q.passiveActive && !a.bypass) {
    q.passiveActive = 0
    hooks.cue(q, '减伤 40%')
    return Math.max(1, Math.round(damage * 0.6))
  }
  if (q.id === 5 && ready(q)) {
    // A different attacker or attack breaks the pattern, even in mirror matches.
    const seat = p.index + (p.mate ? 2 : 0)
    if (!a.basic || !a.input) resetChain(q)
    else {
      const bit = bits[a.input as Normal]
      if (q.passiveTarget === seat && q.passiveMemory === bit) {
        trigger(q, hooks, '减伤 35%')
        return Math.max(1, Math.round(damage * 0.65))
      }
      q.passiveWindow = passiveWindowFrames(q.id)
      q.passiveMemory = bit
      q.passiveTarget = seat
    }
  }
  return damage
}
