import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle } from '../src/engine/battle.ts'
import { Controls } from '../src/engine/control.ts'
import { skillLabels } from '../src/engine/bindings.ts'
import { mask, decode } from '../src/net/rules.ts'

function tap(c: Controls, key: string) {
  c.set(key, true)
  c.set(key, false)
}

function frame(c: Controls) {
  const [primary, alternate] = c.frame()
  return new Set([...primary, ...alternate])
}

const chords = [
  ['JK', '12', 'a'],
  ['UI', '78', 'b'],
  ['JI', '18', 'c'],
  ['KU', '27', 'd'],
]

test('Both orders of all four paired strikes work across the 0–2 frame chord window', () => {
  assert.deepEqual(skillLabels, ['J+K', 'U+I', 'J+I', 'K+U', 'O'])
  for (const [letters, digits, skill] of chords) {
    for (const prefix of ['Key', 'Digit', 'Numpad']) {
      const pair = prefix === 'Key' ? letters : digits
      for (const [first, second] of [pair, pair[1] + pair[0]]) {
        for (const delay of [0, 1, 2]) {
          const c = new Controls()
          c.set(prefix + first, true)
          for (let i = 0; i < delay; i++) assert.equal(frame(c).size, 0)
          c.set(prefix + second, true)
          const action = frame(c)
          assert.deepEqual(action, new Set([skill]), prefix + pair + ' delay=' + delay)
          assert.deepEqual(decode(mask(action)), action)
          c.set(prefix + first, false)
          for (let i = 0; i < 5; i++) assert.equal(frame(c).size, 0)
          c.set(prefix + second, false)
          assert.equal(frame(c).size, 0)
        }
      }
    }
  }
})

test('Short chords survive keyup before sampling and encode the same input as the touch skill', () => {
  for (const [i, [letters, , skill]] of chords.entries()) {
    const c = new Controls()
    for (const key of letters) c.set('Key' + key, true)
    for (const key of letters) c.set('Key' + key, false)
    const action = frame(c)
    assert.deepEqual(action, new Set([skill]))
    assert.equal(frame(c).size, 0)
    tap(c, 'Skill' + i)
    assert.deepEqual(frame(c), action)
    assert.equal(frame(c).size, 0)
  }
})

test('A normal fires on release or on its third held sample, with no single-key skill shortcuts', () => {
  for (const [i, action] of ['lp', 'hp', 'lk', 'hk'].entries()) {
    for (const key of ['Key' + 'JKUI'[i], 'Digit' + '1278'[i], 'Numpad' + '1278'[i]]) {
      for (const delay of [0, 1, 2]) {
        const c = new Controls()
        c.set(key, true)
        for (let n = 0; n < delay; n++) assert.equal(frame(c).size, 0)
        c.set(key, false)
        assert.deepEqual(frame(c), new Set([action]))
        assert.equal(frame(c).size, 0)
      }
      const c = new Controls()
      c.set(key, true)
      assert.equal(frame(c).size, 0)
      assert.equal(frame(c).size, 0)
      assert.deepEqual(frame(c), new Set([action]))
      c.set(key, false)
      assert.equal(frame(c).size, 0)
    }
  }
  for (const prefix of ['Digit', 'Numpad']) {
    for (const digit of '4539') {
      const c = new Controls()
      c.set(prefix + digit, true)
      for (let i = 0; i < 5; i++) assert.equal(frame(c).size, 0)
      c.set(prefix + digit, false)
      assert.equal(frame(c).size, 0)
    }
  }
})

test('Jump and summon are immediate and a new press of jump works while holding summon', () => {
  for (const [jump, summon] of [['KeyL', 'KeyO'], ['Digit0', 'Digit6'], ['Numpad0', 'Numpad6']]) {
    for (const [key, action] of [[jump, 'up'], [summon, 'summon']]) {
      const c = new Controls()
      c.set(key, true)
      assert.deepEqual(frame(c), new Set([action]))
      c.set(key, false)
      assert.equal(frame(c).size, 0)
    }
    const c = new Controls()
    c.set(summon, true)
    assert.deepEqual(frame(c), new Set(['summon']))
    c.set(jump, true)
    assert.ok(frame(c).has('up'))
  }
})

test('Summon wins simultaneous presses and never queues a jump, even without enough meter', () => {
  for (const keys of [['KeyO'], ['KeyO', 'KeyL'], ['KeyL', 'KeyO']]) {
    for (const meter of [25, 100]) {
      const c = new Controls()
      const b = new Battle([0, 1], 'vs', 1)
      b.state = 'fight'
      const p = b.players[0]
      p.meter = meter
      for (const key of keys) c.set(key, true)
      const input = frame(c)
      assert.deepEqual(input, new Set(['summon']))
      b.step([input, new Set()])
      assert.equal(b.state, meter === 100 ? 'cutin' : 'fight')
      for (let i = 0; i < 8; i++) {
        if (i === 2) c.set('KeyO', false)
        const next = frame(c)
        assert.ok(!next.has('up'))
        b.step([next, new Set()])
        assert.ok(p.grounded && !p.jumping)
      }
      c.set('KeyL', false)
      assert.equal(frame(c).size, 0)
      c.set('KeyL', true)
      assert.deepEqual(frame(c), new Set(['up']))
    }
  }
})

test('MoE needs both keys held. Either release fires once, without a trailing kick', () => {
  for (const release of ['KeyU', 'KeyI']) {
    for (const [hold, damage] of [[1, 139], [31, 174], [100, 209]]) {
      const b = new Battle([3, 0], 'vs', 1)
      b.state = 'fight'
      const [p, q] = b.players
      p.x = 568
      q.x = 712
      p.meter = 100
      const c = new Controls()
      c.set('KeyU', true)
      c.set('KeyI', true)
      for (let t = 0; t < 140; t++) {
        if (t === hold) c.set(release, false)
        const input = frame(c)
        assert.deepEqual(input, new Set(t < hold ? ['b'] : []))
        b.step([input, new Set()])
      }
      assert.equal(q.maxHp - q.hp, damage)
      assert.equal(p.sequence, 1)
      const other = release === 'KeyU' ? 'KeyI' : 'KeyU'
      c.set(other, false)
      assert.equal(frame(c).size, 0)
      tap(c, other)
      assert.deepEqual(frame(c), new Set([other === 'KeyU' ? 'lk' : 'hk']))
    }
  }
})

test('Space guards on the first frame. Switching height never walks or renews perfect guard.', () => {
  for (const south of ['KeyS', 'ArrowDown']) {
    const b = new Battle([0, 1], 'vs', 1)
    b.state = 'fight'
    const c = new Controls()
    const step = () => {
      const [a, d] = c.frame()
      b.step([new Set([...a, ...d]), new Set()])
    }
    const p = b.players[0]
    const start = p.z
    c.set('Space', true)
    step()
    assert.ok(p.guard && !p.crouch && p.grounded)
    const tapped = p.guardTap
    for (let i = 0; i < 20; i++) {
      const low = i % 2 === 0
      c.set(south, low)
      step()
      assert.ok(p.guard)
      assert.equal(p.crouch, low)
      assert.equal(p.guardTap, tapped)
      assert.equal(p.z, start)
    }
    c.set(south, true)
    step()
    c.set('Space', false)
    step()
    assert.ok(!p.guard && p.z > start)
  }
})

test('Clear removes unfinished strikes, held chords and guard even if keyup is lost', () => {
  const c = new Controls()
  for (const k of ['KeyU', 'KeyI', 'Space', 'KeyS']) c.set(k, true)
  assert.deepEqual(frame(c), new Set(['b', 'down']))
  c.clear()
  c.set('KeyJ', true)
  assert.equal(frame(c).size, 0)
  c.clear()
  for (const k of ['KeyJ', 'KeyU', 'KeyI', 'Space', 'KeyS']) c.set(k, false)
  for (let i = 0; i < 5; i++) assert.equal(frame(c).size, 0)
  tap(c, 'KeyK')
  assert.deepEqual(frame(c), new Set(['hp']))
})

test('Non-overlapping quick taps preserve order while moving even within a single sample', () => {
  const c = new Controls()
  c.set('KeyD', true)
  for (const key of ['KeyJ', 'KeyK', 'KeyO', 'KeyU', 'KeyI']) tap(c, key)
  for (const action of ['lp', 'hp', 'summon', 'lk', 'hk']) {
    assert.deepEqual(frame(c), new Set(['right', action]))
  }
  assert.deepEqual(frame(c), new Set(['right']))
})
