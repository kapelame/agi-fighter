import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'

function setup(id = 0, mirror = false, corner = false) {
  const b = new Battle(mirror ? [0, id] : [id, 0], 'vs', 1)
  b.state = 'fight'
  const [p, q] = mirror ? [b.players[1], b.players[0]] : b.players
  p.x = corner ? (mirror ? 182 : 1098) : mirror ? 930 : 350
  q.x = p.x + (mirror ? -120 : 120)
  const step = (attack = '', escape = '') => {
    const a = new Set(attack ? [attack] : [])
    const d = new Set(escape ? [escape] : [])
    b.step(mirror ? [d, a] : [a, d])
  }
  const frames = (n: number, attack = '', escape = '') => {
    for (let i = 0; i < n; i++) step(attack, escape)
  }
  return { p, q, b, step, frames, back: mirror ? 'left' : 'right' }
}
test('Mid-screen jab and alternating sweep/grab loops allow retreat after two hits', () => {
  // Against Sam's zero defense, round each normal independently. The
  // charged chain has a separate, actionable gap covered below.
  for (const [id, interval, keys, losses] of [
    [0, 15, ['lp'], [42, 42]],
    [2, 11, ['lk', 'hp'], [49, 87]],
  ] as const) {
    for (const mirror of [false, true]) {
      const { p, q, step, back, frames } = setup(id, mirror)
      const received: number[] = []
      for (let i = 0; i < 60 && !q.escapes; i++) {
        const hp = q.hp
        step(i % interval === 0 ? keys[(i / interval) % keys.length] : '', q.hp < q.data.hp ? back : '')
        if (q.hp < hp) received.push(hp - q.hp)
      }
      assert.equal(q.escapes, 1)
      assert.equal(q.protection, 24)
      assert.equal(p.combo, 0)
      assert(!q.locked)
      assert.deepEqual(received, losses)
      assert.equal(q.hp, q.data.hp - losses[0] - losses[1])
      assert.equal(q.fracture, 0)
      const x = q.x
      frames(8, '', back)
      assert(Math.abs(q.x - x) > 25)
      step('', 'lp')
      assert.equal(q.move, 'lp')
      assert.equal(q.protection, 0)
      assert.equal(q.inv, 0)
    }
  }
})
test('Without defensive input, repeated jabs and sweep/grab loops break automatically', () => {
  for (const [id, interval, keys] of [
    [0, 15, ['lp']],
    [2, 11, ['lk', 'hp']],
  ] as const) {
    const { p, q, step } = setup(id)
    let count = 0
    for (let i = 0; i < 75 && !q.escapes; i++) {
      const hp = q.hp
      step(i % interval === 0 ? keys[(i / interval) % keys.length] : '')
      if (q.hp < hp) count++
    }
    assert.equal(q.escapes, 1)
    assert.equal(count, 3)
    assert.equal(p.combo, 0)
    assert(q.hp > 1750)
  }
})
test('A jump tapped only during hitstop frees both seats at the wall. Protection lasts 24 playable ticks', () => {
  for (const mirror of [false, true]) {
    const { b, p, q, step, frames } = setup(0, mirror, true)
    step('lp')
    frames(4)
    step('lk')
    for (let i = 0; i < 25 && !q.canEscape; i++) step()
    assert(q.canEscape && b.hitstop > 0)
    step('', 'up')
    frames(b.hitstop + 1)
    assert.equal(q.escapes, 1)
    assert(q.y < 590 && q.vy < 0)
    frames(23)
    assert.equal(q.protection, 1)
    assert(Math.abs(p.x - q.x) > 190)
    step()
    assert.equal(q.protection, 0)
    assert.equal(q.inv, 0)
  }
})
test('A held escape interrupts forced camera and cursor movement even after invulnerability ends', () => {
  for (const [id, key] of [
    [6, 'summon'],
    [5, 'd'],
  ] as const) {
    const { q, p, step, frames, back } = setup(id)
    q.x = 690
    p.meter = 100
    step(key)
    for (let i = 0; i < 120 && !q.root; i++) step()
    assert(q.root)
    for (let i = 0; i < 26 && !q.escapes; i++) step('', back)
    assert.equal(q.escapes, 1)
    assert.equal(q.root, 0)
    const hp = q.hp
    const x = q.x
    frames(82)
    assert(q.x - x < 60 && q.x > x && q.grounded, JSON.stringify([id, x, q.x, q.y]))
    assert.equal(q.hp, hp)
  }
})
test('A new attack after a full actionable gap starts a fresh HUD streak', () => {
  const { p, q, step, frames } = setup()
  step('lp')
  frames(34)
  assert.equal(p.combo, 1)
  assert.equal(q.pressureHits, 0)
  step('lp')
  frames(4)
  assert.equal(p.combo, 1)
  assert.equal(q.pressureHits, 1)
})
test('Sparring CPU starts with normal meter while the player keeps unlimited practice meter', () => {
  const b = new Battle([0, 6], 'training', 1)
  b.dummy = 2
  for (let i = 0; i < 2; i++) {
    assert.equal(b.players[1].meter, 25)
    b.step([new Set(), new Set()])
    assert.equal(b.players[0].meter, 100)
    // A CPU may immediately spend its starting meter on a skill.
    assert(b.players[1].meter <= 25)
    assert.equal(b.state, 'fight')
    b.resetTraining()
  }
})

test('A jab into the charged chain leaves room to counter or sidestep on either seat', () => {
  for (const mirror of [false, true]) {
    for (const key of ['lp', 'north']) {
      const { p, q, step } = setup(5, mirror)
      let window = 0, counter = false
      for (let i = 0; i < 75; i++) {
        const free = p.charging && !q.locked
        if (free) window++
        step(i === 0 ? 'lp' : i === 12 ? 'a' : '', free ? key : '')
        if (p.hp < p.maxHp) counter = true
      }
      assert.ok(window >= 4)
      assert.equal(counter, key === 'lp')
      assert.equal(q.hp, q.maxHp - 47)
      assert.equal(q.fracture, 0)
      assert.equal(q.root, 0)
    }
  }
})

test('42 controlled ticks trigger once across short gaps, excluding hitstop, and roll back exactly', () => {
  const { b, q, step, frames } = setup()
  q.stun = 20
  frames(20)
  assert.equal(q.pressureAge, 20)
  frames(9)
  assert.deepEqual([q.pressureAge, q.freeTicks], [20, 9])
  q.guardstun = 21
  frames(21)
  q.root = 48
  q.throwAge = 10
  q.slow = q.silence = 65
  q.jam = q.fracture = 80
  b.hitstop = 7
  frames(7)
  assert.deepEqual([q.pressureAge, q.controlGuard], [41, 0])
  const restore = b.checkpoint()
  for (let pass = 0; pass < 2; pass++) {
    if (pass) restore()
    step()
    assert.deepEqual([q.escapes, q.locked, q.slow, q.pressureAge, q.controlGuard], [1, false, 0, 0, 90])
    assert.equal(q.silence, 0)
    assert.ok(q.jam && q.fracture && q.statuses.includes('免控'))
    assert.equal(b.effects.filter((e) => e.text?.includes('解控')).length, 1)
    b.hitstop = 6
    frames(6)
    assert.equal(q.controlGuard, 90)
    frames(89)
    assert.equal(q.controlGuard, 1)
    step()
    assert.equal(q.controlGuard, 0)
    assert.equal(q.escapes, 1)
  }
})

test('A genuine free window resets the count and non-control debuffs do not charge it', () => {
  const { q, frames } = setup()
  q.root = 41
  frames(41)
  assert.equal(q.pressureAge, 41)
  q.silence = q.slow = q.fracture = q.jam = 100
  frames(10)
  assert.equal(q.pressureAge, 0)
  frames(50)
  q.stun = 5
  frames(5)
  assert.deepEqual([q.pressureAge, q.controlGuard, q.escapes], [5, 0, 0])
})

test('A multi-hit summon can deal its remaining damage without extending the hold', () => {
  const { p, q, b, step } = setup()
  p.meter = 100
  step('summon')
  while (b.state === 'cutin') step()
  for (let i = 0; i < 120 && !q.controlGuard; i++) step()
  assert.deepEqual([q.controlGuard, q.locked, q.inv], [90, false, 0])
  const hp = q.hp
  for (let i = 0; i < 30 && q.hp === hp; i++) step()
  assert.ok(q.hp < hp)
  assert.ok(!q.locked && q.controlGuard > 0)
})
