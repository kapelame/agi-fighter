import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'

function setup(id: number, side: 0 | 1 = 0) {
  const b = new Battle(side ? [0, id] : [id, 0], 'vs', 1)
  b.state = 'fight'
  const p = b.players[side],
    q = b.players[1 - side]
  p.meter = 100
  p.x = side ? 810 : 470
  q.x = side ? 470 : 810
  p.z = q.z = -60
  const step = (key = '') => {
    const a = new Set(key ? [key] : []),
      d = new Set<string>()
    b.step(side ? [d, a] : [a, d])
  }
  const advance = (count: number) => {
    const until = b.tick + count
    for (let n = 0; b.tick < until; n++) {
      assert(n < count * 12 + 200, 'battle stopped')
      step()
    }
  }
  const cast = (key: 'c' | 'd') => {
    step(key)
    advance(p.data.specials[key === 'c' ? 2 : 3].startup)
    assert(p.started)
  }
  const effect = (kind: string) => {
    const e = b.effects.find((e) => e.kind === kind)
    assert(e, kind)
    return e
  }
  return { b, p, q, cast, advance, effect }
}

test('Off-axis signatures do not grab, debuff or damage on either seat', () => {
  for (const side of [0, 1] as const) {
    for (const [id, key] of [
      [0, 'c'],
      [1, 'd'],
      [3, 'd'],
      [4, 'c'],
      [4, 'd'],
      [5, 'd'],
      [6, 'c'],
      [6, 'd'],
      [8, 'c'],
      [8, 'd'],
    ] as const) {
      const { p, q, cast, advance } = setup(id, side)
      q.z = 61
      const x = q.x
      cast(key)
      advance(100)
      const name = p.data.specials[key === 'c' ? 2 : 3].name
      assert.equal(q.hp, q.data.hp, name)
      assert.equal(q.x, x, name)
      assert.equal(q.z, 61, name)
      assert.equal(q.agree + q.laugh + q.root, 0, name)
      if (id === 8 && key === 'd') assert.equal(p.x, side ? 810 : 470, name)
    }
  }
})

test('The banana stays in its original lane and still works after netplay rewinds', () => {
  const { b, q, cast, advance, effect } = setup(2)
  q.z = 54
  cast('c')
  const restore = b.checkpoint()
  q.z = 0
  advance(25)
  assert.equal(q.hp, q.data.hp)
  assert.equal(effect('banana').z, 54)
  q.z = 54
  advance(1)
  assert(q.hp < q.data.hp)
  restore()
  assert.equal(q.z, 54)
  assert.equal(q.hp, q.data.hp)
  advance(12)
  assert(q.hp < q.data.hp)
})

test('Veo captures the depth coordinate, but a sidestep out of frame breaks the pull', () => {
  for (const offset of [24, 72]) {
    const { q, cast, advance, effect } = setup(2)
    q.z = 12
    cast('d')
    assert.equal(effect('veo').z, 12)
    q.z -= offset
    advance(44)
    assert.equal(q.z, offset === 24 ? 12 : 12 - offset)
    assert.equal(q.hp < q.data.hp, offset === 24)
  }
})

test('Research stays on the original lane for all three impacts', () => {
  const r = setup(0)
  r.q.z = 68
  r.cast('d')
  r.q.z = -65
  r.advance(18)
  assert.equal(r.effect('research').z, 68)
  r.advance(52)
  assert.equal(r.q.hp, r.q.data.hp)
})

test('All five falling packets share the first aim point despite a lane change', () => {
  const a = setup(7)
  a.q.z = 61
  a.cast('d')
  a.q.z = -44
  a.q.x += 210
  a.advance(36)
  assert.deepEqual(
    a.b.effects.filter((e) => e.kind === 'packet').map((e) => e.z),
    [61, 61, 61, 61, 61],
  )
  a.advance(44)
  assert.equal(a.q.hp, a.q.maxHp)
})

test('Claude restores the saved lane and only recovers the lost health up to the cap', () => {
  const { p, cast, advance } = setup(1)
  cast('c')
  p.z = 40
  p.hp -= 180
  const hurt = p.hp
  advance(120)
  assert.equal(p.z, -60)
  assert.equal(p.hp, hurt + 120)
})

test('A portable shield follows its fighter while a placed wall holds the deployment lane', () => {
  const shield = setup(3),
    wall = setup(7)
  for (const game of [shield, wall]) {
    game.cast('c')
    game.p.z = 51
    game.advance(10)
  }
  assert.equal(shield.effect('busy').z, 51)
  assert.equal(wall.effect('mesh').z, -60)
})

test('Coffee falls onto the original tile. A closer X on the wrong row cannot steal it', () => {
  const { p, q, cast, advance, effect } = setup(5)
  cast('c')
  q.x = p.x + 18
  q.hp -= 142
  p.z = 61
  advance(59)
  assert.equal(effect('delivery').z, -60)
  advance(2)
  assert.equal(q.hp, q.data.hp - 52)
  assert(q.caffeine > 0)
  assert.equal(p.caffeine, 0)
})

test('Slipping a lock cancels its pending slam and meter detonation', () => {
  for (const id of [1, 5]) {
    const { q, cast, advance } = setup(id)
    cast('d')
    advance(19)
    const hp = q.hp
    assert(hp < q.data.hp)
    q.escapes++
    advance(50)
    assert.equal(q.hp, hp)
    assert(q.x < 1100)
  }
})
