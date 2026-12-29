import { fighters } from '../src/data/fighters.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { actorHeight } from '../src/art/battle-layout.ts'

function pair(id = 0) {
  const b = new Battle([id, id], 'vs', 1)
  b.state = 'fight'
  const [p, q] = b.players
  p.x = 430
  q.x = 850
  const step = (...inputs: string[]) =>
    b.step([0, 1].map((i) => new Set((inputs[i] || '').split(' ').filter(Boolean))))
  return { b, p, q, step }
}

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.0001, a + ' vs ' + b)

test('Each fighter has full speed retreat, 1.6x ground sprint, free reversal and immediate braking', () => {
  for (let id = 0; id < fighters.length; id++) {
    const { p, q, step } = pair(id)
    step('left', 'right')
    close(p.x, 430 - p.speed)
    close(q.x, 850 + q.speed)
    assert.deepEqual([p.guard, q.guard, p.look, q.look], [false, false, -1, 1])
    step('left run', 'right run')
    close(p.x, 430 - 2.6 * p.speed)
    close(q.x, 850 + 2.6 * q.speed)
    assert.ok(p.sprinting && q.sprinting)
    for (let i = 0; i < 8; i++) {
      step(i % 2 ? 'run left' : 'run right', i % 2 ? 'run right' : 'run left')
      assert.ok(p.sprinting && q.sprinting && !p.dash && !q.dash)
      assert.equal(p.look, i % 2 ? -1 : 1)
    }
    const stop = p.x
    step('run')
    assert.equal(p.x, stop)
    assert.equal(p.pose, 'idle')
    assert.equal(p.look, -1)
    assert.ok(!p.guard && !p.sprinting && !p.crouch)
    step('right')
    close(p.x, stop + p.speed)
    assert.equal(p.look, 1)
    assert.equal(p.dash, 0)
  }
})

test('Retreat does not block an incoming attack, with or without Shift', () => {
  for (const held of ['right', 'right run', 'guard', 'down']) {
    const { p, q, step } = pair()
    q.x = p.x + 120
    step('right hp', held)
    for (let i = 0; i < 12; i++) step('', held)
    const defend = held === 'guard' || held === 'down'
    assert.equal(q.hp === q.maxHp, defend, held)
    assert.equal(q.guardstun > 0, defend, held)
  }
})

test('Running changes travel facing, not attack direction. Releasing a guard resumes the held run', () => {
  const { p, step } = pair()
  step('run left')
  const x = p.x
  step('run left guard')
  assert.equal(p.x, x)
  assert.deepEqual([p.sprinting, p.guard, p.look, p.pose], [false, true, 1, 'guard'])
  step('run left down')
  assert.equal(p.x, x)
  assert.equal(p.pose, 'lowguard')
  step('run left')
  assert.ok(p.sprinting && !p.guard && !p.crouch)
  step('run left hp')
  assert.equal(p.directional?.direction, 'back')
  assert.equal(p.look, 1)
  assert.ok(!p.sprinting && !p.runningBlow)
})

test('No sprint boost in midair or during a normal, and no free dash at a wall', () => {
  const first = pair(),
    second = pair()
  const compare = (input: string) => {
    first.step(input)
    second.step(input + ' run')
    close(first.p.x, second.p.x)
    close(first.p.y, second.p.y)
    assert.equal(first.p.moveAge, second.p.moveAge)
    assert.ok(!second.p.sprinting)
  }
  compare('up left')
  for (let i = 0; i < 70 && !first.p.grounded; i++) compare('left')
  assert.ok(first.p.grounded)
  compare('right lp')
  assert.ok(first.p.directional)
  for (let i = 0; i < 18; i++) compare('')
  const { p, step } = pair()
  for (let i = 0; i < 90; i++) step('run left')
  assert.equal(p.x, 62)
  assert.equal(p.sprinting, false)
  step('run right')
  close(p.x, 62 + p.speed * 1.6)
})

test('Sprint respects slowdown, KO, and hitstop. Checkpoint restores stride and orientation', () => {
  const { b, p, step } = pair()
  p.slow = 20
  const x = p.x
  step('left run')
  close(p.x, x - p.data.speed * 0.75 * 1.6)
  const snapshot = () => [p.x, p.z, p.look, p.stride, p.sprinting, p.guard, p.guardTap]
  const before = snapshot(),
    undo = b.checkpoint()
  b.hitstop = 3
  for (let i = 0; i < 3; i++) step('run right')
  assert.deepEqual(snapshot(), before)
  step('run right')
  assert.equal(p.look, 1)
  step('guard')
  assert.equal(p.sprinting, false)
  undo()
  assert.deepEqual(snapshot(), before)
  p.hp = 0
  step()
  assert.equal(b.state, 'ko')
  assert.equal(p.sprinting, false)
})

test('The arena uses smaller live players and summons, with no range penalty in 2v2', () => {
  const b = new Battle([0, 1], 'vs', 1, () => {}, [1, 0], 'rival')
  const { b: solo, p } = pair()
  assert.equal(actorHeight(solo, p), 192)
  assert.equal(actorHeight(b, b.players[0]), 160)
  assert.deepEqual(b.players[0].data.basics.hp.hitbox, p.data.basics.hp.hitbox)
  p.model = true
  assert.equal(actorHeight(solo, p), 128)
  assert.equal(actorHeight(b, p), 128)
})

test('An opponent passing behind cannot auto-turn an idle fighter into a guard', () => {
  const { p, q, step } = pair()
  step('left')
  step()
  assert.equal(p.look, -1)
  q.x = p.x - 220
  step()
  q.x = p.x + 220
  step()
  assert.equal(p.look, -1)
  assert.equal(p.dir, 1)
  assert.equal(p.guard, false)
  step('guard')
  assert.equal(p.look, 1)
  assert.equal(p.guard, true)
})
