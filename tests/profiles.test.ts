import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import {
  activeMode, comboLabel, defaults, defaultsFor, draftProfiles, keyAction, loadBindings, loadMode,
  rebind, saveProfiles, skillLabels,
} from '../src/engine/bindings.ts'

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
const initial = draftProfiles()
function useStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (id: string) => store.get(id) ?? null,
    setItem: (id: string, value: string) => store.set(id, value),
  } })
  return store
}
afterEach(() => {
  useStorage()
  saveProfiles(initial, 'combo')
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else Reflect.deleteProperty(globalThis, 'localStorage')
})

test('A v15 custom keyboard remains the default combo profile, isolated from new layouts', () => {
  const store = useStorage()
  const old = { ...defaults, summon: 'KeyX', guard: 'KeyF' }
  store.set('agi-fighter:keys:v1', JSON.stringify(old))
  assert.equal(loadMode(), 'combo')
  assert.deepEqual(loadBindings(), old)
  assert.equal(loadBindings('simple').summon, 'KeyO')
  assert.equal(loadBindings('arcade').guard, 'Space')
  store.set('agi-fighter:keys:mode', '__proto__')
  store.set('agi-fighter:keys:simple', JSON.stringify(old))
  assert.equal(loadMode(), 'combo')
  assert.deepEqual(loadBindings('simple'), defaultsFor('simple'))
  assert.deepEqual(loadBindings('combo'), old)
})

test('Editing several modes and restoring a single preset preserves all other bindings', () => {
  useStorage()
  const maps = draftProfiles()
  assert.equal(rebind(maps.simple, 'a', 'KeyJ'), 'lp')
  assert.equal(rebind(maps.combo, 'a', 'KeyF'), false)
  assert.equal(rebind(maps.combo, 'lp', 'KeyG'), true)
  assert.equal(rebind(maps.arcade, 'lp', 'KeyZ'), true)
  assert.equal(keyAction('KeyJ'), 'lp')
  assert.equal(saveProfiles(maps, 'simple'), true)
  assert.equal(activeMode, 'simple')
  assert.equal(loadMode(), 'simple')
  assert.equal(keyAction('KeyJ'), 'a')
  assert.deepEqual(skillLabels, ['J', 'I', 'Y', 'L', 'O'])
  maps.simple = defaultsFor('simple')
  assert.equal(keyAction('KeyJ'), 'a')
  assert.equal(saveProfiles(maps, 'arcade'), true)
  assert.equal(loadMode(), 'arcade')
  assert.deepEqual(loadBindings('simple'), defaultsFor('simple'))
  assert.equal(loadBindings('combo').lp, 'KeyG')
  assert.equal(loadBindings('arcade').lp, 'KeyZ')
  assert.equal(keyAction('KeyY'), undefined)
  assert.deepEqual(skillLabels, ['↓↘→+Z', '↓↘→+K', '↓↙←+U', '↓↙←+I', 'O'])
  assert.equal(comboLabel(maps.arcade, 0, 'arcade', -1), '↓↙←+Z')
  assert.equal(comboLabel(maps.arcade, 3, 'arcade', -1), '↓↘→+I')
  assert.equal(comboLabel(maps.combo, 0, 'combo'), 'G+K')
})

test('Invalid drafts never replace live bindings, and storage failure preserves session edits', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked') } })
  const maps = draftProfiles()
  rebind(maps.arcade, 'hp', 'KeyG')
  maps.simple.d = maps.simple.up
  assert.throws(() => saveProfiles(maps, 'arcade'))
  assert.equal(activeMode, 'combo')
  maps.simple = defaultsFor('simple')
  assert.equal(saveProfiles(maps, 'arcade'), false)
  assert.equal(activeMode, 'arcade')
  assert.equal(keyAction('KeyG'), 'hp')
  assert.equal(draftProfiles().arcade.hp, 'KeyG')
})

test('Phones start in simple mode, desktops use combo and explicit choices win on either', () => {
  const store = useStorage()
  assert.equal(loadMode(true), 'simple')
  assert.equal(loadMode(false), 'combo')
  store.set('agi-fighter:keys:mode', 'arcade')
  assert.equal(loadMode(true), 'arcade')
  assert.equal(loadMode(false), 'arcade')
  store.set('agi-fighter:keys:mode', 'combo')
  assert.equal(loadMode(true), 'combo')
})
