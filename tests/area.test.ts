import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, Player, partnerHP } from '../src/engine/battle.ts'
import { citations } from '../src/engine/zones.ts'
import { checksum } from '../src/net/rules.ts'

const blank = new Set<string>()
function citationsMatch(id: number, mirror = false) {
  const b = new Battle(mirror ? [id, 0] : [0, id], 'vs', 1)
  b.state = 'fight'
  const [p, q] = mirror ? [b.players[1], b.players[0]] : b.players
  p.meter = 100
  const step = (held = '', cast = false) => {
    const move = new Set(held.split(' ').filter(Boolean))
    const attack = cast ? new Set(['d']) : blank
    b.step(mirror ? [move, attack] : [attack, move])
  }
  step('', true)
  return { b, p, q, step }
}

test('Both seats and every fighter can walk clear of all three citations after the warning', () => {
  for (let id = 0; id < 9; id++) {
    for (const mirror of [false, true]) {
      for (const key of ['north', 'south', mirror ? 'left' : 'right']) {
        const { b, p, q, step } = citationsMatch(id, mirror)
        const original = [q.x, q.z]
        for (let i = 0; i < p.data.specials[3].startup; i++) step()
        const cue = b.effects.find((e) => e.kind === 'warning')!
        assert.deepEqual([cue.x, cue.z, cue.rx, cue.rz], [...original, citations.rx, citations.rz])
        for (let i = 0; i < 70; i++) {
          step(i < 24 ? key : '')
          const zone = b.effects.find((e) => e.kind === 'research')!
          assert.deepEqual([zone.x, zone.z], original)
        }
        assert.equal(q.hp, q.maxHp, q.data.short + ' ' + key)
        assert.equal(q.jam, 0)
        assert.equal(p.combo, 0)
      }
    }
  }
})

test('Research commits on press, can hit on re-entry, and preserves all three beats across rewind', () => {
  const { b, p, q, step } = citationsMatch(1)
  const startX = q.x
  const undo = b.checkpoint()
  for (let i = 0; i < 18; i++) step('run left')
  assert.equal(p.aim?.x, startX)
  for (let i = 18; i < p.data.specials[3].startup; i++) step()
  assert.equal(b.effects.find((e) => e.kind === 'research')?.x, startX)
  for (let i = 0; i < citations.first + 2; i++) step()
  assert.equal(q.hp, q.maxHp)
  for (let i = 0; i < 15; i++) step('run right')
  for (let i = 0; i < 50; i++) step()
  assert.ok(q.hp < q.maxHp && q.hp > q.maxHp - 165)
  undo()
  const checkpoint = b.checkpoint()
  const replay = () => {
    const beats: number[] = []
    for (let i = 0; i < p.data.specials[3].startup + 95; i++) {
      const hp = q.hp
      step()
      if (q.hp < hp) beats.push(b.effects.find((e) => e.kind === 'research')!.age)
    }
    assert.deepEqual(beats, [24, 44, 64])
    assert.equal(q.maxHp - q.hp, 165)
    return checksum(b)
  }
  const confirmed = replay()
  checkpoint()
  assert.equal(replay(), confirmed)
})

test('After taking the first page a defender can still walk out before the second lands', () => {
  for (let id = 0; id < 9; id++) {
    const { p, q, step } = citationsMatch(id)
    for (let i = 0; i <= p.data.specials[3].startup + citations.first && q.hp === q.maxHp; i++) step()
    assert.equal(q.maxHp - q.hp, 55)
    for (let i = 0; i < 60; i++) step('north')
    assert.equal(q.maxHp - q.hp, 55, q.data.short)
    assert.ok(!q.locked)
  }
})

test('A 2v2 crossing before release cannot move the circle to a different player', () => {
  const b = new Battle([0, 1], 'vs', 1, () => {}, [2, 3], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [p, enemy, , other] = b.roster
  p.meter = 100
  const aim = { x: enemy.x, z: enemy.z }
  b.step([new Set(['d']), blank, blank, blank])
  enemy.z = -75
  other.x = 610
  other.z = 42
  for (let i = 0; i < 42; i++) b.step([blank, blank, blank, blank])
  const marker = b.effects.find((e) => e.kind === 'research')!
  assert.deepEqual({ x: marker.x, z: marker.z }, aim)
  assert.equal(enemy.hp + other.hp, enemy.maxHp + other.maxHp)
  Object.assign(other, aim)
  for (let i = 0; i < 20; i++) b.step([blank, blank, blank, blank])
  assert.ok(other.hp < other.maxHp)
  assert.equal(enemy.hp, enemy.maxHp)
})

test('Offensive partners aim on windup. Only friendly boosts travel with their owner', () => {
  for (const id of [0, 2, 4, 5, 6, 8]) {
    const b = new Battle([id, 0], 'vs', 1)
    const [p, q] = b.players
    b.state = 'fight'
    const a = (p.ally = new Player(id, 0))
    Object.assign(a, { model: true, x: q.x - 180, partnerAge: 320, hp: partnerHP[id] })
    b.step([blank, blank])
    const cue = b.effects.find((e) => e.kind === 'partnerCast')!
    assert.equal(cue.rx, 100)
    const aim = [cue.x, cue.y, cue.z]
    for (let i = 0; i < 40; i++) {
      b.step([blank, new Set(['north'])])
      assert.deepEqual([cue.x, cue.y, cue.z], aim)
    }
    assert.equal(q.hp, q.maxHp)
    assert.equal(q.jam + q.mark + q.fracture + q.slow + q.root, 0)
  }
})

test('MiniMax shadows cannot hit from across the screen and a blink cannot jump lanes', () => {
  for (const id of [3, 6]) {
    const b = new Battle([id, 0], 'vs', 1)
    const [p, q] = b.players
    b.state = 'fight'
    if (id === 3) q.z = 75
    const oldX = q.x
    b.step([new Set(['a']), blank])
    for (let i = 0; i < 32; i++) b.step([blank, blank])
    assert.equal(q.hp, q.maxHp)
    assert.equal(q.x, oldX)
    assert.equal(p.z, 0)
    assert.ok(p.x < q.x)
  }
})

test('Six clean Sam heavy punches defeat Claude and remove the seal on the last hit', () => {
  const b = new Battle([0, 1], 'vs', 1)
  b.state = 'fight'
  const [p, q] = b.players
  const a = (q.ally = new Player(1, 1))
  a.model = true
  a.hp = a.maxHp
  assert.equal(a.hp, 420)
  assert.equal(q.hp, 2120)
  for (let i = 1; i <= 6; i++) {
    // Reset spacing and hold the dummy still to isolate damage from its automatic guard.
    Object.assign(a, { x: p.x + 115, z: p.z, vx: 0, stun: 120, guard: false })
    b.step([new Set(['hp']), blank])
    assert.ok(p.banned)
    const before = a.hp
    for (let j = 0; j < 22 && a.hp === before; j++) b.step([blank, blank])
    assert.equal(a.hp, Math.max(0, 420 - i * 73))
    assert.equal(p.banned, i < 6)
    if (i < 6) for (let j = 0; j < 50; j++) b.step([blank, blank])
  }
  assert.equal(q.hp, q.maxHp)
})
