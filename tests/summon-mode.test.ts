import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, Player } from '../src/engine/battle.ts'
import { summons } from '../src/data/summons.ts'
import { checksum } from '../src/net/rules.ts'

function match(id: number, rival = 0) {
  const sounds: string[] = []
  const b = new Battle([id, rival], 'vs', 1, (cue) => sounds.push(cue))
  b.state = 'fight'
  const [p, q] = b.players
  p.x = 405
  q.x = 875
  const keys = (s: string) => new Set(s.split(' ').filter(Boolean))
  const step = (left = '', right = '') => b.step([keys(left), keys(right)])
  const ticks = (n: number, left = '', right = '') => {
    const end = b.tick + n
    for (let i = 0; i < n * 16 && b.tick < end; i++) step(left, right)
    assert.equal(b.tick, end)
  }
  const cast = (side = 0) => {
    const owner = b.players[side]
    owner.meter = 100
    step(side ? '' : 'summon', side ? 'summon' : '')
    assert.equal(b.state, 'cutin')
    assert.equal(b.caster, owner)
    assert.equal(owner.meter, 0)
    for (let i = 0; i < 72; i++) step()
    assert.equal(b.state, 'fight')
    assert.equal(owner.assist, summons[owner.id].duration)
  }
  return { b, p, q, sounds, step, ticks, cast }
}

test('All nine ultimates resolve once with no extra fighter and no attacks after expiry', () => {
  assert.equal(summons.length, 9)
  for (const { id, name } of summons) {
    const { b, p, q, cast, ticks, sounds } = match(id)
    const roster = b.roster.slice()
    cast()
    const checkRoster = () => {
      assert.deepEqual(b.roster, roster, name)
      for (const fighter of roster) {
        assert.ok(!Object.values(fighter).some((v) => v instanceof Player), name)
      }
    }
    checkRoster()
    ticks(36)
    checkRoster()
    // Wait through all projectiles, echoes, damage over time and speed buffs.
    ticks(384)
    assert.equal(p.assist + p.haste + p.follow + p.pro + p.meal + p.drain + p.reflect, 0, name)
    assert.equal(p.intercept, false)
    assert.equal(b.effects.length, 0, name)
    // Re-enter melee range without pressing anything. No actor should wake up.
    q.x = p.x + 120
    q.z = p.z
    const health = [p.hp, q.hp]
    ticks(360)
    checkRoster()
    assert.deepEqual([p.hp, q.hp], health, name)
    assert.deepEqual([p.sequence, q.sequence], [1, 0], name)
    assert.equal(sounds.filter((s) => s === 'summon').length, 1)
  }
})

test('A full gauge permits a fresh cast only after the active one ends, including after rewind', () => {
  const { b, p, step, ticks, cast } = match(2)
  p.meter = 99
  step('summon')
  assert.equal(b.state, 'fight')
  assert.equal(p.meter, 99)
  step()
  cast()
  ticks(20)
  p.meter = 100
  const restore = b.checkpoint()
  const replay = () => {
    step('summon')
    assert.equal(b.state, 'fight')
    assert.equal(p.meter, 100)
    ticks(p.assist)
    assert.equal(p.assist, 0)
    assert.ok(p.haste > 0 && p.haste < 300)
    cast()
    assert.equal(p.haste, 300)
    ticks(24)
    return checksum(b)
  }
  const expected = replay()
  restore()
  assert.equal(replay(), expected)
})

test('Training replenishes the gauge after each ultimate and holding O never repeats a cast', () => {
  for (const { id, duration } of summons) {
    const b = new Battle([id, 0], 'training', 1)
    const p = b.players[0]
    const step = (held = true) => b.step([new Set(held ? ['summon'] : []), new Set()])
    step()
    for (let i = 0; i < 72; i++) step()
    assert.equal(p.assist, duration)
    for (let i = 0; i < 460; i++) step()
    assert.deepEqual([b.state, p.assist, p.meter], ['fight', 0, 100])
    step(false)
    step()
    assert.equal(b.state, 'cutin')
  }
})

test('Two DeepSeek channels heal their respective casters exactly once and obey both caps', () => {
  const { p, q, cast, ticks } = match(3, 3)
  p.hp = 500
  q.hp = q.maxHp - 1
  cast()
  cast(1)
  const timers = () => [p.assist, p.meal, q.assist, q.meal]
  assert.deepEqual(timers(), [90, 90, 90, 90])
  q.meter = 90
  ticks(89)
  assert.deepEqual(timers(), [1, 1, 1, 1])
  assert.deepEqual([p.hp, q.hp], [500, q.maxHp - 1])
  const healed = 500 + Math.round(0.2 * p.maxHp)
  ticks(1)
  assert.deepEqual(timers(), [0, 0, 0, 0])
  assert.deepEqual([p.hp, q.hp, q.meter], [healed, q.maxHp, 100])
  ticks(480)
  assert.deepEqual([p.hp, q.hp], [healed, q.maxHp])
})

test('An opposing cut-in pauses GLM’s buff, cast timer and next cube on the same frame', () => {
  const { b, p, q, cast, ticks } = match(5, 3)
  q.z = 80
  cast()
  ticks(47)
  const remaining = () => [p.assist, p.follow, b.effects.find((e) => e.kind === 'assist' && e.owner === 0)?.age]
  assert.deepEqual(remaining(), [253, 253, 47])
  cast(1)
  assert.deepEqual(remaining(), [253, 253, 47])
  assert.equal(q.meal, 90)
  ticks(1)
  assert.deepEqual(remaining(), [252, 252, 48])
  assert(b.effects.some((e) => e.kind === 'cube' && e.age === 0))
  ticks(252)
  assert.deepEqual(remaining(), [0, 0, undefined])
  assert.equal(p.intercept, false)
})

test('Claude’s verdict cannot silence or displace an immune opponent, but still deals damage', () => {
  const { q, cast, ticks } = match(1)
  q.controlGuard = 90
  const pos = [q.x, q.z, q.y]
  cast()
  ticks(20)
  assert.equal(q.hp, q.maxHp - 25)
  assert.equal(q.silence, 0)
  ticks(20)
  assert.equal(q.hp, q.maxHp - 185)
  assert.deepEqual([q.x, q.z, q.y], pos)
  assert.equal(q.silence + q.stun + q.root, 0)
})

test('A silenced fighter keeps movement and normals, then regains skill input when the timer ends', () => {
  const { b, q, cast, ticks, step } = match(1)
  q.meter = 100
  cast()
  ticks(70)
  assert.equal(q.silence, 130)
  assert.ok(!q.locked)
  step('', 'a')
  step('', 'summon')
  assert.deepEqual([q.move, q.meter, q.cooldowns[0], b.state], [null, 100, 0, 'fight'])
  const z = q.z
  step('', 'north')
  assert(q.z < z)
  step('', 'lp')
  assert.equal(q.move, 'lp')
  ticks(q.silence)
  step('', 'a')
  assert.equal(q.move, 'a')
  assert.ok(q.cooldowns[0] > 0)
})

test('Kimi with an empty history fires one prism and invents no extra attacks', () => {
  const { p, q, cast, ticks } = match(4)
  cast()
  ticks(75)
  assert.equal(q.maxHp - q.hp, 109)
  q.x = p.x + 106
  ticks(165)
  assert.equal(q.maxHp - q.hp, 109)
  assert.equal(p.assist, 0)
})

test('GLM emits six cubes from the caster’s current lane, with no retargeting after launch', () => {
  const { b, p, q, cast, ticks } = match(5)
  cast()
  ticks(16)
  const shots: number[] = []
  for (let i = 17; i <= 360; i++) {
    ticks(1, i <= 45 ? 'run north' : '')
    const cube = b.effects.find((e) => e.kind === 'cube' && e.age === 0)
    if (!cube) continue
    assert.deepEqual([cube.x, cube.z], [p.x, p.z])
    assert.ok(Math.abs(cube.z - q.z) > 60)
    shots.push(i)
  }
  assert.deepEqual(shots, [48, 96, 144, 192, 240, 288])
  assert.equal(q.maxHp - q.hp, 72)
  assert.equal(p.follow, 0)
  assert.equal(p.intercept, false)
})

test('A 2v2 knockout cancels that seat’s scheduled hits without taking its teammate’s buff', () => {
  const b = new Battle([2, 0], 'vs', 1, () => {}, [0, 1], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [captain, foe, mate, rival] = b.roster
  const step = (seat = -1) => b.step(b.roster.map((_, i) => new Set(i === seat ? ['summon'] : [])))
  for (const seat of [0, 2]) {
    b.roster[seat].meter = 100
    step(seat)
    for (let t = 0; t < 72; t++) step()
  }
  assert(b.effects.some((e) => e.kind === 'rain' && e.mate))
  const restore = b.checkpoint()
  const run = () => {
    mate.hp = 0
    step()
    assert(mate.fallen && captain.haste > 0)
    assert(!b.effects.some((e) => e.kind === 'rain'))
    for (let t = 0; t < 110; t++) step()
    assert(captain.haste > 0)
    assert(foe.hp < foe.maxHp || rival.hp < rival.maxHp)
    assert.equal(mate.drain, 0)
    return checksum(b)
  }
  const expected = run()
  restore()
  assert.equal(run(), expected)
})
