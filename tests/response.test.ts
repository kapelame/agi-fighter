import { fighters } from '../src/data/fighters.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { Controls } from '../src/engine/control.ts'

function setup(intro = false, id = 0) {
  const sound: string[] = []
  const b = new Battle([id, 0], 'vs', 1, (cue) => sound.push(cue))
  const [p, q] = b.players
  if (!intro) b.state = 'fight'
  const step = (a = '', d = '') =>
    b.step([new Set(a.split(' ').filter(Boolean)), new Set(d.split(' ').filter(Boolean))])
  const ticks = (n: number, a = '', d = '') => {
    for (let i = 0; i < n; i++) step(a, d)
  }
  return { b, p, q, sound, step, ticks }
}
function tap(c: Controls, code: string) {
  c.set(code, true)
  c.set(code, false)
}

test('Fight opens on the sound cue and accepts the last six pre-fight frames, on both seats', () => {
  const { p, q, sound, b, step, ticks } = setup(true)
  ticks(59)
  step('lp')
  ticks(5)
  assert.equal(b.state, 'intro')
  assert.equal(p.move, null)
  step('', 'hk')
  assert.equal(b.state, 'fight')
  assert.equal(b.tick, 66)
  assert.equal(b.age, 0)
  assert.equal(p.move, 'lp')
  assert.equal(q.move, 'hk')
  assert.deepEqual(sound, ['round', 'fight', 'jab', 'highkick'])
})

test('Even two taps inside one sample give a double tap. Holding never repeats.', () => {
  const { p, b } = setup()
  const pad = new Controls()
  tap(pad, 'KeyD')
  tap(pad, 'KeyD')
  for (let i = 0; i < 3; i++) b.step(pad.frame())
  assert.equal(p.pose, 'dash')
  pad.set('KeyJ', true)
  for (let i = 0; i < 38; i++) b.step(pad.frame())
  assert.equal(p.sequence, 1)
  assert.equal(p.dash, 0)
  assert.equal(p.pose, 'idle')
  pad.clear()
  assert.equal(pad.frame()[0].size, 0)
})

test('Sub-frame J U K inputs reach all nine fighters in order, carrying through hitstop', () => {
  for (let id = 0; id < fighters.length; id++) {
    const { p, q, b, sound } = setup(false, id)
    p.x = 590
    q.x = 690
    const pad = new Controls()
    for (const code of ['KeyJ', 'KeyU', 'KeyK']) tap(pad, code)
    for (let i = 0; i < 50; i++) b.step(pad.frame())
    assert.equal(p.sequence, 3, p.data.name)
    assert.equal(p.combo, 3, p.data.name)
    assert.deepEqual(
      sound.filter((s) => ['jab', 'lowkick', 'cross'].includes(s)),
      ['jab', 'lowkick', 'cross'],
    )
  }
})

test('Walk, guard and dash stay responsive while only a recent attack is buffered after a whiff', () => {
  const miss = setup()
  miss.step('hp')
  miss.step('lk')
  miss.ticks(40)
  assert.equal(miss.p.sequence, 1)
  for (const [key, pose] of [
    ['right', 'walk'],
    ['left', 'walk'],
    ['guard', 'guard'],
    ['down', 'lowguard'],
    ['left down', 'lowguard'],
  ]) {
    const { p, step, ticks } = setup()
    step('hp')
    ticks(26)
    assert.equal(p.move, 'hp')
    step(key)
    assert.equal(p.pose, pose)
  }
  for (const key of ['lp', 'right lp']) {
    const { p, step, ticks } = setup()
    step('hp')
    ticks(26)
    step(key)
    assert.equal(p.sequence, 1)
    if (key === 'right lp') assert.equal(p.pose, 'walk')
    ticks(4)
    assert.equal(p.sequence, 1)
    step()
    assert.equal(p.pose, 'lp')
    assert.equal(p.moveAge, 0)
  }
  const dash = setup()
  dash.step('hp')
  dash.ticks(22)
  dash.step('right')
  dash.step()
  dash.step('right')
  dash.ticks(2)
  assert.equal(dash.p.pose, 'dash')
})

test('A jump punch preserves forward speed, with a single landing cue and five landing frames', () => {
  const { p, sound, step, ticks } = setup()
  step('right up hp')
  assert.equal(p.pose, 'jump')
  const x = p.x
  ticks(10)
  assert.equal(p.move, 'hp')
  assert(p.x > x + 35)
  assert.deepEqual(sound, ['round', 'jump', 'air'])
  ticks(33)
  assert(p.grounded)
  assert.equal(p.landing, 5)
  assert.equal(p.pose, 'idle')
  ticks(5)
  assert.equal(p.landing, 0)
  assert.equal(sound.filter((x) => x === 'land').length, 1)
})

test('Grounded roundhouse hits high, shin kick hits low. Dummy blocks both.', () => {
  for (const [key, stance, block] of [
    ['hk', 'guard', true],
    ['hk', 'down', false],
    ['lk', 'guard', false],
    ['lk', 'down', true],
  ] as const) {
    const { p, q, ticks } = setup()
    p.x = 600
    q.x = 700
    ticks(15, key, stance)
    assert.equal(q.hp === q.data.hp, block)
  }
  for (const key of ['lk', 'hk']) {
    const b = new Battle([0, 0], 'training', 1)
    b.dummy = 1
    b.players[0].x = b.players[1].x - 100
    for (let n = 0; n < 18; n++) b.step([new Set([key]), new Set()])
    assert.equal(b.players[1].hp, b.players[1].data.hp)
  }
})

test('Last cut-in presses survive cast lock, old cinematic presses do not', () => {
  const { b, p, q, step, ticks } = setup()
  p.meter = 100
  step('summon')
  ticks(10)
  step('hk')
  ticks(55)
  step('lp', 'hp')
  ticks(5)
  assert.equal(b.state, 'fight')
  step()
  assert.equal(q.move, 'hp')
  ticks(11)
  assert.equal(p.move, 'lp')
  assert.equal(p.sequence, 1)
})
