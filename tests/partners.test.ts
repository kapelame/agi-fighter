import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, partnerHP } from '../src/engine/battle.ts'

function match(id = 3, rival = 3) {
  const b = new Battle([id, rival], 'vs', 1)
  const [p, q] = b.players
  b.state = 'fight'
  p.x = 155
  q.x = 1145
  const step = (a = '', d = '') => b.step([new Set(a ? [a] : []), new Set(d ? [d] : [])])
  const ticks = (count: number) => {
    const end = b.tick + count
    for (let i = 0; i < count * 10 && b.tick < end; i++) step()
    assert.equal(b.tick, end)
  }
  const summon = (side = 0) => {
    const owner = b.players[side]
    owner.meter = 100
    step(side ? '' : 'summon', side ? 'summon' : '')
    assert.equal(b.state, 'cutin')
    for (let i = 0; i < 72; i++) step()
    assert.equal(b.state, 'fight')
    const a = owner.ally!
    assert(a.model && a.id === owner.id && a.hp === partnerHP[a.id])
    return a
  }
  return { b, p, q, step, ticks, summon }
}

test('All nine partners close across lanes and keep fighting after their opening technique ends', () => {
  for (let id = 0; id < partnerHP.length; id++) {
    const { p, q, ticks, summon } = match(id)
    p.z = -78
    q.z = 78
    const a = summon()
    ticks(330)
    assert.equal(p.assist, 0)
    assert(a.z > 0 && a.x > 700)
    const hp = q.hp,
      sequence = a.sequence
    ticks(160)
    assert(p.ally === a && a.hp > 0)
    assert(a.sequence > sequence && q.hp < hp, p.data.short)
    assert.equal(p.sequence, 0)
  }
})

test('Two summoned partners duel and lose their own HP while their owners remain unharmed', () => {
  // Both DeepSeek openings heal rather than firing attacks.
  const { p, q, ticks, summon } = match()
  const left = summon(),
    right = summon(1)
  ticks(300)
  assert(left.hp < left.maxHp && right.hp < right.maxHp)
  assert.equal(p.hp, p.maxHp)
  assert.equal(q.hp, q.maxHp)
})

test('A live ally cannot be replaced. A defeated ally exits, can be resummoned and rolls back correctly', () => {
  const { b, p, q, ticks, step, summon } = match()
  const a = summon()
  ticks(102)
  p.meter = 100
  step('summon')
  assert(b.state === 'fight' && p.ally === a && p.meter === 100)
  a.x = q.x - 120
  a.z = q.z
  a.hp = 1
  const rewind = b.checkpoint()
  step('', 'lp')
  ticks(8)
  assert.equal(a.hp, 0)
  assert.equal(a.pose, 'ko')
  assert.equal(p.hp, p.maxHp)
  ticks(30)
  assert.equal(p.ally, undefined)
  assert.equal(b.state, 'fight')
  const replacement = summon()
  assert(replacement !== a && replacement.hp === replacement.maxHp)
  rewind()
  assert(p.ally === a && a.hp === 1 && a.pose !== 'ko')
  assert.equal(p.meter, 100)
})

test('A projectile hits the intervening partner or the owner, never both or an adjacent lane', () => {
  for (const z of [0, 68]) {
    const { p, ticks, step, summon } = match(3, 0)
    const a = summon()
    ticks(102)
    a.x = 870
    a.z = z
    a.stun = 36 // Hold position until the wave has passed the partner.
    step('', 'a')
    ticks(80)
    assert.equal(a.hp < a.maxHp, z === 0)
    assert.equal(p.hp < p.maxHp, z !== 0)
  }
})
