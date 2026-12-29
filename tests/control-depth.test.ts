import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Controls, stickCodes } from '../src/engine/control.ts'

test('Both seats move diagonally, jump and strike in the same input tick', () => {
  const controls = new Controls()
  for (const key of ['KeyD', 'KeyW', 'KeyL', 'KeyJ', 'ArrowLeft', 'ArrowDown', 'Numpad0', 'Numpad7'])
    controls.set(key, true)
  const expected = [new Set(['right', 'north', 'up', 'lp']), new Set(['left', 'south', 'up', 'lk'])]
  assert.deepEqual(controls.frame(), expected)
  assert.deepEqual(controls.frame(), expected)
  for (const key of ['KeyL', 'KeyJ', 'Numpad0', 'Numpad7']) controls.set(key, false)
  assert.deepEqual(controls.frame(), [new Set(['right', 'north']), new Set(['left', 'south'])])
  controls.set('ShiftLeft', true)
  controls.set('Period', true)
  assert.deepEqual(controls.frame(), [new Set(['right', 'north', 'run']), new Set(['left', 'south', 'down'])])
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
  for (const code of ['KeyA', 'KeyA', 'KeyL', 'KeyJ', 'KeyU', 'KeyK']) {
    c.set(code, true)
    c.set(code, false)
  }
  for (const keys of [['left', 'south', 'up', 'lp'], ['south', 'lk'], ['left', 'south', 'hp'], ['south']]) {
    assert.deepEqual(c.frame()[0], new Set(keys))
  }
  c.clear()
  c.set('KeyW', true)
  for (const code of ['Skill4', 'KeyJ', 'Skill1', 'Skill0', 'Skill3', 'KeyU', 'KeyI', 'KeyK']) {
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
  assert.deepEqual(stickCodes(-1.2, 0), ['KeyA', 'ShiftLeft'])
  assert.deepEqual(stickCodes(0, 1.1), ['KeyS', 'ShiftLeft'])
  assert.deepEqual(stickCodes(3, 4), ['KeyD', 'KeyS', 'ShiftLeft'])
})

test('Holding either Shift runs with both layouts and never queues stale steps during reversals', () => {
  for (const [left, right, seat] of [
    ['KeyA', 'KeyD', 0],
    ['ArrowLeft', 'ArrowRight', 1],
  ] as const) {
    const c = new Controls()
    c.set('ShiftLeft', true)
    c.set('ShiftRight', true)
    c.set(left, true)
    c.set(left, false)
    c.set(right, true)
    assert.equal(c.frame()[seat].has('left'), false)
    c.set('ShiftLeft', false)
    const frame = c.frame()
    assert(frame[0].has('run'))
    assert(frame[seat].has('right'))
    c.set(right, false)
    c.set(left, true)
    c.set(left, false)
    c.set(left, true)
    assert(c.frame()[seat].has('left'))
    c.set(left, false)
    c.set('ShiftRight', false)
    for (let i = 0; i < 3; i++) assert.deepEqual(c.frame(), [new Set(), new Set()])
  }
})

test('A complete sprint released between network samples leaves no queued movement', () => {
  const c = new Controls()
  c.set('KeyD', true)
  c.set('ShiftRight', true)
  c.set('KeyD', false)
  c.set('ArrowLeft', true)
  c.set('ArrowLeft', false)
  c.set('ShiftRight', false)
  assert.deepEqual(c.frame(), [new Set(), new Set()])
  c.set('ShiftRight', true)
  c.set('KeyA', true)
  c.set('ShiftRight', false)
  assert.deepEqual(c.frame(), [new Set(['left']), new Set()])
})

test('Standing and low guard are independent of travel and the attack queue', () => {
  for (const [first, second, action] of [
    ['Space', 'Comma', 'guard'],
    ['Space', 'Period', 'down'],
  ]) {
    const c = new Controls()
    if (action === 'down') c.set('KeyS', true)
    for (const code of [first, second, 'KeyJ', 'Numpad1']) c.set(code, true)
    assert.deepEqual(c.frame(), [new Set([action, 'lp']), new Set([action, 'lp'])])
    for (const code of [first, second, 'KeyS']) c.set(code, false)
    assert.deepEqual(c.frame(), [new Set(['lp']), new Set(['lp'])])
    c.clear()
    assert.deepEqual(c.frame(), [new Set(), new Set()])
  }
})

test('Outer stick band engages and releases run at separate thresholds in all eight directions', () => {
  for (let i = 0; i < 8; i++) {
    const x = Math.cos((i * Math.PI) / 4),
      y = Math.sin((i * Math.PI) / 4)
    let running = false
    for (const [distance, expected] of [
      [0.72, false],
      [0.86, true],
      [0.72, true],
      [0.66, false],
      [1.5, true],
      [0, false],
    ] as const) {
      running = stickCodes(x * distance, y * distance, running).includes('ShiftLeft')
      assert.equal(running, expected)
    }
  }
})
