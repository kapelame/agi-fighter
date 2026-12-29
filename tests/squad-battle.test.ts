import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { activePair } from '../src/ui/active-pair.ts'

function room(humans = [true, true, true, true]) {
  const cues: string[] = []
  const b = new Battle([0, 1], 'vs', 1, (cue) => cues.push(cue), [2, 3], 'rival', humans)
  b.state = 'fight'
  const step = (...keys: string[]) =>
    b.step([0, 1, 2, 3].map((seat) => new Set(keys[seat] ? [keys[seat]] : [])))
  return { b, step, cues }
}

test('Team seats steer individual fighters and see the correct personal abilities', () => {
  const { b, step } = room()
  const before = b.roster.map((p) => p.z)
  step('north', 'south', 'south', 'north')
  assert.deepEqual(b.roster.map((p, i) => Math.sign(p.z - before[i])), [-1, 1, 1, -1])
  for (const [seat, player] of b.roster.entries()) {
    assert.equal(player.pilot, seat)
    assert.equal(player.index, seat % 2)
    assert.equal(activePair(b, seat)[seat % 2], player)
  }
  step('lp', 'hp', 'lk', 'hk')
  assert.deepEqual(b.roster.map((p) => p.move), ['lp', 'hp', 'lk', 'hk'])
})

test('A human teammate can summon independently with text cues and game effects', () => {
  const { b, step, cues } = room()
  const redMate = b.roster[3]
  redMate.meter = 100
  step('', '', '', 'summon')
  assert.equal(b.caster, redMate)
  for (let i = 0; i < 72; i++) step()
  assert.equal(redMate.ally?.id, redMate.id)
  assert(b.roster.slice(0, 3).every((p) => !p.ally))
  assert(cues.includes('summon'))
  assert(cues.includes('caption:3:2:1'))
  assert(cues.includes('caption:12:0:1'))
  assert(!cues.some((cue) => cue.startsWith('voice:')))
})

test('All four human seats can be eliminated without taking over a living human teammate', () => {
  for (const seat of [0, 1, 2, 3]) {
    const { b, step } = room()
    const teammate = b.roster[seat ^ 2]
    b.roster[seat].hp = 0
    step()
    assert.equal(b.state, 'fight')
    assert.equal(b.roster[seat].pilot, undefined)
    assert.equal(teammate.pilot, seat ^ 2)
    assert.equal(activePair(b, seat)[seat % 2], teammate)
    step(...[0, 1, 2, 3].map((i) => (i === seat ? 'lp' : '')))
    assert.equal(teammate.move, null)
  }
})

test('Any human seat can inherit the CPU after KO, rewind, and regain its own fighter next round', () => {
  for (const seat of [0, 1, 2, 3]) {
    const humans = [true, true, true, true]
    humans[seat ^ 2] = false
    const { b, step } = room(humans)
    const initial = humans.map((human, i) => human ? i : undefined)
    humans.fill(false)
    const restore = b.checkpoint()
    for (let pass = 0; pass < 2; pass++) {
      assert.deepEqual(b.roster.map((p) => p.pilot), initial)
      const teammate = b.roster[seat ^ 2]
      b.roster[seat].hp = 0
      step()
      assert.equal(teammate.pilot, seat)
      assert.equal(activePair(b, seat)[seat % 2], teammate)
      teammate.hp = 0
      step()
      assert.equal(b.winner, 1 - (seat % 2))
      for (let t = 0; t < 125; t++) step()
      assert.equal(b.round, 2)
      assert.deepEqual(b.roster.map((p) => p.pilot), initial)
      if (!pass) restore()
    }
  }
})
