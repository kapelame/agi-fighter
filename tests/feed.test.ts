import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { checksum } from '../src/net/rules.ts'

function duel(distance: number, side = 0) {
  const b = new Battle(side ? [0, 9] : [9, 0], 'vs', 1)
  b.state = 'fight'
  const p = b.players[side], q = b.players[1 - side]
  p.meter = 100
  p.x = side ? 940 : 340
  q.x = p.x + (side ? -distance : distance)
  const step = (key = '', other = '') => {
    const keys = [new Set(key ? [key] : []), new Set(other ? [other] : [])]
    b.step(side ? keys.reverse() : keys)
  }
  const ticks = (n: number, other = '') => {
    const end = b.tick + n
    for (let i = 0; b.tick < end; i++) {
      assert(i < 4 * n + 150)
      step('', other)
    }
  }
  return { b, p, q, step, ticks }
}

test('Swipe launches in close, both OKR waves travel forward and can miss in either direction', () => {
  for (const side of [0, 1]) {
    const swipe = duel(200, side)
    swipe.step('a')
    swipe.ticks(13)
    assert.ok(swipe.q.hp < swipe.q.maxHp && swipe.q.y < 590)
    for (const dodge of [false, true]) {
      const { q, step, ticks } = duel(490, side)
      step('b')
      ticks(75, dodge ? 'north' : '')
      assert.equal(q.maxHp - q.hp, dodge ? 0 : 62 + 62)
    }
  }
})

test('Traffic boost speeds up movement and rewards normal hits for exactly three seconds', () => {
  const { p, b, step, ticks } = duel(120)
  p.meter = 60
  const speed = p.speed
  step('c')
  ticks(6)
  assert.equal(p.feedBoost, 180)
  assert.ok(p.speed > speed)
  const restore = b.checkpoint()
  ticks(20)
  const before = p.meter
  step('lp')
  ticks(12)
  assert.equal(p.meter - before, 18)
  restore()
  ticks(180)
  assert.equal(p.speed, speed)
  assert.equal(p.feedBoost, 0)
})

test('Seedance snapshots a lane on release. Sidestepping beats all three cuts, even on rollback', () => {
  for (const side of [0, 1]) {
    const { b, q, step, ticks } = duel(430, side)
    step('d')
    ticks(36)
    const spot = b.effects.find(e => e.kind === 'seedance')!
    assert.deepEqual([spot.x, spot.z], [q.x, q.z])
    const restore = b.checkpoint()
    ticks(52)
    assert.equal(q.maxHp - q.hp, 54 + 60 + 94)
    const hit = checksum(b)
    restore()
    const again = b.checkpoint()
    ticks(52, 'south')
    assert.equal(q.hp, q.maxHp)
    again()
    ticks(52)
    assert.equal(checksum(b), hit)
  }
})

test('Doubao exposes the shot for 30 ticks, checks the final position and stops if defeated', () => {
  for (const branch of ['hit', 'evade', 'defeat']) {
    const { b, p, q, step, ticks } = duel(480)
    step('summon')
    for (let i = 0; i < 72; i++) step()
    assert.equal(p.ally?.hp, 480)
    assert.ok(b.effects.some(e => e.kind === 'doubao'))
    if (branch === 'defeat') p.ally!.hp = 0
    ticks(29, branch === 'evade' ? 'north' : '')
    assert.equal(q.hp, q.maxHp)
    ticks(1)
    assert.equal(q.maxHp - q.hp, branch === 'hit' ? 68 : 0)
    if (branch === 'hit') assert.ok(q.slow > 0)
    ticks(60)
    assert.equal(q.maxHp - q.hp, branch === 'hit' ? 68 + 3 * 26 + 41 : 0)
    // One passive tick at frame 60, plus six grants while the helper lives.
    if (branch !== 'hit') assert.equal(p.meter, 1 + (branch === 'evade' ? 12 : 0))
  }
})
