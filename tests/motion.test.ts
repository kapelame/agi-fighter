import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { Battle } from '../src/engine/battle.ts'
import { defaultsFor, rebind, saveBindings } from '../src/engine/bindings.ts'
import { Controls } from '../src/engine/control.ts'
import { decode, mask } from '../src/net/rules.ts'

const mode = (id: 'combo' | 'simple' | 'arcade') => saveBindings(defaultsFor(id), id)
afterEach(() => { mode('combo') })

function frame(c: Controls) {
  const [primary, secondary] = c.frame()
  return new Set([...primary, ...secondary])
}

function roll(c: Controls, side: string, down = 'KeyS') {
  c.set(down, true)
  c.set(side, true)
  c.set(down, false)
}

test('Simple mode restores immediate single buttons, original guards and alternate skill digits', () => {
  mode('simple')
  const c = new Controls()
  const buttons = {
    KeyJ: 'lp', KeyK: 'hp', KeyN: 'lk', KeyM: 'hk', KeyQ: 'guard', KeyE: 'down',
    Space: 'up', KeyU: 'a', KeyI: 'b', KeyY: 'c', KeyL: 'd', KeyO: 'summon',
  }
  for (const [code, key] of Object.entries(buttons)) {
    c.set(code, true)
    assert.deepEqual(frame(c), new Set([key]))
    c.set(code, false)
    assert.equal(frame(c).size, 0)
    assert.equal(c.shortcut(code), ['a', 'b', 'c', 'd', 'summon'].indexOf(key))
  }
  for (const prefix of ['Digit', 'Numpad'])
    for (const [i, digit] of [...'4539'].entries()) {
      c.set(prefix + digit, true)
      c.set(prefix + digit, false)
      assert.deepEqual(frame(c), new Set(['abcd'[i]]))
      assert.equal(c.shortcut(prefix + digit), i)
    }
  c.set('Space', true)
  c.set('KeyO', true)
  assert.deepEqual(frame(c), new Set(['summon']))
  c.set('KeyO', false)
  assert.equal(frame(c).size, 0)
})

test('Simple mode remaps individual skills and overrides alternate keys', () => {
  const map = defaultsFor('simple')
  assert.equal(rebind(map, 'd', 'KeyF'), true)
  assert.equal(rebind(map, 'down', 'Digit4'), true)
  saveBindings(map, 'simple')
  const c = new Controls()
  for (const code of ['KeyL', 'KeyE', 'KeyF', 'Digit4']) c.set(code, true)
  assert.deepEqual(frame(c), new Set(['d', 'down']))
  assert.equal(c.shortcut('KeyF'), 3)
  assert.equal(c.shortcut('Digit4'), -1)
})

test('Only combo mode buffers normal attacks to form paired skills', () => {
  const c = new Controls()
  for (const scheme of ['simple', 'arcade', 'combo'] as const) {
    mode(scheme)
    c.set('KeyJ', true)
    c.set('KeyK', true)
    c.set('KeyJ', false)
    c.set('KeyK', false)
    if (scheme === 'combo') assert.deepEqual(frame(c), new Set(['a']))
    else {
      assert.deepEqual(frame(c), new Set(['lp']))
      assert.deepEqual(frame(c), new Set(['hp']))
    }
    assert.equal(frame(c).size, 0)
    c.clear()
  }
})

test('Arcade quarter circles mirror with facing and translate to existing network actions', () => {
  mode('arcade')
  for (const facing of [1, -1])
    for (const prefix of ['Key', 'Digit', 'Numpad'])
      for (let i = 0; i < 4; i++) {
        const c = new Controls()
        const right = (i < 2) === (facing === 1)
        const axis = prefix === 'Key' ? right ? 'KeyD' : 'KeyA' : right ? 'ArrowRight' : 'ArrowLeft'
        const strike = prefix + (prefix === 'Key' ? 'JKUI' : '1278')[i]
        assert.equal(c.shortcut(strike), i)
        roll(c, axis, prefix === 'Key' ? 'KeyS' : 'ArrowDown')
        c.set(axis, false)
        c.set(strike, true, facing)
        c.set(strike, false)
        const action = frame(c)
        assert.deepEqual(action, new Set(['abcd'[i]]))
        assert.deepEqual(decode(mask(action)), action)
        assert.equal(frame(c).size, 0)
        c.set(strike, true, facing)
        assert.deepEqual(frame(c), new Set([['lp', 'hp', 'lk', 'hk'][i]]))
      }
})

test('Arcade buttons and movements follow the mapping, even across separate input frames', () => {
  const map = defaultsFor('arcade')
  rebind(map, 'south', 'KeyX')
  rebind(map, 'right', 'KeyZ')
  rebind(map, 'lp', 'KeyG')
  saveBindings(map, 'arcade')
  const c = new Controls()
  c.set('KeyX', true)
  assert.deepEqual(frame(c), new Set(['south']))
  c.set('KeyZ', true)
  assert.deepEqual(frame(c), new Set(['south', 'right']))
  c.set('KeyX', false)
  assert.deepEqual(frame(c), new Set(['right']))
  c.set('KeyG', true)
  assert.deepEqual(frame(c), new Set(['right', 'a']))
  c.set('KeyZ', false)
  assert.deepEqual(frame(c), new Set(['a']))
  c.set('KeyG', false)
  assert.equal(frame(c).size, 0)
  assert.equal(c.shortcut('KeyJ'), -1)
  assert.equal(c.shortcut('KeyG'), 0)
  assert.equal(c.shortcut('KeyO'), 4)
})

test('Arcade requires the diagonal, matching side, no interleaved actions and one use per roll', () => {
  mode('arcade')
  for (const input of [
    ['KeyS', '-KeyS', 'KeyD'], ['KeyD', 'KeyS', '-KeyS'], ['KeyS', 'KeyD'],
    ['KeyS', 'KeyA', '-KeyS'], ['KeyS', 'KeyD', 'KeyA', '-KeyA', '-KeyS'],
    ['KeyS', 'KeyD', '-KeyS', 'KeyU', '-KeyU'],
    ...['Space', 'KeyL', 'KeyO', 'ShiftLeft', 'KeyW', 'Period'].map((key) =>
      ['KeyS', 'KeyD', '-KeyS', key, '-' + key]),
  ]) {
    const c = new Controls()
    for (const edge of input) {
      c.set(edge.replace(/^-/, ''), !edge.startsWith('-'))
      frame(c)
    }
    c.set('KeyJ', true)
    assert.ok(frame(c).has('lp'), input.join(' '))
  }
  const c = new Controls()
  roll(c, 'KeyD')
  c.clear()
  c.set('KeyJ', true)
  assert.deepEqual(frame(c), new Set(['lp']))
})

test('Arcade rejects stale motion and late strikes without delaying ordinary punches', (t) => {
  mode('arcade')
  let now = 0
  t.mock.method(performance, 'now', () => now)
  for (const [duration, delay, action] of [[220, 180, 'a'], [221, 180, 'lp'], [60, 181, 'lp']] as const) {
    const c = new Controls()
    c.set('KeyS', true)
    c.set('KeyD', true)
    now += duration
    c.set('KeyS', false)
    now += delay
    c.set('KeyJ', true)
    assert.ok(frame(c).has(action))
  }
})

test('Simple and arcade charge MoE until the attack key is released, with no trailing attack', () => {
  for (const scheme of ['arcade', 'simple'] as const) {
    mode(scheme)
    const c = new Controls()
    const b = new Battle([3, 0], 'vs', 1)
    b.state = 'fight'
    const [p, q] = b.players
    p.x = 568
    q.x = 712
    p.meter = 100
    if (scheme === 'arcade') roll(c, 'KeyD')
    const attack = scheme === 'arcade' ? 'KeyK' : 'KeyI'
    c.set(attack, true)
    c.set('KeyD', false)
    for (let i = 0; i < 120; i++) {
      if (i === 31) c.set(attack, false)
      const action = frame(c)
      if (i > 0) assert.deepEqual(action, new Set(i < 31 ? ['b'] : []))
      b.step([action, new Set()])
    }
    assert.equal(q.maxHp - q.hp, 185)
    assert.equal(p.sequence, 1)
  }
})
