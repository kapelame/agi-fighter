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

test('A human teammate can summon independently with sound effects only', () => {
  const { b, step, cues } = room()
  const redMate = b.roster[3]
  redMate.meter = 100
  step('', '', '', 'summon')
  assert.equal(b.caster, redMate)
  for (let i = 0; i < 72; i++) step()
  assert.equal(redMate.meal, 90)
  assert(b.roster.slice(0, 3).every((p) => !p.assist && !p.meal))
  assert.equal(cues.filter((cue) => cue === 'summon').length, 1)
  assert(!cues.some((cue) => /^(voice|caption):/.test(cue)))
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

test('Corner pressure from two attackers breaks at 42 ticks and a counter keeps control immunity', () => {
  const b = new Battle([0, 1], 'vs', 1, () => {}, [8, 3], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [sam, defender, luo, teammate] = b.roster
  for (const [i, p] of b.roster.entries()) {
    p.x = [1098, 1218, 1098, 220][i]
    p.z = [-24, 0, 24, -76][i]
  }
  // Input frames include hitstop. Alternate heavy punches, counter with a jab,
  // then time the SU7 and funding shot to land on the same frame.
  let frame = 0
  function through(last: number) {
    for (; frame <= last; frame++) {
      const keys = [
        frame === 0 ? 'hp' : frame === 93 ? 'a' : '',
        frame === 66 ? 'lp' : '',
        frame === 30 ? 'hp' : frame === 89 ? 'b' : '',
        '',
      ]
      b.step(keys.map((key) => new Set(key ? [key] : [])))
    }
  }
  through(9)
  assert.equal(defender.lastAttacker, sam.pilot)
  through(64)
  assert.equal(defender.lastAttacker, luo.pilot)
  assert.deepEqual([defender.pressureAge, defender.controlGuard], [41, 0])
  through(65)
  assert.deepEqual([defender.locked, defender.controlGuard, defender.inv, teammate.controlGuard], [false, 90, 24, 0])
  through(66)
  assert.deepEqual([defender.move, defender.inv, defender.controlGuard], ['lp', 0, 89])
  through(71)
  assert.ok(sam.hp < sam.maxHp)
  through(103)
  const hp = defender.hp
  through(104)
  assert.equal(hp - defender.hp, luo.data.specials[1].damage + sam.data.specials[0].damage)
  assert.deepEqual([defender.locked, defender.controlGuard, defender.escapes], [false, 55, 1])
})
