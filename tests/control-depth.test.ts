import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Controls, stickCodes } from '../src/engine/control.ts'

test('Both seats move diagonally, jump and strike in the same input tick', () => {
  const controls = new Controls()
  for (const key of ['KeyD', 'KeyW', 'Space', 'KeyJ', 'ArrowLeft', 'ArrowDown', 'Numpad0', 'Numpad7'])
    controls.set(key, true)
  const expected = [new Set(['right', 'north', 'up', 'lp']), new Set(['left', 'south', 'up', 'lk'])]
  assert.deepEqual(controls.frame(), expected)
  assert.deepEqual(controls.frame(), expected)
  for (const key of ['Space', 'KeyJ', 'Numpad0', 'Numpad7']) controls.set(key, false)
  assert.deepEqual(controls.frame(), [new Set(['right', 'north']), new Set(['left', 'south'])])
  controls.set('ShiftLeft', true)
  controls.set('Period', true)
  assert.deepEqual(controls.frame(), [new Set(['right', 'north', 'down']), new Set(['left', 'south', 'down'])])
  controls.clear()
  assert.deepEqual(controls.frame(), [new Set(), new Set()])
})

test('Number row and keypad aliases share single jump and crouch states', () => {
  for (const [a, b, action] of [
    ['Digit0', 'Numpad0', 'up'],
    ['Period', 'NumpadDecimal', 'down'],
    ['Digit6', 'Numpad6', 'summon'],
  ]) {
    const c = new Controls()
    for (const code of [a, b]) {
      c.set(code, true)
      assert.deepEqual(c.frame()[1], new Set([action]))
    }
    c.set(a, false)
    assert.deepEqual(c.frame()[1], new Set([action]))
    c.set(b, false)
    assert.equal(c.frame()[1].size, 0)
  }
})

test('Walking independently preserves simultaneous jump, double tap dash and ordered quick attacks', () => {
  const c = new Controls()
  c.set('KeyS', true)
  for (const code of ['KeyA', 'KeyA', 'Space', 'KeyJ', 'KeyN', 'KeyK']) {
    c.set(code, true)
    c.set(code, false)
  }
  for (const keys of [['left', 'south', 'up', 'lp'], ['south', 'lk'], ['left', 'south', 'hp'], ['south']]) {
    assert.deepEqual(c.frame()[0], new Set(keys))
  }
  c.clear()
  c.set('KeyW', true)
  for (const code of ['KeyO', 'KeyJ', 'KeyI', 'KeyU', 'KeyL', 'KeyN', 'KeyM', 'KeyK']) {
    c.set(code, true)
    c.set(code, false)
  }
  assert(c.frame()[0].has('north'))
  c.clear()
  assert.deepEqual(c.frame(), [new Set(), new Set()])
})

test('Analog pad tracks eight directions with a center dead zone and keeps steering past the ring', () => {
  const directions = [
    ['KeyD'],
    ['KeyD', 'KeyS'],
    ['KeyS'],
    ['KeyA', 'KeyS'],
    ['KeyA'],
    ['KeyA', 'KeyW'],
    ['KeyW'],
    ['KeyD', 'KeyW'],
  ]
  for (const [i, codes] of directions.entries()) {
    for (const angle of [-19, 0, 19]) {
      const radians = ((i * 45 + angle) * Math.PI) / 180
      assert.deepEqual(stickCodes(0.8 * Math.cos(radians), 0.8 * Math.sin(radians)), codes)
    }
  }
  for (const [x, y] of [
    [0, 0],
    [0.08, -0.14],
  ])
    assert.deepEqual(stickCodes(x, y), [])
  assert.deepEqual(stickCodes(-1.2, 0), ['KeyA'])
  assert.deepEqual(stickCodes(0, 1.1), ['KeyS'])
  assert.deepEqual(stickCodes(3, 4), ['KeyD', 'KeyS'])
})
