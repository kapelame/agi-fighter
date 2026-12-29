import { inZone, partnerArea } from './zones.ts'
import type { Effect, Player, Strike } from './battle.ts'

export type PartnerHooks = {
  teammate?: Player
  label: (player: Player, text: string) => void
  fx: (kind: string, x: number, y: number, life: number, extra: Partial<Effect>) => Effect
  hit: (target: Player, attack: Strike) => boolean
  add: (target: Player, amount: number) => void
  sound: (key: string) => void
}

type PartnerSkill = {
  name: string
  desc: string
  cooldown: number
} & (
  | {
      hit: Strike
      followup?: Strike
      drain?: number
      healOnHit?: number
      kickOffset?: number
      bonus?: (owner: Player) => number
    }
  | { support: (owner: Player, ally: Player, hooks: PartnerHooks) => void }
)

// Same order as the summon roster. Cooldowns start on release, not on entry.
export const partnerSkills: PartnerSkill[] = [
  {
    name: '帧间落雷',
    desc: '偷6算力，敌方限流减半',
    cooldown: 270,
    hit: { damage: 90, stun: 11, push: 6, launch: 4, status: 'jam' },
    drain: 6,
  },
  {
    name: '法典护身',
    desc: '封号圈禁技，护甲抵半伤',
    cooldown: 300,
    support(owner, _, hooks) {
      owner.ward = 180
      hooks.sound('perfect')
    },
  },
  {
    name: '双星夹击',
    desc: '猫爪双星连打，二击挑空',
    cooldown: 288,
    hit: { damage: 55, stun: 8, push: 1.5, launch: 0 },
    followup: { damage: 75, stun: 10, push: 5, launch: 10 },
  },
  {
    name: '缓存补给',
    desc: 'KV缓存回血能，溢出奶队友',
    cooldown: 360,
    support(owner, ally, hooks) {
      const healed = Math.min(owner.maxHp - owner.hp, 54)
      owner.hp += healed
      // Reuse unspent healing for the other living fighter, never revive a KO.
      const mate = hooks.teammate
      if (mate && !mate.fallen && mate.hp > 0) {
        const share = Math.min(mate.maxHp - mate.hp, 54 - healed)
        if (share > 0) {
          mate.hp += share
          hooks.label(mate, '缓存共享  HP +' + share)
        }
      }
      ally.hp = Math.min(ally.maxHp, ally.hp + 36)
      const before = owner.meter
      hooks.add(owner, 8)
      const gain = Math.floor(owner.meter - before)
      const receipt = [healed && 'HP +' + healed, gain && '算力 +' + gain].filter(Boolean)
      if (receipt.length) hooks.label(owner, receipt.join('  '))
      hooks.sound('heal')
    },
  },
  {
    name: '长文回响',
    desc: '按近4秒记仇增伤并破甲',
    cooldown: 288,
    hit: { damage: 40, stun: 7, push: 2, launch: 0 },
    followup: { damage: 42, stun: 9, push: 4, launch: 0, status: 'fracture' },
    bonus: (owner) =>
      4 *
      Math.min(
        6,
        owner.trace.reduce((n, frame) => n + frame.events.length, 0),
      ),
  },
  {
    name: '漏洞标记',
    desc: '贴上Z标签3秒，易伤+25%',
    cooldown: 324,
    hit: { damage: 60, stun: 8, push: 5, launch: 0, mark: true },
  },
  {
    name: '定格快门',
    desc: '喀嚓定格镜头，短暂定身',
    cooldown: 300,
    hit: { damage: 70, stun: 6, push: 1, launch: 0, root: 15 },
  },
  {
    name: '阴阳返照',
    desc: '太极借力，2秒反弹弹道',
    cooldown: 300,
    support(owner, _, hooks) {
      owner.reflect = Math.max(owner.reflect, 120)
      hooks.sound('perfect')
    },
  },
  {
    name: '闪算光束',
    desc: '兔耳闪电光束，命中减速',
    cooldown: 258,
    hit: { damage: 76, stun: 9, push: 7, launch: 0, status: 'slow' },
  },
  {
    name: '语音同传',
    desc: '解减速封能，回12算力，队友6',
    cooldown: 330,
    support(owner, _, hooks) {
      // Lift the meter penalty before the refill. Claude's field is independent.
      for (const p of [owner, hooks.teammate]) {
        if (!p || p.fallen || p.hp <= 0) continue
        const cleansed = p.slow || p.jam
        p.slow = p.jam = 0
        const before = p.meter
        hooks.add(p, p === owner ? 12 : 6)
        const gain = Math.floor(p.meter - before)
        const receipt = [cleansed && '净化', gain && '算力 +' + gain].filter(Boolean)
        if (receipt.length) hooks.label(p, receipt.join('  '))
      }
      hooks.sound('heal')
    },
  },
  {
    name: '好感回流',
    desc: '爱心命中给主人回32生命',
    cooldown: 288,
    hit: { damage: 72, stun: 9, push: 5, launch: 0 },
    healOnHit: 32,
  },
  {
    name: '后台并行',
    desc: '最长冷却减2秒，队友减1秒',
    cooldown: 330,
    support(owner, _, hooks) {
      for (const p of [owner, hooks.teammate]) {
        if (!p || p.fallen || p.hp <= 0) continue
        // Break ties by slot order. A ready team member gets a small meter refill instead.
        const remaining = Math.max(...p.cooldowns)
        if (remaining > 0) {
          const gain = Math.min(remaining, p === owner ? 120 : 60)
          p.cooldowns[p.cooldowns.indexOf(remaining)] -= gain
          hooks.label(p, '并行  冷却 -' + Math.ceil(gain / 6) / 10 + 's')
        } else {
          const before = p.meter
          hooks.add(p, 6)
          const gain = Math.floor(p.meter - before)
          if (gain) hooks.label(p, '并行  算力 +' + gain)
        }
      }
      hooks.sound('perfect')
    },
  },
  {
    name: '力矩爆踢',
    desc: '近身高踢击飞，可站防或错线',
    cooldown: 270,
    hit: { damage: 104, stun: 12, push: 14, launch: 12, level: 'high' },
    kickOffset: 102,
  },
]

const windup = 20
const impact = 6
// Let Hunyuan finish the entry reflection and its first counterattack.
export const partnerCharge = (id: number) => (id === 7 ? 200 : 110)

function track(e: Effect, target: Player) {
  e.x = target.x
  e.y = target.y
  e.z = target.z
}

// All changing state belongs to a Player or Effect so a late input can
// rewind the charge, interruption, first hit and return pass independently.
export function partnerSkillStep(a: Player, owner: Player, enemy: Player, hooks: PartnerHooks): boolean {
  const skill = partnerSkills[a.id]
  if (a.cooldowns[0]) {
    if (a.cooldowns[0] <= skill.cooldown - impact) return false
    a.anim('cast', 0.7 + 0.3 * ((skill.cooldown - a.cooldowns[0]) / impact))
    return true
  }
  if (a.partnerAge < partnerCharge(a.id)) return false
  if (a.cast) {
    if (--a.cast === 0) {
      a.cooldowns[0] = skill.cooldown
      a.partnerWait = Math.max(a.partnerWait, 40)
    }
    a.anim('cast', 0.7 * (1 - a.cast / windup))
    return true
  }

  // Offensive casts commit to one footprint at the very start of the tell.
  // A shield or healing spell can still travel with its owner.
  const target = 'support' in skill ? owner : enemy
  let x = target.x, z = target.z, y = target.y
  if ('hit' in skill && skill.kickOffset) {
    // Centre a melee tell at the foot's reach. Keep approaching until the
    // enemy is actually inside the same footprint that the player will see.
    const dir = target.x > a.x ? 1 : -1
    x = a.x + dir * skill.kickOffset
    y = a.y
    z = a.z
    if (!inZone(target, x, z, partnerArea.rx, partnerArea.rz)) return false
    a.dir = dir
  }
  a.dash = 0
  a.cast = windup
  // Protect one retry against repeated jabs. The normal invulnerability
  // countdown ends on release, even if the previous attempt was interrupted.
  if (a.partnerRetry) {
    a.inv = windup
    a.partnerRetry = false
  }
  a.anim('cast')
  hooks.sound('special')
  const cue = hooks.fx('partnerCast', x, y, windup + 1, {
    ...('hit' in skill ? partnerArea : {}),
    text: skill.name,
    dir: a.dir,
    z,
    vx: a.x,
    vy: a.y + a.z,
    targetMate: target.mate,
  })
  cue.update = (e) => {
    if (owner.ally !== a || owner.hp <= 0 || owner.fallen || a.hp <= 0) {
      e.life = 0
      return
    }
    if (e.kind === 'partnerCast') {
      if (target.hp <= 0 || target.fallen || (!a.cast && !a.cooldowns[0])) {
        a.cast = 0
        e.life = 0
        return
      }
      if (a.x !== e.x && !('support' in skill)) a.dir = e.x > a.x ? 1 : -1
      e.dir = a.dir
      e.vx = a.x
      e.vy = a.y + a.z
      if ('support' in skill) track(e, owner)
      if (a.cast) return
      e.kind = 'partnerBlast'
      e.life = 36
      e.age = 1
    }
    if ('support' in skill) {
      track(e, owner)
      if (e.age === impact) skill.support(owner, a, hooks)
      return
    }
    // Each pass can be dodged, blocked or stopped by combo protection.
    const hit = e.age === impact ? skill.hit : e.age === impact + 10 ? skill.followup : undefined
    if (!hit || target.hp <= 0 || target.fallen || target.inv || target.protection || target.throwAge) return
    if (target.pressureHits >= 2 || Math.abs(target.y - e.y) > 95) return
    if (!inZone(target, e.x, e.z, partnerArea.rx, partnerArea.rz)) return
    const bonus = hit === skill.followup && skill.bonus ? skill.bonus(owner) : 0
    const landed = hooks.hit(target, { ...hit, damage: hit.damage + bonus, partner: true, dir: e.dir })
    if (landed && bonus) hooks.label(target, '上下文 ×' + bonus / 4 + '  +' + bonus)
    if (landed && skill.healOnHit && owner.hp > 0 && owner.hp < owner.maxHp) {
      const gain = Math.min(skill.healOnHit, owner.maxHp - owner.hp)
      owner.hp += gain
      e.phase = gain
      hooks.label(owner, '好感  HP +' + gain)
      hooks.sound('heal')
    }
    if (landed && skill.drain) {
      const amount = Math.min(target.meter, skill.drain)
      e.phase = amount
      hooks.add(target, -amount)
      hooks.add(owner, amount)
    }
  }
  return true
}
