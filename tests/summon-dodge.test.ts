import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'

function open(id: number, mirror = false, team = false) {
  const b = new Battle(
    mirror ? [0, id] : [id, 0],
    'vs',
    1,
    () => {},
    team ? [0, 0] : undefined,
    team ? 'rival' : undefined,
    team ? [true, true, true, true] : undefined,
  )
  b.state = 'fight'
  const [p, q] = mirror ? [b.players[1], b.players[0]] : b.players
  p.x = mirror ? 960 : 320
  q.x = mirror ? 390 : 890
  p.z = q.z = 0
  if (b.mates) {
    b.mates[0].x = 120
    b.mates[1].x = 955
    b.mates[1].z = 78
  }
  const step = (attack = '', dodge = '', mate = '') => {
    const keys = (s: string) => new Set(s.split(' ').filter(Boolean))
    b.step([keys(mirror ? dodge : attack), keys(mirror ? attack : dodge), new Set(), keys(mate)])
  }
  const ticks = (n: number, dodge = '', mate = '') => {
    const end = b.tick + n
    for (let i = 0; b.tick < end && i < n * 24; i++) step('', dodge, mate)
    assert.equal(b.tick, end)
  }
  p.meter = 100
  step('summon')
  assert.equal(b.state, 'cutin')
  for (let i = 0; i < 72; i++) step()
  assert.equal(b.state, 'fight')
  return { b, p, q, ticks }
}

test('Moving out of the warning avoids every entry beat on either side of the arena', () => {
  for (const [id, rx, rz, delay] of [
    [0, 136, 48, 18],
    [1, 114, 40, 20],
    [2, 124, 42, 18],
    [6, 162, 44, 18],
  ]) {
    for (const mirror of [false, true]) {
      const { b, p, q, ticks } = open(id, mirror)
      const x = q.x
      const cue = b.effects.find((e) => e.kind === 'warning')!
      assert.deepEqual([cue.x, cue.z, cue.rx, cue.rz, cue.life], [x, 0, rx, rz, delay + 1])
      const restore = b.checkpoint()
      ticks(delay)
      assert(q.hp < q.maxHp)
      restore()
      const rewind = b.checkpoint()
      ticks(delay, mirror ? 'run north' : 'run south')
      assert.deepEqual([cue.x, cue.z], [x, 0])
      assert(Math.abs(q.z) > rz)
      ticks(91 - delay)
      assert.equal(q.hp, q.maxHp, 'moved out of ' + p.data.short)
      assert.equal(q.root + q.stun + q.silence + p.drain, 0)
      assert(!b.effects.some((e) => e.kind === 'crab'))
      rewind()
      // Outside the ellipse but inside its enclosing rectangle.
      q.x += 0.8 * rx
      q.z += 0.8 * rz
      ticks(delay)
      assert.equal(q.hp, q.maxHp)
    }
  }
})

test('A guarded rainstorm never starts a meter drain', () => {
  const { p, q, ticks } = open(0)
  ticks(78, 'guard')
  assert.equal(p.drain, 0)
  assert.equal(q.meter, 25 + 6 * 5 + 1)
})

test('A jump clears Claude’s ground verdict and the crab never spawns', () => {
  const { b, q, ticks } = open(1)
  ticks(1, 'up')
  ticks(20)
  assert(!q.grounded)
  assert.equal(q.hp, q.maxHp)
  assert.equal(q.silence, 0)
  assert(!b.effects.some((e) => e.kind === 'crab' || e.kind === 'bars'))
})

test('In 2v2 only the enemy occupying the cloud loses HP and meter', () => {
  const { b, p, q, ticks } = open(0, false, true)
  const teammate = b.mates![1]
  ticks(14, 'run north', 'run north')
  ticks(4, 'run north')
  assert.equal(q.hp, q.maxHp)
  assert(teammate.hp < teammate.maxHp)
  assert.equal(p.drainTarget, true)
  assert.equal(p.drain, 240)
  ticks(59)
  const prior = [q.meter, teammate.meter]
  ticks(1)
  assert.deepEqual([q.meter, teammate.meter], [prior[0], prior[1] - 15])
})

test('MiniMax cannot drag a defender who runs out after the first freeze back into the frame', () => {
  const { q, ticks } = open(6)
  ticks(18)
  assert.equal(q.root, 15)
  ticks(45, 'run south')
  assert(q.z > 44)
  const hp = q.hp
  ticks(28)
  assert.equal(q.hp, hp)
  assert(q.grounded)
})

test('GLM fires from the caster and the moving target cannot steer a launched cube', () => {
  const { b, p, ticks } = open(5)
  ticks(48)
  const cube = b.effects.find((e) => e.kind === 'cube')!
  assert.deepEqual([cube.x, cube.z], [p.x, p.z])
  const { x, z, vx } = cube
  ticks(8, 'run north')
  assert.deepEqual([cube.x, cube.z, cube.vx], [x + 8 * vx!, z, vx])
})

test('MiMo’s bombs and laser keep the original direction when an opponent crosses behind', () => {
  for (const mirror of [false, true]) {
    const { b, p, q, ticks } = open(8, mirror)
    const facing = p.dir
    q.x = p.x - facing * 180
    for (const delay of [14, 13, 13]) {
      ticks(delay)
      const bomb = b.effects.find((e) => e.kind === 'bomb' && e.age === 0)!
      assert.equal(bomb.dir, facing)
      assert.equal(bomb.z, 0)
    }
    ticks(32)
    const laser = b.effects.find((e) => e.kind === 'laser')!
    assert.deepEqual([laser.dir, laser.z], [facing, 0])
    assert.equal(q.hp, q.maxHp)
    assert.equal(p.pro, 0)
  }
})
