import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { Controls } from '../src/engine/control.ts'
import {
  actionLabels, bindingIds, defaults, keyAction, keyMap, loadBindings, rebind,
  saveBindings, skillLabels,
} from '../src/engine/bindings.ts'
import { mask } from '../src/net/rules.ts'

const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
function storage(value: unknown) {
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true })
}
afterEach(() => {
  storage(null)
  saveBindings(defaults)
  if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
  else Reflect.deleteProperty(globalThis, 'localStorage')
})

function sample(...codes: string[]) {
  const controls = new Controls()
  for (const code of codes) controls.set(code, true)
  const [a, b] = controls.frame()
  return new Set([...a, ...b])
}

test('Conflicts swap in the draft without affecting the match until save', () => {
  const draft = { ...keyMap }
  assert.equal(rebind(draft, 'lp', 'KeyK'), 'hp')
  assert.equal(draft.hp, 'KeyJ')
  assert.equal(rebind(draft, 'summon', 'KeyF'), true)
  assert.equal(keyAction('KeyK'), 'hp')
  assert.equal(keyAction('KeyF'), undefined)
  assert.equal(new Set(Object.values(draft)).size, bindingIds.length)
  let value = ''
  storage({ setItem: (_: string, v: string) => { value = v }, getItem: () => value })
  assert.ok(saveBindings(draft))
  assert.deepEqual(loadBindings(), draft)
  assert.deepEqual(actionLabels, ['K', 'J', 'U', 'I', 'L'])
  assert.deepEqual(skillLabels, ['K+J', 'U+I', 'K+I', 'J+U', 'F'])
  assert.deepEqual(sample('KeyK', 'KeyI'), new Set(['c']))
  assert.deepEqual(sample('KeyJ', 'KeyU'), new Set(['d']))
  assert.deepEqual(sample('KeyF'), new Set(['summon']))
  const c = new Controls()
  c.set('KeyK', true)
  c.set('KeyK', false)
  assert.deepEqual(c.frame()[0], new Set(['lp']))
  assert.deepEqual(sample('KeyO'), new Set())
})

test('Reserved keys, damaged preferences and blocked storage do not break combat', () => {
  const draft = { ...keyMap }
  for (const bad of ['Escape', 'Enter', 'MetaLeft', 'Tab', 'F5', 'Unidentified', 'toString'])
    assert.equal(rebind(draft, 'guard', bad), false)
  assert.deepEqual(draft, defaults)
  for (const data of ['{', 'null', '{}', JSON.stringify({ ...defaults, lk: 'KeyJ' }),
    JSON.stringify({ ...defaults, run: 'Space' }), JSON.stringify({ ...defaults, hp: 'Enter' })]) {
    storage({ getItem: () => data })
    assert.deepEqual(loadBindings(), defaults)
  }
  storage(null)
  rebind(draft, 'guard', 'KeyG')
  assert.equal(saveBindings(draft), false)
  assert.deepEqual(sample('KeyG', 'KeyS'), new Set(['down']))
  assert.deepEqual(sample('Space'), new Set())
  assert.throws(() => saveBindings({ ...draft, guard: 'KeyJ' }))
  assert.equal(keyMap.guard, 'KeyG')
})

test('A configured key overrides its old alternate action, leaving the other layout available', () => {
  const draft = { ...keyMap }
  rebind(draft, 'south', 'ArrowLeft')
  rebind(draft, 'guard', 'Digit2')
  rebind(draft, 'summon', 'Numpad1')
  rebind(draft, 'moves', 'Slash')
  storage(null)
  saveBindings(draft)
  assert.deepEqual(sample('ArrowLeft', 'Digit2'), new Set(['down']))
  assert.deepEqual(sample('KeyS', 'Space', 'KeyO'), new Set())
  assert.deepEqual(sample('Numpad1'), new Set(['summon']))
  assert.deepEqual(sample('Digit1', 'Digit8'), new Set(['c']))
  assert.deepEqual(sample('Numpad2', 'Numpad7'), new Set(['d']))
  assert.equal(keyAction('Slash'), 'moves')
  assert.equal(keyAction('KeyC'), undefined)
})

test('Both Shift keys follow the same binding and release independently', () => {
  const draft = { ...keyMap }
  assert.equal(rebind(draft, 'guard', 'ShiftRight'), 'run')
  storage(null)
  saveBindings(draft)
  assert.equal(keyAction('ShiftRight'), 'guard')
  assert.equal(keyAction('ShiftLeft'), 'guard')
  const c = new Controls()
  c.set('ShiftRight', true)
  c.set('ShiftLeft', true)
  c.set('ShiftLeft', false)
  assert.deepEqual(c.frame()[0], new Set(['guard']))
  c.set('ShiftRight', false)
  assert.equal(c.frame()[0].size, 0)
  assert.deepEqual(sample('Space', 'KeyD'), new Set(['run', 'right']))
})

test('Rebinding the four normal attacks updates all skill labels and preserves network input', () => {
  const normal = ['JK', 'UI', 'JI', 'KU']
  const masks = normal.map(([a, b]) => mask(sample('Key' + a, 'Key' + b)))
  const draft = { ...keyMap }
  rebind(draft, 'lp', 'KeyG')
  rebind(draft, 'hp', 'KeyF')
  rebind(draft, 'lk', 'KeyN')
  rebind(draft, 'hk', 'KeyM')
  rebind(draft, 'up', 'Space')
  rebind(draft, 'summon', 'KeyZ')
  storage(null)
  saveBindings(draft)
  assert.deepEqual(actionLabels, ['G', 'F', 'N', 'M', '空格'])
  assert.deepEqual(skillLabels, ['G+F', 'N+M', 'G+M', 'F+N', 'Z'])
  for (const [i, [a, b]] of ['GF', 'NM', 'GM', 'FN'].entries()) {
    assert.equal(mask(sample('Key' + a, 'Key' + b)), masks[i])
    assert.equal(mask(sample('Key' + b, 'Key' + a)), masks[i])
    assert.equal(mask(sample('Skill' + i)), masks[i])
    assert.deepEqual(sample('Key' + normal[i][0], 'Key' + normal[i][1]), new Set())
    const preview = new Controls()
    assert.equal(preview.shortcut('Key' + b), -1)
    preview.set('Key' + b, false)
    assert.equal(preview.shortcut('Key' + a), -1)
    assert.equal(preview.shortcut('Key' + b), i)
  }
  assert.equal(new Controls().shortcut('KeyZ'), 4)
  assert.equal(new Controls().shortcut('Digit4'), -1)
  assert.deepEqual(sample('Space'), new Set(['up']))
  assert.deepEqual(sample('KeyL'), new Set(['guard']))
  assert.deepEqual(sample('KeyZ'), new Set(['summon']))
  assert.deepEqual(sample('KeyO'), new Set())
})

test('Every configured action is reachable and skill keys cannot be bound individually', () => {
  assert.equal(defaults.summon, 'KeyO')
  assert.equal(defaults.up, 'KeyL')
  for (const name of ['modifier', 'a', 'b', 'c', 'd']) assert.ok(!Object.hasOwn(defaults, name))
  const draft = { ...keyMap }
  assert.equal(rebind(draft, 'summon', 'KeyL'), 'up')
  storage(null)
  saveBindings(draft)
  for (const id of bindingIds) assert.equal(keyAction(draft[id]), id)
  assert.deepEqual(sample('KeyO'), new Set(['up']))
  assert.deepEqual(sample('KeyL'), new Set(['summon']))
  for (const pair of [['KeyL', 'KeyO'], ['KeyO', 'KeyL']])
    assert.deepEqual(sample(...pair), new Set(['summon']))
})
