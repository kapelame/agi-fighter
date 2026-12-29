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

test('Five F shortcuts, the compact pad and alternate keys send identical network actions', () => {
  const c = new Controls()
  assert.deepEqual(skillLabels, ['F+J', 'F+K', 'F+N', 'F+M', 'F+L'])
  for (const [i, action] of ['a', 'b', 'c', 'd', 'summon'].entries()) {
    const code = 'Key' + 'JKNML'[i]
    const digit = '45396'[i]
    c.set('KeyF', true)
    assert.equal(c.shortcut(code), i)
    assert.equal(c.shortcut('Digit' + digit), i)
    assert.equal(c.skillMode, true)
    tap(c, code)
    c.set('KeyF', false)
    assert.equal(c.shortcut(code), -1)
    const shortcut = c.frame()[0]
    assert.deepEqual(shortcut, new Set([action]))
    assert.deepEqual(decode(mask(shortcut)), shortcut)
    assert.equal(c.frame()[0].size, 0)
    tap(c, 'Skill' + i)
    tap(c, 'Numpad' + digit)
    assert.deepEqual(c.frame(), [shortcut, shortcut])
    c.clear()
  }
})

test('An unmodified action starts immediately. Pressing or releasing F cannot swap a held action.', () => {
  const c = new Controls()
  for (const [i, basic] of ['lp', 'hp', 'lk', 'hk', 'up'].entries()) {
    const code = 'Key' + 'JKNML'[i]
    c.set(code, true)
    assert.deepEqual(c.frame()[0], new Set([basic]))
    c.set('KeyF', true)
    c.set(code, true)
    assert.deepEqual(c.frame()[0], new Set([basic]))
    c.set(code, false)
    assert.deepEqual(c.frame()[0], new Set())
    c.set(code, true)
    const held = new Set([['a', 'b', 'c', 'd', 'summon'][i]])
    assert.deepEqual(c.frame()[0], held)
    c.set('KeyF', false)
    assert.deepEqual(c.frame()[0], held)
    c.set(code, false)
    assert.equal(c.frame()[0].size, 0)
  }
})

test('F + K maintains full MoE charge after F is released and does not punch again', () => {
  const b = new Battle([3, 0], 'vs', 1)
  b.state = 'fight'
  const [p, q] = b.players
  p.x = 568
  q.x = 712
  p.meter = 100
  const c = new Controls()
  c.set('KeyF', true)
  c.set('KeyK', true)
  b.step(c.frame())
  c.set('KeyF', false)
  for (let t = 0; t < 112; t++) b.step(c.frame())
  c.set('KeyK', false)
  b.step(c.frame())
  assert.equal(q.maxHp - q.hp, 209)
  assert.equal(p.sequence, 1)
  assert.equal(p.held.size, 0)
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

test('Clear and a lost keyup do not leave a modifier, charge or guard stuck', () => {
  const c = new Controls()
  for (const k of ['KeyF', 'KeyK', 'Space', 'KeyS']) c.set(k, true)
  assert.deepEqual(c.frame()[0], new Set(['b', 'down']))
  c.clear()
  for (const k of ['KeyK', 'Space', 'KeyS']) c.set(k, false)
  assert.ok(!c.skillMode)
  assert.equal(c.frame()[0].size, 0)
  tap(c, 'KeyK')
  assert.deepEqual(c.frame()[0], new Set(['hp']))
})

test('Alternating directional punches and specials in one sample preserves order without extra jumps', () => {
  const c = new Controls()
  c.set('KeyD', true)
  tap(c, 'KeyJ')
  c.set('KeyF', true)
  tap(c, 'KeyJ')
  tap(c, 'KeyL')
  c.set('KeyF', false)
  tap(c, 'KeyN')
  for (const key of ['lp', 'a', 'summon', 'lk']) {
    assert.deepEqual(c.frame()[0], new Set(['right', key]))
  }
  assert.deepEqual(c.frame()[0], new Set(['right']))
})
