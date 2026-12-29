import test from 'node:test'
import assert from 'node:assert/strict'
import { samplePose, strikeWeight } from '../src/art/choreography.ts'
import { fighters, type Normal } from '../src/data/fighters.ts'
import { Battle } from '../src/engine/battle.ts'

function match(id: number, distance = 135) {
  const battle = new Battle([id, (id + 1) % fighters.length], 'training')
  const [p, q] = battle.players
  p.x = 500
  q.x = p.x + distance
  const step = (key?: string) => battle.step([new Set(key ? [key] : []), new Set()])
  const frame = () => samplePose(p.id, p.pose, p.frame, p.phase, p)
  return { battle, p, q, step, frame }
}

test('Every basic moves on key-down, contacts on the first active tick and pauses exactly on impact', () => {
  for (const { id, basics } of fighters) {
    for (const key of Object.keys(basics) as Normal[]) {
      const { battle, p, q, step, frame } = match(id)
      const m = basics[key]
      const idle = frame()
      step(key)
      assert.notEqual(frame().cel, idle.cel)
      const wind = new Set<number>()
      for (let t = 0; t < m.startup; t++) {
        assert.equal(q.hp, q.data.hp)
        wind.add(frame().cel)
        step()
      }
      const strike = frame()
      assert(!wind.has(strike.cel), id + ' ' + key)
      const damage = Math.round(m.damage * ((1 + p.data.power / 100) * (1 - q.data.defense / 100)))
      assert.equal(q.hp, q.data.hp - damage, p.data.short + ' ' + key + ' vs ' + q.data.short)
      assert.equal(p.moveAge, m.startup)
      assert(battle.hitstop > 0)
      while (battle.hitstop) {
        step()
        assert.deepEqual(frame(), strike)
      }
      for (let i = 0; i < m.active; i++) step()
      assert.notDeepEqual(frame(), strike)
    }
  }
})

test('All 40 specials have valid animation tracks from input to recovery, with distinct tracks per fighter', () => {
  for (const { id, specials } of fighters) {
    const paths = new Set<string>()
    for (const skill of specials) {
      const poses: number[] = []
      for (let t = 0; t < skill.startup + skill.active + skill.recovery; t++) {
        const { cel, dx, dy } = samplePose(id, skill.pose, t, 0, { skill, attack: skill, moveAge: t })
        assert(cel >= 0 && cel < 28 && Number.isFinite(dx + dy), skill.name)
        if (poses.at(-1) !== cel) poses.push(cel)
      }
      assert(poses.length >= 3, skill.name)
      paths.add(poses.join(','))
    }
    assert.equal(paths.size, 4)
  }
})

test('Actual damage follows the drawn striking limb even on camera cuts and full RL + Pro speed', () => {
  for (const [id, key, expected] of [
    [4, 'a', [6, 7, 25]],
    [8, 'a', [4, 5, 4, 27]],
    [6, 'a', [22, 25]],
    [6, 'd', [22, 25, 5]],
    [8, 'd', [27, 4, 5, 4, 5, 22]],
  ] as const) {
    const { q, p, frame, step } = match(id)
    if (key === 'd') {
      p.haste = 200
      p.pro = 200
      if (id === 8) p.reward = 3
    }
    const actual: number[] = []
    for (let t = 0; t < 110; t++) {
      const hp = q.hp
      step(t === 0 ? key : undefined)
      if (q.hp < hp) actual.push(frame().cel)
    }
    assert.deepEqual(actual, expected, p.data.name + ' ' + key)
  }
})

test('MiMo finishes on the impact cel with zero to three RL stacks', () => {
  for (let reward = 0; reward <= 3; reward++) {
    const { p, q, step, frame } = match(8)
    p.reward = reward
    const hits: number[] = []
    for (let t = 0; t < 115; t++) {
      const hp = q.hp
      step(t === 0 ? 'd' : undefined)
      if (q.hp < hp) hits.push(frame().cel)
    }
    assert.deepEqual(hits, [...[27, 4, 5, 4, 5].slice(0, 2 + reward), 22])
    assert.equal(p.move, null)
  }
})

test('Close-range spacing, post-impact stops, low sweeps, grabs and flying entries have distinct physics', () => {
  const shoulder = match(5, 220)
  shoulder.step('b')
  for (let t = 0; t < 20 && !shoulder.p.connected; t++) shoulder.step()
  assert(shoulder.p.connected)
  const x = shoulder.p.x
  for (let t = 0; t < 14; t++) shoulder.step()
  assert.equal(shoulder.p.x, x)
  const sweep = match(3, 120)
  sweep.step('lk')
  assert(sweep.p.crouch)
  const judo = match(2, 171)
  judo.step('hp')
  for (let t = 0; t < 10; t++) judo.step()
  assert(judo.p.connected)
  assert.equal(judo.q.x - judo.p.x, 120)
  const fly = match(8, 230)
  fly.step('hk')
  for (let t = 0; t < 10; t++) fly.step()
  assert(fly.p.x >= 550)
  assert(fly.frame().dy < -50)
})

test('Running is distance-driven, plants both feet and leaves normal walking and guard poses intact', () => {
  for (const { id } of fighters) {
    const motion = { sprinting: true, moveAge: 0, stride: 0 }
    const run = (stride: number, frame = 0) => samplePose(id, 'walk', frame, 0, { ...motion, stride })
    const track = [18, 54, 90, 126].map((distance) => run(distance))
    assert.deepEqual(
      track.map((p) => p.cel),
      [3, 19, 1, 17],
    )
    assert.deepEqual(
      track.map((p) => p.dy < 0),
      [false, true, false, true],
    )
    assert.deepEqual(run(18), run(18, 90))
    assert.deepEqual(run(0), run(144))
    assert.ok(run(1).dx > run(33).dx)
    assert.notEqual(run(0).cel, samplePose(id, 'walk', 0, 0, { ...motion, sprinting: false }).cel)
    assert.equal(samplePose(id, 'guard', 0, 0, motion).cel, 13)
    assert.equal(samplePose(id, 'lowguard', 0, 0, motion).cel, 8)
  }
})

test('Smaller standing height transfers extra weight on contact only', () => {
  for (const { basics } of fighters)
    for (const attack of Object.values(basics)) {
      const weight = (moveAge: number, height: number) => strikeWeight({ attack, moveAge }, height / 248)
      const t = attack.startup
      assert.equal(weight(0, 188), 0)
      assert.equal(weight(t, 248), 0)
      assert.ok(weight(t, 220) > 0)
      assert.ok(weight(t, 188) > weight(t, 220))
      assert.ok(weight(t, 188) <= 22)
      assert.equal(weight(t + attack.active + attack.recovery, 188), 0)
    }
})
