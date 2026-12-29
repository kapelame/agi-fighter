import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, Player } from '../src/engine/battle.ts'

function duel(attacker: number, defender: number) {
  const b = new Battle([attacker, defender], 'vs', 1)
  b.state = 'fight'
  const [p, q] = b.players
  p.x = 400
  q.x = 800
  p.meter = 100
  const step = (left = '', right = '') => b.step([new Set(left ? [left] : []), new Set(right ? [right] : [])])
  const until = (ready: () => boolean, left = '', right = '') => {
    for (let i = 0; i < 360 && !ready(); i++) step(left, right)
    assert.ok(ready(), p.data.short + ' vs ' + q.data.short + ' at ' + b.tick)
  }
  const cast = () => {
    step('', 'c')
    until(() => q.started)
  }
  return { b, p, q, step, until, cast }
}

test('503 absorbs a shot and keeps its independent three-second resolve after the cache is spent', () => {
  const { b, q, cast, step, until } = duel(0, 3)
  cast()
  assert.deepEqual([q.busy, q.resolveBuff], [75, 180])
  assert.ok(q.statuses.includes('高韧'))
  const end = b.tick + 180
  step('a')
  until(() => !q.busy)
  assert.deepEqual([q.hp, q.meter, q.resolveBuff], [q.maxHp, 40, end - b.tick])
  const restore = b.checkpoint()
  until(() => b.tick === end)
  assert.equal(q.resolveBuff, 0)
  assert.ok(!q.statuses.includes('高韧'))
  restore()
  assert.equal(q.resolveBuff, end - b.tick)
  assert.equal(q.busy, 0)
})

test('Resolve halves new hitstun, roots, fracture, slow and jam after innate tenacity', () => {
  for (const [id, key, status] of [
    [5, 'a', 'fracture'],
    [1, 'b', 'slow'],
    [1, 'd', 'jam'],
  ] as const) {
    const { b, q, cast, until } = duel(id, 3)
    cast()
    until(() => !q.busy)
    const restore = b.checkpoint()
    const takeHit = () => {
      until(() => q.hp < q.maxHp, key)
      return [q.stun, q.root, q[status]]
    }
    const buffed = takeHit()
    assert.ok(q.resolveBuff > 0 && q[status] > 0)
    if (id === 5) assert.equal(q.root, 24)
    restore()
    q.resolveBuff = 0
    assert.deepEqual(
      buffed,
      takeHit().map((t) => Math.round(t / 2)),
    )
  }
})

test('A shorter cursor hold expires on schedule across rollback, even if resolve itself runs out', () => {
  const { b, q, until, cast } = duel(5, 3)
  cast()
  until(() => b.effects.some((e) => e.kind === 'cursor' && e.age === 15), 'd')
  q.resolveBuff = 5
  until(() => q.root > 0)
  assert.equal(q.root, 15)
  const restore = b.checkpoint()
  const landing = () => {
    const start = b.tick
    until(() => q.x === 1218 && q.grounded)
    assert.equal(b.tick - start, 15)
    assert.equal(q.resolveBuff, 0)
    return q.hp
  }
  const hp = landing()
  restore()
  assert.equal(landing(), hp)
})

test('Mesh clears slow and stops forced movement without preventing damage, jam or fracture', () => {
  for (const [id, key] of [
    [1, 'b'],
    [2, 'b'],
    [5, 'a'],
    [1, 'd'],
  ] as const) {
    const { p, q, cast, until } = duel(id, 7)
    q.slow = 65
    cast()
    assert.deepEqual([q.controlGuard, q.mesh, q.slow], [90, 180, 0])
    assert.ok(q.statuses.includes('免控'))
    // Change lanes together so the original wall cannot intercept the chain.
    p.z = q.z = 75
    if (id === 2) p.x = q.x - 180
    const x = q.x
    until(() => q.hp < q.maxHp, key)
    assert.ok(q.controlGuard)
    assert.deepEqual([q.x, q.z, q.vx, q.vy], [x, 75, 0, 0])
    assert.equal(q.slow + q.stun + q.root + q.throwAge, 0)
    if (id === 5) assert.ok(q.fracture)
    if (key === 'd') assert.ok(q.jam)
  }
})

test('A timed mesh counters delayed Veo and cursor displacement after the warning appears', () => {
  for (const id of [2, 5]) {
    const { b, q, step, until } = duel(id, 7)
    until(() => b.effects.some((e) => e.kind === 'warning'), 'd')
    q.z = 19
    step('', 'c')
    until(() => q.controlGuard === 90)
    until(() => q.hp < q.maxHp)
    const hp = q.hp
    until(() => !q.controlGuard)
    assert.equal(q.hp, hp)
    assert.deepEqual([q.x, q.y, q.z, q.stun, q.root], [800, 590, 19, 0, 0])
    assert.ok(q.mesh && !q.statuses.includes('免控'))
  }
})

test('Immunity ends at 90 ticks, never unlocks Claude’s field and cannot protect a teammate', () => {
  const b = new Battle([1, 7], 'vs', 1, () => {}, [3, 0], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [p, q, , mate] = b.roster
  const idle = new Set<string>()
  b.step([idle, new Set(['c']), idle, idle])
  const ticks = (n: number) => {
    for (let i = 0; i < n; i++) b.step([idle, idle, idle, idle])
  }
  ticks(q.data.specials[2].startup)
  assert.deepEqual([q.controlGuard, mate.controlGuard], [90, 0])
  const a = (p.ally = new Player(1, 0))
  Object.assign(a, { model: true, x: q.x, z: q.z, stun: 120 })
  ticks(89)
  assert.ok(q.banned)
  assert.equal(q.controlGuard, 1)
  ticks(1)
  assert.equal(q.controlGuard, 0)
  p.x = q.x - 160
  p.z = q.z
  b.step([new Set(['hp']), idle, idle, idle])
  ticks(p.data.basics.hp.startup)
  assert.ok(q.stun && q.vx)
})
