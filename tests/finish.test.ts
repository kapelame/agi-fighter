import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fighters } from '../src/data/fighters.ts'
import { Battle } from '../src/engine/battle.ts'

function match(ids: [number, number] = [0, 0], mode: Battle['mode'] = 'vs', team = false) {
  const cues: string[] = []
  const play = (s: string) => {
    if (s === 'ko' || s.startsWith('finish')) cues.push(s)
  }
  const b = new Battle(ids, mode, 1, play, team ? [1, 2] : undefined, team ? 'rival' : undefined)
  b.state = 'fight'
  const [p, q] = b.players
  p.x = 350
  q.x = 470
  const step = (one = '', two = '') => b.step([new Set(one ? [one] : []), new Set(two ? [two] : [])])
  const wait = (frames: number) => {
    for (let i = 0; i < frames; i++) step()
  }
  return { b, p, q, step, wait, cues }
}

test('A lethal jab selects the winning fighter, independent of seat, without extending a round', () => {
  for (const { id } of fighters) {
    for (const side of [0, 1]) {
      const { b, step, wait, cues } = match(side ? [0, id] : [id, 0])
      const winner = b.players[side]
      b.players[1 - side].hp = 1
      step(side ? '' : 'lp', side ? 'lp' : '')
      wait(winner.data.basics.lp.startup)
      assert.equal(b.finisher, winner)
      assert.equal(b.age, 0)
      wait(124)
      assert.equal(b.state, 'ko')
      assert.equal(b.finisher, winner)
      step()
      assert.equal(b.state, 'intro')
      assert.equal(b.round, 2)
      assert.equal(b.finisher, undefined)
      assert.deepEqual(cues, ['finish' + id])
    }
  }
})

test('The deciding AI duel holds the correct winner through the last frame and result', () => {
  const { b, p, q, step, wait, cues } = match([0, 1], 'ai')
  b.wins[0] = 1
  q.hp = 1
  q.stun = 18
  step('lp')
  wait(p.data.basics.lp.startup)
  wait(124)
  assert.equal(b.state, 'ko')
  assert.equal(b.finisher, p)
  step()
  assert.equal(b.state, 'end')
  assert.equal(b.finisher, p)
  assert.deepEqual(cues, ['finish0'])
})

test('An autonomous partner scores its owner’s finish after a non-damaging summon', () => {
  const { b, p, q, step, cues } = match([3, 0])
  p.x = 155
  q.x = 1145
  q.hp = 1
  p.meter = 100
  step('summon')
  for (let i = 0; i < 480 && b.state !== 'ko'; i++) step()
  assert.equal(p.sequence, 0)
  assert.ok(p.ally && p.ally.sequence > 0)
  assert.equal(q.hp, 0)
  assert.equal(b.finisher, p)
  assert.deepEqual(cues, ['finish3'])
})

test('Chip damage and training hits stop at one HP without a finish', () => {
  const guard = match()
  guard.q.hp = 2
  guard.step('a', 'guard')
  for (let i = 0; i < 80; i++) guard.step('', 'guard')
  const lab = match([0, 1], 'training')
  lab.q.hp = 1
  lab.q.recovery = 30 // Keep the dummy from refilling during the jab's startup.
  lab.step('lp')
  lab.wait(8)
  assert.ok(lab.q.stun > 0)
  for (const { b, q, cues } of [guard, lab]) {
    assert.equal(q.hp, 1)
    assert.equal(b.state, 'fight')
    assert.equal(b.finisher, undefined)
    assert.deepEqual(cues, [])
  }
})

test('Double KO, timeout and squad elimination keep the original KO cue', () => {
  const draw = match()
  draw.p.hp = draw.q.hp = 1
  draw.step('lp', 'lp')
  draw.wait(10)
  assert.equal(draw.b.winner, -1)
  const timeout = match()
  timeout.q.hp = 1
  // Even a lethal hit on the last clock tick must keep the TIME UP presentation.
  const startup = timeout.p.data.basics.lp.startup
  timeout.wait(99 * 60 - startup - 1)
  timeout.step('lp')
  timeout.wait(startup)
  assert.equal(timeout.q.hp, 0)
  assert.equal(timeout.b.time, 0)
  assert.equal(timeout.b.winner, 0)
  const squad = match([0, 0], 'vs', true)
  squad.q.hp = squad.b.mates![1].hp = 0
  squad.step()
  assert.equal(squad.b.winner, 0)
  for (const { b, cues } of [draw, timeout, squad]) {
    assert.equal(b.state, 'ko')
    assert.equal(b.finisher, undefined)
    assert.deepEqual(cues, ['ko'])
  }
})
