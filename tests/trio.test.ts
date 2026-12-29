import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/engine/battle.ts'
import { fighters } from '../src/data/fighters.ts'
import { summons } from '../src/data/summons.ts'
import { checksum } from '../src/net/rules.ts'

function match(id: number, gap: number, side = 0) {
  const b = new Battle(side ? [0, id] : [id, 0], 'vs', 1)
  b.state = 'fight'
  const p = b.players[side], q = b.players[1 - side]
  p.x = side ? 990 : 290
  q.x = p.x + (side ? -gap : gap)
  p.meter = 100
  const step = (key = '', other = '') => {
    const keys = [new Set(key ? [key] : []), new Set(other ? [other] : [])]
    b.step(side ? keys.reverse() : keys)
  }
  const ticks = (n: number, other = '') => {
    const stop = b.tick + n
    for (let t = 0; b.tick < stop; t++) {
      assert(t < 10 * n + 100)
      step('', other)
    }
  }
  const summon = () => {
    step('summon')
    for (let i = 0; i < 72; i++) step()
    assert.equal(p.ally?.id, id)
    return p.ally!
  }
  return { b, p, q, ticks, step, summon }
}

test('Each new fighter is paired with the requested original partner', () => {
  assert.deepEqual(fighters.slice(10, 13).map(f => [f.en, summons[f.id].name]), [
    ['Lauren Tan', 'Ani'], ['Alexandr Wang', 'Jolly'], ['Wang Xingxing', 'Unitree G1'],
  ])
})

test('Three merge waves keep their original lane. Pruning removes buffs only on a clean hit', () => {
  for (const side of [0, 1]) {
    for (const dodge of [false, true]) {
      const { p, q, step, ticks } = match(10, 540, side)
      step('a')
      ticks(70, dodge ? 'south' : '')
      assert.equal(q.maxHp - q.hp, dodge ? 0 : p.data.specials[0].damage * 3)
      assert.equal(q.fracture, 0)
    }
    for (const block of [false, true]) {
      const { q, step, ticks } = match(10, 145, side)
      q.feedBoost = q.resolveBuff = q.museShield = 200
      q.controlGuard = 70
      q.nextBoost = true
      step('b', block ? 'guard' : '')
      ticks(24, block ? 'guard' : '')
      assert.equal(q.nextBoost, block)
      assert.equal(q.fracture > 0, !block)
      assert(q.controlGuard > 0)
      for (const timer of [q.feedBoost, q.resolveBuff, q.museShield]) assert.equal(timer > 0, block)
    }
  }
})

test('Review cleanses movement and meter penalties. Delegation scales only personal normals', () => {
  const a = match(10, 260)
  a.p.slow = a.p.jam = a.p.fracture = 50
  a.step('c')
  a.ticks(a.p.data.specials[2].startup)
  assert.deepEqual([a.p.resolveBuff, a.p.slow, a.p.jam, a.p.fracture], [150, 0, 0, 0])
  const d = match(11, 126)
  d.step('c')
  d.ticks(34)
  d.step('lp')
  d.ticks(12)
  assert.equal(d.q.maxHp - d.q.hp, Math.round(d.p.data.basics.lp.damage * (1 + d.p.data.power / 100)) + 18)
})

test('Red data boxes and rollback cuts commit at release, permit escape, and rewind', () => {
  for (const [id, key, kind] of [[10, 'd', 'rollbackPatch'], [11, 'a', 'labelBox']] as const)
    for (const side of [0, 1]) {
      const { b, p, q, step, ticks } = match(id, 420, side)
      step(key)
      const skill = p.skill!
      ticks(skill.startup)
      const target = b.effects.find(e => e.kind === kind)!
      assert.deepEqual([target.x, target.z], [q.x, q.z])
      const undo = b.checkpoint()
      ticks(35, 'north')
      assert.equal(q.hp, q.maxHp)
      undo()
      const replay = b.checkpoint()
      ticks(35)
      assert.equal(q.maxHp - q.hp, skill.damage)
      const value = checksum(b)
      replay()
      ticks(35)
      assert.equal(checksum(b), value)
    }
})

test('Poaching transfers at most 20 available compute on contact, never on block', () => {
  for (const [available, guard] of [[9, false], [68, false], [60, true]] as const) {
    const { p, q, step, ticks } = match(11, 290)
    p.meter = p.data.specials[1].cost
    q.meter = available
    step('b', guard ? 'guard' : '')
    ticks(26, guard ? 'guard' : '')
    assert.equal(p.meter, guard ? 0 : Math.min(20, available))
    assert.equal(q.root > 0, !guard)
  }
})

test('Go2 hits low. A crouching defender or a sidestep beats the pounce', () => {
  for (const side of [0, 1]) for (const other of ['guard', 'down', 'north']) {
    const { p, q, step, ticks } = match(12, 510, side)
    step('a', other)
    ticks(56, other)
    const full = p.data.specials[0].damage
    assert.equal(q.maxHp - q.hp, other === 'north' ? 0 : other === 'guard' ? full : Math.ceil(full * 0.075))
  }
})

test('Ani pulses lift on the last hit. Jolly shields for five seconds. G1 kicks at a fixed landing site', () => {
  const a = match(10, 380)
  a.q.meter = 75
  a.summon()
  a.ticks(36)
  assert(a.q.meter < 75)
  a.ticks(32)
  assert(a.q.y < 590)
  const j = match(11, 710)
  j.summon()
  assert.equal(j.p.museShield, 300)
  j.ticks(299)
  assert.equal(j.p.museShield, 1)
  j.ticks(1)
  assert.equal(j.p.museShield, 0)
  for (const side of [0, 1]) for (const evade of [false, true]) {
    const { q, summon, ticks } = match(12, 440, side)
    const buddy = summon()
    ticks(65, evade ? 'north' : '')
    assert.equal(q.hp === q.maxHp, evade)
    assert.equal(buddy.y, 590)
    assert.equal(buddy.hp, 610)
  }
})

test('The assistant shields real damage, and an orb already airborne cannot steer after a sidestep', () => {
  const close = match(11, 126)
  close.summon()
  close.ticks(13)
  close.step('', 'lp')
  close.ticks(5)
  assert.equal(close.p.maxHp - close.p.hp, Math.round(42 * (1 - close.p.data.defense / 100) * 0.75))

  const { b, q, ticks, summon } = match(11, 640)
  summon()
  ticks(14)
  const orb = b.effects.find(e => e.kind === 'jollyOrb')!
  assert(orb)
  // Jolly starts one lane away. Keep the diagonal fixed at the original aim.
  const dz = (q.z - orb.z) * Math.abs(orb.vx! / (q.x - orb.x))
  const expected = orb.z + dz * 18
  ticks(18, 'north')
  assert(Math.abs(q.z - orb.z) > 34)
  assert(Math.abs(orb.z - expected) < 1e-8)
  ticks(26)
  assert.equal(q.hp, q.maxHp)
})
