import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle } from '../src/engine/battle.ts'
import { checksum } from '../src/net/rules.ts'
import { SquadSync } from '../src/net/squad-sync.ts'

test('A divergence in any passive timer, counter or remembered hit changes the confirmed state', () => {
  const b = new Battle([0, 1], 'vs', 1, undefined, [2, 5], 'rival')
  const p = b.roster[3]
  const before = checksum(b)
  for (const key of [
    'passiveCooldown', 'passiveActive', 'passiveCount', 'passiveWindow',
    'passiveMemory', 'passiveTarget', 'passiveFlash', 'passiveSpent',
  ] as const) {
    const undo = b.checkpoint()
    if (key === 'passiveSpent') p[key] = true
    else p[key]++
    assert.notEqual(checksum(b), before, key)
    undo()
    assert.equal(checksum(b), before, key)
  }
})

test('Late perfect guard restores both passives and each bonus can be spent only once, on either side', () => {
  for (const side of [0, 1]) {
    const b = new Battle(side ? [1, 2] : [2, 1], 'vs', 1)
    b.state = 'fight'
    const p = b.players[side]
    const q = b.players[1 - side]
    b.players[0].x = 560
    b.players[1].x = 700
    const punch = (guard: boolean) => {
      for (let i = 0; i < 34; i++) {
        const inputs = [new Set(i ? [] : ['lp']), new Set(guard ? ['guard'] : [])]
        b.step(side ? inputs.reverse() : inputs)
      }
    }
    const start = b.checkpoint()
    punch(false)
    const plainDamage = q.maxHp - q.hp
    assert.ok(plainDamage > 0)
    assert.equal(p.passiveActive + q.passiveActive, 0)
    start()
    punch(true)
    assert.equal(q.hp, q.maxHp)
    assert.ok(p.passiveActive > 0 && q.passiveActive > 0)
    const ready = checksum(b)
    const replay = b.checkpoint()
    punch(false)
    assert.equal(p.passiveActive + q.passiveActive, 0)
    const spent = checksum(b)
    replay()
    assert.equal(checksum(b), ready)
    punch(false)
    assert.equal(checksum(b), spent)
    const hp = q.hp
    punch(false)
    assert.equal(hp - q.hp, plainDamage)
  }
})

test('A corrected 2v2 attacker is a different source for Tang even with identical fighter and button', () => {
  const b = new Battle([0, 5], 'vs', 1, undefined, [0, 7], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [left, tang, right, other] = b.roster
  left.x = 500
  tang.x = 640
  right.x = 780
  other.x = 1100
  left.z = tang.z = right.z = 0
  function jab(seat: number) {
    const hp = tang.hp
    for (let t = 0; t < 30; t++) b.step(b.roster.map((_, i) => new Set(!t && i === seat ? ['lp'] : [])))
    return hp - tang.hp
  }
  const base = jab(0)
  assert.ok(base > 0)
  const undo = b.checkpoint()
  assert.equal(jab(0), Math.round(base * 0.65))
  undo()
  assert.equal(jab(2), base)
  assert.equal(jab(2), Math.round(base * 0.65))
})

test('Four peers undo a predicted funding bonus without losing the other Sam’s bonus', () => {
  const ids = [0, 0, 0, 0]
  const out: string[] = []
  const peers = ids.map((_, seat) => new SquadSync(
    { seat, game: 1, stage: 0, ids, humans: ids.map(() => true) },
    {
      send: (packet) => { out[seat] = packet },
      error: (reason) => assert.fail(reason),
      play() {},
      done() {},
      run(b) {
        b.state = 'fight'
        for (const p of b.roster) {
          p.x = p.index ? 700 : 560
          p.hp = 710
          p.cooldowns.fill(200)
        }
      },
    },
  ))
  for (let t = 0; t < 96; t++) {
    for (const c of peers) {
      const keys = c.seat === 1 && t < 15 ? ['guard'] : c.seat % 2 === 0 && !t ? ['lp'] : []
      c.step(() => [new Set(keys), new Set()])
    }
    // Local attack predicts a hit. Only the front defender actually blocked.
    if (t === 10) assert.equal(peers[0].battle.roster[1].passiveSpent, true)
    if (t >= 14) for (const c of peers) out.forEach((packet, seat) => c.receive(seat, packet))
  }
  for (const c of peers) {
    const [, front, , back] = c.battle.roster
    assert.equal(front.hp, 710)
    assert.equal(front.passiveSpent, false)
    assert.ok(front.cooldowns.every((n) => n > 0))
    assert.equal(back.passiveSpent, true)
    assert.equal(back.hp, 710 - 42 + 120)
    assert.ok(back.cooldowns.every((n) => n === 0))
    // Starting meter + light hit + a single funding payout + one second of regen.
    assert.equal(back.meter, 25 + 6 * back.data.gain + 30 + 1)
    assert.ok(c.played >= 90)
    assert.equal(checksum(c.battle), checksum(peers[0].battle))
  }
})
