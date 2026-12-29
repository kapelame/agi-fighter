import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fighters } from '../src/data/fighters.ts'
import { actions, dialogue } from '../src/data/finishers.ts'
import { Battle } from '../src/engine/battle.ts'
import { finishAction, finishFrames, finishImpact, finishStamp } from '../src/engine/finish.ts'

test('Each duo has distinct lines and a playable follow-up landing on the impact cue', () => {
  assert.equal(actions.length, fighters.length)
  assert.equal(new Set(actions.map((a) => a.call)).size, fighters.length)
  assert.equal(new Set(actions.map((a) => a.reply)).size, fighters.length)
  assert.equal(new Set(actions.map((a) => a.keys.map((k) => k[1]).join())).size, fighters.length)
  for (const { call, reply, keys } of actions) {
    assert.ok(call && reply)
    assert.equal(keys[0][0], 0)
    assert(keys.some(([t]) => t + finishAction === finishImpact))
    assert(keys.at(-1)![0] + finishAction < finishStamp)
    for (const [i, [t, pose]] of keys.entries()) {
      if (i) assert.ok(t > keys[i - 1][0])
      if (typeof pose === 'number') assert.ok(Number.isInteger(pose) && pose >= 0 && pose < 12)
    }
  }
  assert.notEqual(dialogue(4, 5).call, dialogue(4, 0).call)
  assert.notEqual(dialogue(5, 4).reply, dialogue(5, 0).reply)
})

test('Doubao swipes up at impact and has a separate exchange against Yuanbao', () => {
  const move = actions[9]
  assert.ok(move)
  assert.match(move.reply, /下一条/)
  assert.notEqual(dialogue(9, 7).reply, move.reply)
  const contact = move.keys.findIndex(([t]) => t === finishImpact - finishAction)
  assert.ok(contact > 0)
  assert.ok(move.keys[contact][3] > move.keys[contact - 1][3])
})

test('Ani launches, Jolly throws and G1 lands its second kick on the shared impact cue', () => {
  const hit = finishImpact - finishAction
  for (const [id, rival, pose] of [[10, 1, 7], [11, 0, 'cast'], [12, 8, 9]] as const) {
    const move = actions[id]
    assert.ok(move)
    assert.notEqual(dialogue(id, rival).reply, move.reply)
    const key = move.keys.find(([t]) => t === hit)!
    assert.equal(key[1], pose)
    if (id === 10 || id === 12) assert.ok(key[3] > 0)
    assert.equal(move.keys.at(-1)![1], 'win')
    assert.equal(move.keys.at(-1)![3], 0)
  }
  // Count kick sequences, not individual keyframes on the same extension.
  const kicks = actions[12].keys.filter(([, pose], i, keys) => pose === 9 && keys[i - 1]?.[1] !== 9)
  assert.equal(kicks.length, 2)
  assert.equal(kicks[0][3], 0)
  assert.ok(kicks[1][2] > kicks[0][2])
  assert.ok(kicks[1][0] < hit)
})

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

test('A lethal jab plays the winner’s five-second finish exactly once from either seat', () => {
  assert.equal(finishFrames, 300)
  for (const { id } of fighters) {
    for (const side of [0, 1]) {
      const { b, step, wait, cues } = match(side ? [0, id] : [id, 0])
      const winner = b.players[side]
      b.players[1 - side].hp = 1
      step(side ? '' : 'lp', side ? 'lp' : '')
      wait(winner.data.basics.lp.startup)
      assert.equal(b.finisher, winner)
      assert.equal(b.age, 0)
      wait(finishFrames - 1)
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

test('The KO holds contact, slows knockback, freezes the launch, then resumes without changing the result', () => {
  const { b, p, q, step, wait, cues } = match([0, 1])
  q.hp = 1
  step('lp')
  wait(p.data.basics.lp.startup)
  assert.equal(b.state, 'ko')
  const { tick, time } = b
  const { hp, phase } = p
  assert.equal(p.pose, p.data.basics.lp.pose)
  const ground = q.y
  const motion = () => [b.tick, p.x, p.y, q.frame, q.x, q.y, q.vx, q.vy, ...b.effects.map((e) => e.age)]
  for (let age = 1; age < finishFrames; age++) {
    const before = motion()
    step('lp', 'up')
    assert.equal(b.age, age)
    if (age <= 77) assert.deepEqual([p.pose, p.move, p.phase], [p.data.basics.lp.pose, 'lp', phase])
    else assert.deepEqual([p.pose, p.move], ['win', null])
    const launch = age >= 12 && age <= 77 && (age - 12) % 5 === 0
    const fall = age >= 165 && age <= 200 && (age - 165) % 2 === 0
    if (launch || fall || age > 200) assert.equal(b.tick, before[0] + 1, 'advance at ' + age)
    else assert.deepEqual(motion(), before, 'hold at ' + age)
    if (age === 12 || age === 164) assert(q.y < ground)
    if (age === 164) assert.equal(b.tick - tick, 14)
    if (age === 200) assert.equal(b.tick - tick, 32)
    assert.deepEqual([b.time, p.hp, q.hp, b.winner, ...b.wins], [time, hp, 0, 0, 1, 0])
  }
  assert.equal(q.y, ground)
  assert.deepEqual(cues, ['finish0'])
})

test('The deciding AI duel holds the correct winner through the last frame and result', () => {
  const { b, p, q, step, wait, cues } = match([0, 1], 'ai')
  b.wins[0] = 1
  q.hp = 1
  q.stun = 18
  step('lp')
  wait(p.data.basics.lp.startup)
  wait(finishFrames - 1)
  assert.equal(b.state, 'ko')
  assert.equal(b.finisher, p)
  step()
  assert.equal(b.state, 'end')
  wait(60)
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

test('Double KO, timeout and squad elimination keep the original 125-frame KO and cue', () => {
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
  for (const { b, cues, wait, step } of [draw, timeout, squad]) {
    assert.equal(b.state, 'ko')
    assert.equal(b.finisher, undefined)
    wait(124 - b.age)
    assert.equal(b.state, 'ko')
    step()
    assert.equal(b.state, 'intro')
    assert.equal(b.round, 2)
    assert.deepEqual(cues, ['ko'])
  }
})
