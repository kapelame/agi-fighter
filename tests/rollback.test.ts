import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { finishFrames } from '../src/engine/finish.ts'
import { fighters } from '../src/data/fighters.ts'
import { checksum } from '../src/net/rules.ts'

function match(id: number, distance = 280) {
  const audio: string[] = []
  const battle = new Battle([id, 0], 'vs', 1, (cue) => audio.push(cue))
  battle.state = 'fight'
  const [p, q] = battle.players
  p.x = 640 - distance / 2
  q.x = 640 + distance / 2
  p.meter = q.meter = 100
  const step = (a = '', b = '') =>
    battle.step([new Set(a.split(' ').filter(Boolean)), new Set(b.split(' ').filter(Boolean))])
  return { battle, step, audio, p, q }
}

// Include effects, deferred jobs, private clocks, buffered buttons and Kimi's
// entire trace. Closures have different identities in independent battles,
// so compare their presence now and exercise their actual behavior below.
function world(b: Battle) {
  return JSON.stringify(b, (_key, value) => {
    if (value instanceof Set) return [...value]
    if (typeof value === 'function') return '<callback>'
    return value
  })
}

function compare(a: Battle, b: Battle, where: string) {
  const x = world(a),
    y = world(b)
  if (x === y) return
  let i = 0
  while (x[i] === y[i]) i++
  const context = (s: string) => s.slice(Math.max(0, i - 40), i + 85)
  assert.fail(where + ' diverged: ' + context(x) + ' vs ' + context(y))
}

function branch(id: number, key: string, distance: number, lead: number) {
  const predicted = match(id, distance),
    control = match(id, distance)
  const label = id + ' / ' + key
  for (const game of [predicted, control]) {
    if (id === 4 && key === 'summon') {
      game.step('lp')
      for (let i = 0; i < 42; i++) game.step()
      game.p.meter = 100
    }
    game.step(key)
    for (let i = 0; i < lead; i++) game.step()
    if (key === 'summon')
      assert.ok(
        game.battle.effects.some((e) => e.kind === 'assist'),
        label,
      )
    else assert.ok(game.p.started, label)
  }
  const restore = predicted.battle.checkpoint()
  const sources = predicted.battle.effects.slice()
  // Let every fixed-delay callback run, including rewind, grabs and the
  // outbound and return legs of the vacuum. The real defender will move.
  for (let t = 0; t < 152; t++) predicted.step(t === 31 ? 'hp' : '')
  restore()
  assert.ok(predicted.battle.players[0] === predicted.p, label)
  assert.ok(
    sources.every((e, i) => predicted.battle.effects[i] === e),
    label,
  )
  compare(predicted.battle, control.battle, label + ' restored')
  predicted.audio.length = control.audio.length = 0
  for (let t = 0; t < 175; t++) {
    const a = t === 38 ? 'lk' : t === 39 ? 'hp' : t === 82 ? 'lp' : ''
    const d = t < 25 ? 'right' : t === 30 ? 'up left' : t === 51 ? 'hk' : t === 74 ? 'a' : ''
    predicted.step(a, d)
    control.step(a, d)
    compare(predicted.battle, control.battle, label + ' frame ' + t)
  }
  assert.deepEqual(predicted.audio, control.audio, label)
}

const distance = [
  [410, 125],
  [120, 415],
  [355, 245],
  [350, 125],
  [125, 370],
  [475, 225],
  [130, 420],
  [130, 370],
  [125, 485],
  [210, 420],
  [420, 130],
  [290, 410],
  [370, 135],
]
for (const f of fighters) {
  test('Rewind all four specials and assist for ' + f.short, () => {
    for (const [index, skill] of f.specials.entries()) {
      branch(f.id, 'abcd'[index], distance[f.id][index] ?? 280, skill.startup)
    }
    branch(f.id, 'summon', f.id === 4 ? 130 : 290, 72)
  })
}

test('A slowed Kimi kick checks and restores its recording progress between beats', () => {
  const { battle, p, step } = match(4, 700)
  p.laugh = 120
  step('a')
  for (let t = 0; t < 20 && !p.recordedBeats; t++) step()
  assert.equal(p.recordedBeats, 1)
  const first = checksum(battle)
  p.recordedBeats = 0
  assert.notEqual(checksum(battle), first)
  p.recordedBeats = 1

  const restore = battle.checkpoint()
  const finish = () => {
    for (let t = 0; t < 40; t++) step()
    assert.equal(p.trace.flatMap((frame) => frame.events).length, 3)
    return checksum(battle)
  }
  const expected = finish()
  restore()
  assert.equal(p.recordedBeats, 1)
  assert.equal(checksum(battle), first)
  assert.equal(finish(), expected)
})

test('Rewind across a KO, the next round and the match result', () => {
  const predicted = match(0, 125),
    control = match(0, 125)
  for (const game of [predicted, control]) {
    game.q.hp = 1
    game.step('lp')
    game.step('lk')
    game.step('hp')
  }
  const restore = predicted.battle.checkpoint()
  for (let t = 0; t < finishFrames + 30; t++) predicted.step()
  assert.equal(predicted.battle.round, 2)
  assert.ok(predicted.battle.players[0] !== predicted.p)
  restore()
  compare(predicted.battle, control.battle, 'before KO')
  assert.ok(predicted.battle.players[1] === predicted.q)
  for (const game of [predicted, control]) game.battle.wins[0] = 1
  const beforeEnd = predicted.battle.checkpoint()
  for (let t = 0; t < finishFrames + 30; t++) predicted.step()
  assert.equal(predicted.battle.state, 'end')
  beforeEnd()
  for (let t = 0; t < 160; t++) {
    predicted.step('', 'guard')
    control.step('', 'guard')
    compare(predicted.battle, control.battle, 'block ' + t)
  }
  assert.equal(predicted.battle.state, 'fight')
  assert.equal(predicted.q.hp, 1)
})
