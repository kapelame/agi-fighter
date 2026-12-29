import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fighters } from '../src/data/fighters.ts'
import { CPU } from '../src/engine/ai.ts'
import { Battle, Player, type Effect } from '../src/engine/battle.ts'

function setup(id = 0) {
  const battle = new Battle([id, 0], 'vs', 1)
  battle.state = 'fight'
  const [p, q] = battle.players
  p.x = 480
  q.x = 620
  p.z = q.z = 0
  p.meter = 0
  return { battle, p, q }
}

function wave(x: number, z: number): Effect {
  return { kind: 'wave', x, z, y: 475, vx: -17, dir: -1, age: 0, life: 70, owner: 1, projectile: true }
}

test('All CPU levels approach diagonally at range, then correct depth before attacking', () => {
  for (const level of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      const { p, q } = setup()
      q.x = p.x + side * 420
      p.z = side * 88
      q.z = -p.z
      const keys = new CPU(level, () => 0.75).act(p, q, [])
      assert.deepEqual(keys, new Set([side > 0 ? 'right' : 'left', side > 0 ? 'north' : 'south']))
    }
    for (const { id } of fighters) {
      const { p, q, battle } = setup(id)
      p.z = id % 2 === 0 ? -88 : 88
      q.z = -p.z
      const cpu = new CPU(level, () => 0.82)
      for (let t = 0; t < 95 && q.hp === q.data.hp; t++) {
        battle.step([cpu.act(p, q, battle.effects), new Set()])
        if (p.move) assert(Math.abs(q.z - p.z) <= 32)
      }
      assert(q.hp < q.data.hp, 'CPU ' + id + ' failed to reach target on difficulty ' + level)
    }
  }
})

test('Dodge toward open ground, stay clear until the wave passes, then line up again', () => {
  for (const edge of [-88, 88]) {
    const { battle, p, q } = setup()
    q.x = 1050
    p.z = q.z = edge
    const shot = wave(p.x + 442, edge)
    const cpu = new CPU(2, () => 0.25)
    const away = edge > 0 ? 'north' : 'south'
    const toward = edge > 0 ? 'south' : 'north'
    for (let t = 0; t < 26 && shot.x > p.x; t++) {
      const keys = cpu.act(p, q, [shot])
      if (t === 0) assert.deepEqual(keys, new Set([away]))
      assert(!keys.has(toward))
      battle.step([keys, new Set()])
      shot.x += shot.vx!
      if (shot.x - p.x < 105) assert(Math.abs(p.z - edge) > 34)
    }
    const distance = Math.abs(q.z - p.z)
    for (let t = 0; t < 8; t++) battle.step([cpu.act(p, q, []), new Set()])
    assert(Math.abs(q.z - p.z) < distance)
  }
})

test('An off-line wave is harmless. Late projectiles call for guarding instead of a doomed sidestep', () => {
  const { p, q } = setup()
  assert(new CPU(2, () => 0.25).act(p, q, [wave(p.x + 100, 45)]).has('lp'))
  assert.deepEqual(new CPU(2, () => 0.25).act(p, q, [wave(p.x + 100, 0)]), new Set(['guard']))
  const incoming = wave(p.x + 445, 0)
  const rookie = new CPU(0, () => 0.47).act(p, q, [incoming])
  const expert = new CPU(2, () => 0.47).act(p, q, [incoming])
  assert(!rookie.has('south') && !rookie.has('north'))
  assert(expert.has('south') || expert.has('north'))
})

test('An opponent leaving the lane breaks CPU followups and jump attacks', () => {
  const { p, q } = setup()
  q.z = 60
  p.move = 'lp'
  p.connected = true
  const cpu = new CPU(2, () => 0.16)
  assert.equal(cpu.act(p, q, []).size, 0)
  p.stopAttack()
  p.y -= 50
  p.vy = 6
  assert.equal(cpu.act(p, q, []).size, 0)
})

test('An active ally suppresses repeat summons without locking out ready skills', () => {
  const { p, q } = setup()
  const decide = () => new CPU(2, () => 0.18).act(p, q, [])
  p.meter = 100
  assert(decide().has('summon'))
  p.ally = new Player(p.id, p.index)
  p.cooldowns = [45, 45, 45, 0]
  assert(decide().has('d'))
  p.cooldowns[3] = 30
  assert(decide().has('lp'))
  p.ally.hp = 0
  p.ally.pose = 'ko'
  assert(!decide().has('summon'))
  p.ally = undefined
  assert(decide().has('summon'))
})

test('The CPU can clear a companion on its path, but will not punch one behind it', () => {
  const { p, q } = setup()
  const decide = () => new CPU(2, () => 0.48).act(p, q, [])
  q.x = p.x + 420
  q.z = 88
  q.ally = new Player(q.id, q.index)
  q.ally.x = p.x + 136
  q.ally.z = p.z
  assert(decide().has('lp'))
  q.ally.x = p.x - 128
  assert.deepEqual(decide(), new Set(['right', 'south']))
})

test('Only a dash in the target lane converts to a running launcher', () => {
  for (const lane of [0, 75]) {
    const { battle, p, q } = setup()
    q.x = p.x + 240
    q.z = lane
    p.dash = 4
    p.dashDir = p.dir
    const keys = new CPU(2, () => 0.25).act(p, q, [])
    battle.step([keys, new Set()])
    assert.equal(p.runningBlow, lane === 0)
    if (lane !== 0) assert(keys.has('south'))
  }
})

test('CPU uses directional attacks at range and chooses the opposite guard level without meter', () => {
  const { p, q } = setup()
  const decide = () => new CPU(2, () => 0.22).act(p, q, [])
  q.x = p.x + 306
  assert.deepEqual(decide(), new Set(['right', 'lk']))
  q.x = p.x + 140
  q.guard = true
  assert.deepEqual(decide(), new Set(['south', 'hk']))
  q.crouch = true
  assert.deepEqual(decide(), new Set(['south', 'hp']))
  q.guard = q.crouch = false
  q.dash = 3
  assert.deepEqual(decide(), new Set(['left', 'hp']))
  q.dash = 0
  p.banned = true
  p.meter = 100
  p.z = 10
  assert.deepEqual(decide(), new Set(['north', 'hp']))
})
