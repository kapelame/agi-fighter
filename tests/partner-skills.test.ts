import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, Player, partnerHP } from '../src/engine/battle.ts'
import { partnerCharge, partnerSkills } from '../src/engine/partner-skills.ts'

const idle = Array.from({ length: 4 }, () => new Set<string>())

function until(b: Battle, ready: () => boolean, limit = 90) {
  for (let i = 0; i < limit && !ready(); i++) b.step(idle)
  assert.ok(ready(), `Condition unmet at tick ${b.tick} for ${b.players[0].data.short}`)
}

function release(b: Battle) {
  until(b, () => b.effects.some((e) => e.kind === 'partnerBlast'))
  return b.effects.find((e) => e.kind === 'partnerBlast')!
}

test('Each summon telegraphs and repeats its own skill without further player input', () => {
  assert.equal(new Set(partnerSkills.map((s) => s.name)).size, partnerHP.length)
  for (const [id, skill] of partnerSkills.entries()) {
    const b = new Battle([id, 0], 'vs', 1)
    b.state = 'fight'
    const [p, q] = b.players
    p.x = 155
    p.z = -78
    q.x = 1145
    q.z = 78
    p.meter = 100
    b.step([new Set(['summon']), new Set()])
    until(b, () => !!p.ally)
    const a = p.ally!
    until(b, () => a.cast > 0, 360)
    assert.ok(a.partnerAge >= partnerCharge(id), skill.name)
    assert.equal(b.effects.find((e) => e.kind === 'partnerCast')?.text, skill.name)
    const first = release(b)
    assert.equal(first.text, skill.name)
    const start = b.tick
    assert.equal(a.cooldowns[0], skill.cooldown)
    until(b, () => b.effects.some((e) => e.kind === 'partnerBlast' && e !== first), skill.cooldown + 200)
    assert.ok(b.tick - start >= skill.cooldown, skill.name)
    assert.ok(p.ally === a && a.sequence > 0, skill.name)
    assert.equal(p.sequence, 0)
  }
})

// Start after the opening assist to separate its damage and status effects
// from the recurring skill. All casts and hits go through normal battle ticks.
function attach(p: Player, x: number, z = 0) {
  const a = (p.ally = new Player(p.id, p.index))
  a.model = true
  a.hp = a.maxHp
  a.mate = p.mate
  a.x = x
  a.z = z
  a.partnerAge = 320
  return a
}

function ready(id = 0, priorJabs = 0) {
  const b = new Battle([id, 0], 'vs', 1)
  b.state = 'fight'
  const [p, q] = b.players
  for (let i = 0; i < priorJabs; i++) {
    b.step([new Set(['lp']), new Set()])
    until(b, () => !p.move && !p.attackRest)
  }
  const a = attach(p, q.x - 180)
  until(b, () => a.cast > 0)
  return { b, p, q, a }
}

test('GPT steals six meter points on hit and halves future gains', () => {
  const { b, p, q } = ready()
  const blast = release(b)
  const meter = p.meter
  q.meter = 100
  until(b, () => blast.age === 6)
  assert.ok(q.hp < q.maxHp && q.jam > 0)
  assert.equal(p.meter, meter + 6)
  assert.equal(q.meter, 94)
  until(b, () => b.tick === 60)
  assert.equal(q.meter, 94.5)
})

test('GLM marks, MiniMax briefly pins and MiMo slows on impact', () => {
  for (const [id, status] of [
    [5, 'mark'],
    [6, 'root'],
    [8, 'slow'],
  ] as const) {
    const { b, q } = ready(id)
    const blast = release(b)
    assert.equal(q[status], 0)
    assert.equal(q.hp, q.maxHp)
    until(b, () => blast.age === 6)
    assert.ok(q.hp < q.maxHp && q[status] > 0, status)
    if (status === 'mark') assert.equal(q.mark, 180)
    if (status === 'root') assert.equal(q.root, 15)
    if (status === 'slow') assert.ok(q.speed < q.data.speed)
  }
})

test('DeepSeek repairs both health bars and restores meter without exceeding their caps', () => {
  for (const missing of [80, 1]) {
    const { b, p, a } = ready(3)
    p.hp -= missing
    a.hp -= missing
    p.meter = 100 - missing
    const blast = release(b)
    until(b, () => blast.age === 6)
    assert.equal(p.hp, p.maxHp - Math.max(0, missing - 54))
    assert.equal(a.hp, a.maxHp - Math.max(0, missing - 36))
    assert.equal(p.meter, 100 - Math.max(0, missing - 8))
  }
})

test('Doubao clears slow and meter jam on impact without breaking a Claude field or hitstun', () => {
  const b = new Battle([9, 1], 'vs', 1)
  b.state = 'fight'
  const [p, q] = b.players
  attach(p, p.x + 120)
  const claude = attach(q, p.x + 80)
  claude.stun = 80
  const blast = release(b)
  Object.assign(p, { slow: 90, jam: 90, stun: 20, meter: 0 })
  until(b, () => blast.age === 5)
  assert.ok(p.banned && p.slow && p.jam && p.stun)
  assert.equal(p.meter, 0)
  b.step(idle)
  assert.ok(p.banned && p.stun)
  assert.deepEqual([p.slow, p.jam, p.meter], [0, 0, 12])
  b.step(idle)
  assert.equal(p.meter, 12)
})

test('Doubao assists either living teammate once across a rollback and never credits the other side', () => {
  for (const isMate of [false, true]) {
    const b = new Battle([9, 0], 'vs', 1, () => {}, [9, 6], 'rival', [true, true, true, true])
    b.state = 'fight'
    const owner = isMate ? b.mates![0] : b.players[0]
    const mate = isMate ? b.players[0] : b.mates![0]
    attach(owner, owner.x + 100)
    const blast = release(b)
    for (const p of b.roster) Object.assign(p, { slow: 90, jam: 90, meter: 10 })
    owner.meter = 97
    const restore = b.checkpoint()
    const finish = () => {
      until(b, () => blast.age === 8)
      assert.deepEqual([owner.slow, owner.jam, owner.meter], [0, 0, 100])
      for (const enemy of b.roster.filter((p) => p.index === 1))
        assert.ok(enemy.slow && enemy.jam && enemy.meter === 10)
    }
    finish()
    assert.deepEqual([mate.slow, mate.jam, mate.meter], [0, 0, 16])
    restore()
    mate.hp = 0
    finish()
    assert.equal(mate.meter, 10)
  }
})

test('A jab can interrupt Doubao before its pulse restores meter', () => {
  const { b, p, q, a } = ready(9)
  a.x = q.x - 120
  p.meter = 0
  b.step([new Set(), new Set(['lp'])])
  until(b, () => a.partnerRetry)
  assert.equal(a.cast, 0)
  const end = b.tick + 24
  until(b, () => b.tick === end)
  assert.ok(!b.effects.some((e) => e.kind === 'partnerBlast'))
  assert.equal(p.meter, 0)
})

test('Claude halves the next unguarded hit and consumes the ward', () => {
  const { b, p, q } = ready(1)
  const blast = release(b)
  until(b, () => blast.age === 6)
  assert.equal(p.ward, 180)
  q.x = p.x + 130
  const rewind = b.checkpoint()
  const hit = () => {
    b.step([new Set(), new Set(['lp'])])
    until(b, () => p.hp < p.maxHp)
    assert.equal(p.ward, 0)
    return p.maxHp - p.hp
  }
  const protectedLoss = hit()
  rewind()
  p.ward = 0
  assert.ok(Math.abs(hit() - 2 * protectedLoss) <= 1)
})

test('Hunyuan reflects an incoming wave toward its caster', () => {
  const { b, p, q } = ready(7)
  const blast = release(b)
  until(b, () => blast.age === 6)
  assert.equal(p.reflect, 120)
  q.meter = 100
  b.step([new Set(), new Set(['a'])])
  until(b, () => b.effects.some((e) => e.kind === 'wave' && e.owner === 0 && e.dir === 1))
  assert.equal(p.hp, p.maxHp)
})

test('A released attack cannot hit through protection or follow a defender out of its lane', () => {
  for (const change of [{ inv: 15 }, { protection: 15 }, { stun: 15, pressureHits: 2 }, { z: 88 }]) {
    const { b, q } = ready()
    const blast = release(b)
    Object.assign(q, change)
    until(b, () => blast.age >= 10)
    assert.equal(q.hp, q.maxHp)
    assert.equal(q.jam, 0)
  }
})

test('A timed guard deflects lightning and prevents its debuff', () => {
  const { b, p, q } = ready()
  const blast = release(b)
  const meter = p.meter
  for (let i = blast.age; i < 6; i++) b.step([new Set(), new Set(['guard'])])
  assert.ok(q.guardstun > 0)
  assert.equal(q.hp, q.maxHp)
  assert.equal(q.jam, 0)
  assert.equal(p.meter, meter)
})

test('Interrupting or defeating a charging partner cancels the pending attack', () => {
  for (const lethal of [false, true]) {
    const { b, a, q } = ready()
    a.x = q.x - 120
    if (lethal) a.hp = 1
    const hp = a.hp
    const restore = b.checkpoint()
    b.step([new Set(), new Set(['lp'])])
    until(b, () => a.hp < hp)
    assert.equal(a.hp === 0, lethal)
    assert.equal(a.cast, 0)
    const end = b.tick + 24
    until(b, () => b.tick === end)
    assert.ok(!b.effects.some((e) => e.kind === 'partnerBlast'))
    assert.equal(q.jam, 0)
    restore()
    assert.ok(a.cast > 0)
    const blast = release(b)
    until(b, () => blast.age === 6)
    assert.ok(q.jam > 0)
  }
})

test('Four-seat skills stay on the original cast location and credit the correct teammate', () => {
  const b = new Battle([1, 2], 'vs', 1, () => {}, [3, 0], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [blue, red, target, caster] = b.roster
  blue.x = 970
  blue.z = caster.z = -80
  caster.x = 1150
  red.x = 150
  target.x = 440
  target.z = 66
  const a = attach(caster, 620, target.z)
  assert.equal(b.opponent(caster), blue)
  assert.equal(b.opponent(a), target)
  until(b, () => a.cast > 0)
  assert.equal(b.effects.find((e) => e.kind === 'partnerCast')?.targetMate, true)
  // A different fighter crossing in front of the partner during the windup
  // must not receive an attack telegraphed on the original target.
  blue.x = a.x + 140
  blue.z = target.z
  assert.equal(b.opponent(a), blue)
  const blast = release(b)
  assert.equal(blast.owner, 1)
  assert.equal(blast.mate, true)
  assert.equal(blast.targetMate, true)
  until(b, () => blast.age === 6)
  assert.ok(target.hp < target.maxHp && target.jam > 0)
  assert.equal(target.lastAttacker, 3)
  for (const other of [blue, red, caster]) assert.equal(other.hp, other.maxHp)
})

test('Gemini and Kimi land two separate hits and replay the delayed hit exactly once after rollback', () => {
  for (const id of [2, 4]) {
    const { b, p, a, q } = ready(id)
    const blast = release(b)
    until(b, () => blast.age === 6)
    const hp = q.hp
    assert.ok(hp < q.maxHp)
    assert.equal(q.fracture, 0)
    const restore = b.checkpoint()
    const finish = () => {
      until(b, () => blast.age === 16)
      assert.ok(q.hp < hp)
      assert.equal(q.fracture > 0, id === 4)
      assert.equal(q.vy < 0, id === 2)
      assert.equal(q.pressureHits, 2)
      return JSON.stringify(b, (_, value) => (value instanceof Set ? [...value] : value))
    }
    const expected = finish()
    restore()
    assert.ok(p.ally === a && b.effects.includes(blast))
    assert.equal(blast.age, 6)
    assert.equal(q.hp, hp)
    assert.equal(finish(), expected)
  }
})

test('Kimi reads recent attacks for the return strike, capped at six recorded attacks', () => {
  function damage(jabs: number) {
    const { b, q } = ready(4, jabs)
    const blast = release(b)
    until(b, () => blast.age === 6)
    const hp = q.hp
    until(b, () => blast.age === 16)
    return hp - q.hp
  }
  const base = damage(0)
  assert.equal(damage(2), base + 8)
  assert.equal(damage(7), base + 24)
})

test('DeepSeek reuses unspent healing for a living teammate only, including after rollback', () => {
  for (const missing of [0, 18, 68]) {
    for (const casterIsMate of [true, false]) {
      const b = new Battle([3, 0], 'vs', 1, () => {}, [3, 6], 'rival', [true, true, true, true])
      b.state = 'fight'
      const owner = casterIsMate ? b.mates![0] : b.players[0]
      const mate = casterIsMate ? b.players[0] : b.mates![0]
      attach(owner, owner.x + 100)
      owner.hp -= missing
      mate.hp -= 60
      const blast = release(b)
      const rewind = b.checkpoint()
      until(b, () => blast.age === 6)
      assert.equal(owner.hp, owner.maxHp - Math.max(0, missing - 54))
      assert.equal(mate.hp, mate.maxHp - 60 + Math.max(0, 54 - missing))
      assert.ok(b.roster.filter((p) => p.index === 1).every((p) => p.hp === p.maxHp))
      rewind()
      mate.hp = 0
      until(b, () => blast.age === 6)
      assert.equal(mate.hp, 0)
    }
  }
})

test('A single protected retry lets a partner finish charging without granting permanent immunity', () => {
  const { b, a, q } = ready()
  a.x = q.x - 120
  b.step([new Set(), new Set(['lp'])])
  until(b, () => a.partnerRetry)
  assert.equal(a.cast, 0)
  until(b, () => a.cast > 0)
  assert.equal(a.partnerRetry, false)
  assert.equal(a.inv, a.cast)
  release(b)
  assert.equal(a.inv, 0)
  assert.ok(a.cooldowns[0] > 0)
})

test('Claude seals every special and summon, but directional normals still work and leaving immediately unlocks', () => {
  for (const key of ['a', 'b', 'c', 'd', 'summon']) {
    const { b, q, a } = ready(1)
    q.meter = 100
    b.step([new Set(), new Set([key])])
    assert.ok(q.banned && q.statuses.includes('封号中'))
    assert.equal(q.move, null)
    assert.equal(q.meter, 100)
    assert.equal(b.state, 'fight')
    const rewind = b.checkpoint()
    b.step([new Set(), new Set(['north', 'hp'])])
    assert.equal(q.directional?.direction, 'north')
    rewind()
    q.z = a.z + 65
    b.step(idle)
    assert.ok(!q.banned)
    b.step([new Set(), new Set([key])])
    assert.ok(q.meter < 100)
    if (key === 'summon') assert.equal(b.state, 'cutin')
    else assert.equal(q.move, key)
  }
})

test('Claude fields follow living models, affect both enemy seats, and never lock an ally', () => {
  const b = new Battle([1, 0], 'vs', 1, () => {}, [1, 6], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [p, q, friend, foe] = b.roster
  p.x = friend.x = 440
  q.x = foe.x = 685
  q.z = -25
  foe.z = 25
  const first = attach(p, 570)
  const second = attach(friend, 570)
  b.step(idle)
  assert.deepEqual(
    b.roster.map((p) => p.banned),
    [false, true, false, true],
  )
  first.hp = 0
  b.step(idle)
  assert.ok(q.banned && foe.banned)
  second.x = 320
  b.step(idle)
  assert.ok(!q.banned && !foe.banned)
  second.x = 620
  b.step(idle)
  assert.ok(q.banned && foe.banned)
  second.hp = 0
  b.step(idle)
  assert.ok(!q.banned && !foe.banned)
})

test('Only two living allied Claudes share coverage, including across rollback', () => {
  const b = new Battle([1, 0], 'vs', 1, () => {}, [1, 1], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [p, q, friend, foe] = b.roster
  const first = attach(p, 490)
  const second = attach(friend, 1000)
  const rival = attach(foe, 280)
  for (const a of [first, second, rival]) a.stun = 30
  q.x = 666
  q.z = 0
  b.step(idle)
  assert.equal(q.banned, false)
  const undo = b.checkpoint()
  second.hp = 0
  b.step(idle)
  assert.equal(q.banned, true)
  undo()
  b.step(idle)
  assert.equal(q.banned, false)
  q.x = 600
  b.step(idle)
  assert.equal(q.banned, true)
})

test('Ani returns health only on a clean pulse hit, respecting the HP cap and a corrected dodge', () => {
  for (const missing of [7, 64]) {
    const { b, p, q } = ready(10)
    p.hp -= missing
    const blast = release(b)
    const rewind = b.checkpoint()
    until(b, () => blast.age === 6)
    assert.equal(q.maxHp - q.hp, 72)
    assert.equal(p.maxHp - p.hp, Math.max(0, missing - 32))
    rewind()
    const restore = b.checkpoint()
    q.z += 60
    until(b, () => blast.age === 6)
    assert.equal(p.hp, p.maxHp - missing)
    assert.equal(q.hp, q.maxHp)
    restore()
    for (let i = 0; i < 5; i++) b.step([new Set(), new Set(['guard'])])
    assert.ok(q.guardstun)
    assert.equal(p.hp, p.maxHp - missing)
  }
})

test('Jolly shortens just the longest cooldown per living friendly, falling back to meter when ready', () => {
  const b = new Battle([0, 1], 'vs', 1, () => {}, [11, 6], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [mate, enemy, owner] = b.roster
  attach(owner, owner.x + 100)
  const blast = release(b)
  until(b, () => blast.age === 5)
  owner.cooldowns = [6, 0, 181, 181]
  mate.cooldowns = [3, 110, 79, 0]
  enemy.cooldowns = [0, 0, 180, 0]
  const restore = b.checkpoint()
  b.step(idle)
  assert.deepEqual(owner.cooldowns, [5, 0, 60, 180])
  assert.deepEqual(mate.cooldowns, [2, 49, 78, 0])
  assert.deepEqual(enemy.cooldowns, [0, 0, 179, 0])
  restore()
  const rewind = b.checkpoint()
  mate.hp = 0
  owner.cooldowns = [0, 0, 0, 12]
  b.step(idle)
  assert.deepEqual(owner.cooldowns, [0, 0, 0, 0])
  assert.ok(mate.cooldowns[1] >= 109)
  rewind()
  for (const p of [owner, mate]) {
    p.cooldowns = [0, 0, 0, 0]
    p.meter = 30
  }
  b.step(idle)
  assert.equal(owner.meter, 36)
  assert.equal(mate.meter, 36)
})

test('G1 enters range before charging. Its fixed high kick can be sidestepped or blocked from either side', () => {
  for (const side of [0, 1]) {
    const b = new Battle(side ? [0, 12] : [12, 0], 'vs', 1)
    b.state = 'fight'
    const p = b.players[side], q = b.players[1 - side]
    const a = attach(p, p.x)
    b.step(idle)
    assert.ok(!a.cast)
    until(b, () => !!a.cast, 160)
    const cue = b.effects.find(e => e.kind === 'partnerCast')!
    assert.equal(cue.z, a.z)
    assert.ok((cue.x - a.x) * a.dir > 0 && Math.abs(cue.x - a.x) < 150)
    const location = [cue.x, cue.z]
    const rewind = b.checkpoint()
    for (let i = 0; i < 26; i++) {
      const keys = [new Set<string>(), new Set(['north'])]
      b.step(side ? keys.reverse() : keys)
      assert.deepEqual([cue.x, cue.z], location)
    }
    assert.equal(q.hp, q.maxHp)
    rewind()
    const blast = release(b)
    const restore = b.checkpoint()
    until(b, () => blast.age === 6)
    assert.equal(q.maxHp - q.hp, 104)
    assert.ok(q.vy < 0)
    restore()
    for (let i = 0; i < 5; i++) {
      const keys = [new Set<string>(), new Set(['guard'])]
      b.step(side ? keys.reverse() : keys)
    }
    assert.ok(q.guardstun)
    assert.equal(q.hp, q.maxHp)
  }
})
