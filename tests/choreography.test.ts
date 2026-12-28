import test from 'node:test'
import assert from 'node:assert/strict'
import { samplePose } from '../src/art/choreography.ts'
import { fighters, type Normal } from '../src/data/fighters.ts'
import { Battle } from '../src/engine/battle.ts'

function match(id: number, distance = 135) {
  const battle = new Battle([id, (id + 1) % 9], 'training')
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

test('All 36 specials have valid animation tracks from input to recovery, with distinct tracks per fighter', () => {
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
