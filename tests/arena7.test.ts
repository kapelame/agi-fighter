import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, type TeamMode } from '../src/engine/battle.ts'

function arena(team?: TeamMode, target = 0) {
  const b = new Battle([0, target], 'vs', 1, undefined, team ? [2, 3] : undefined, team)
  const [p, q] = b.players
  b.state = 'fight'
  const keys = (s: string) => new Set(s.split(' ').filter(Boolean))
  const step = (one = '', two = '') => b.step([keys(one), keys(two)])
  const wait = (n: number) => {
    for (let i = 0; i < n; i++) step()
  }
  return { b, p, q, step, wait }
}

test('A fallen captain hands control to the survivor. Only a team wipe ends the round', () => {
  for (const side of [0, 1]) {
    const { b, p, q, step, wait } = arena('rival')
    const captain = b.players[side],
      mate = b.mates![side]
    p.x = 580
    q.x = 700
    captain.hp = 1
    for (const m of b.mates!) m.meter = 0
    const jab = () => step(side ? 'lp' : '', side ? '' : 'lp')
    const restore = b.checkpoint()
    for (let pass = 0; pass < 2; pass++) {
      jab()
      wait(4)
      assert.equal(b.state, 'fight')
      assert(captain.fallen && captain.pilot === undefined)
      assert.equal(mate.pilot, side)
      assert(b.teamHealth(side) > 0 && b.teamHealth(side) < 1)
      wait(b.hitstop)
      const z = mate.z
      step(side ? '' : 'south', side ? 'south' : '')
      assert(mate.z > z)
      if (!pass) {
        restore()
        assert.equal(captain.pilot, side)
        assert(!captain.fallen && mate.pilot === undefined)
      }
    }
    wait(16)
    const opponent = b.players[1 - side]
    mate.x = opponent.x + (side ? 120 : -120)
    mate.z = opponent.z
    mate.hp = 1
    jab()
    wait(4)
    assert.equal(b.state, 'ko')
    assert.equal(b.winner, 1 - side)
    assert.equal(b.teamHealth(side), 0)
    wait(125)
    assert.equal(b.round, 2)
    assert.equal(b.wins[1 - side], 1)
    assert.deepEqual(
      b.roster.map((f) => f.pilot),
      [0, 1, undefined, undefined],
    )
    assert(b.roster.every((f) => !f.fallen && f.hp === f.maxHp))
  }
})

test('Co-op seats steer two allies separately and the second seat summons its own model', () => {
  const { b, p, step, wait } = arena('coop')
  const mate = b.mates![0]
  assert.deepEqual(
    b.roster.map((f) => f.pilot),
    [0, undefined, 1, undefined],
  )
  const start = [p.z, mate.z]
  step('north', 'south')
  assert(p.z < start[0] && mate.z > start[1])
  mate.meter = 100
  step('', 'summon')
  assert.equal(b.state, 'cutin')
  assert(b.caster === mate)
  wait(72)
  assert(mate.ally?.model && mate.ally.id === mate.id)
  assert.equal(p.ally, undefined)
  assert.equal(mate.meter, 0)
})

test('A co-op defeat does not steal the surviving human’s controls', () => {
  const { b, p, q, step } = arena('coop')
  const mate = b.mates![0]
  p.hp = 1
  q.x = p.x + 123
  q.meter = 0
  for (let i = 0; i < 90 && !p.fallen; i++) step()
  assert(p.fallen && mate.pilot === 1 && b.state === 'fight')
  const z = mate.z
  for (let i = 0; i < 12; i++) step('north', 'south')
  assert(mate.z > z)
})

test('Solo team rewind restores all three CPUs and ignores second-seat input', () => {
  const { b, wait, step } = arena('solo')
  wait(39)
  const restore = b.checkpoint()
  const run = (second: string) => {
    for (let t = 0; t < 260; t++) step(t % 31 === 0 ? 'lp' : 'right', second)
    return b.roster.map((f) => [f.hp, f.x, f.z, f.meter, f.sequence, f.move, f.pose, f.ally?.hp])
  }
  const expected = run('')
  assert(b.roster.slice(1).every((m) => m.sequence > 0))
  restore()
  assert.deepEqual(run('north hp'), expected)
})

test('Walking off-line clears a punch, a kick and an incoming shot in either direction', () => {
  for (const action of ['lp', 'hk', 'a'])
    for (const direction of ['', 'north', 'south']) {
      const { b, p, q, step } = arena()
      q.x = p.x + (action === 'a' ? 550 : 166)
      // A jab requires an earlier read than the slower roundhouse.
      if (action === 'lp') for (let i = 0; i < 6; i++) step('', direction)
      step(action, action === 'a' ? '' : direction)
      if (action === 'a') {
        for (let i = 0; i < 15 && !b.effects.some((e) => e.projectile); i++) step()
        assert(b.effects.some((e) => e.projectile && e.z === q.z))
      }
      for (let t = 0; t < 50; t++) step('', direction)
      assert.equal(q.hp < q.maxHp, !direction, action + ' ' + direction)
      if (direction) assert(q.grounded && !q.crouch && Math.abs(q.z) > 34)
    }
})

test('Forward dash into heavy punch adds reach and launches on the impact frame', () => {
  for (const running of [false, true]) {
    const { b, p, q, step, wait } = arena()
    if (running) {
      step('right')
      step()
      step('right')
    }
    q.x = p.x + 246
    step('hp')
    assert.equal(p.runningBlow, running)
    wait(p.data.basics.hp.startup)
    assert.equal(q.hp < q.maxHp, running)
    if (running) {
      assert(q.vy === -16 && b.hitstop > 0)
      wait(b.hitstop + 1)
      assert(!q.grounded)
    }
  }
})

test('Tenacity shortens armor break, slow and meter suppression, excluding hitstop', () => {
  for (const [action, status, ordinary, resilient] of [
    ['a', 'fracture', 90, 79],
    ['b', 'slow', 75, 66],
    ['d', 'jam', 90, 79],
  ] as const)
    for (const id of [0, 5]) {
      const { b, p, q, step, wait } = arena(undefined, id)
      p.meter = 100
      q.x = p.x + 129
      step(action)
      for (let i = 0; i < 80 && q.hp === q.maxHp; i++) step()
      const duration = id === 0 ? ordinary : resilient
      assert.equal(q[status], duration, action + ' vs ' + q.data.short)
      assert(b.hitstop > 0)
      if (status === 'slow') assert.equal(q.speed, q.data.speed * 0.75)
      wait(b.hitstop)
      assert.equal(q[status], duration)
      step()
      assert.equal(q[status], duration - 1)
    }
})
