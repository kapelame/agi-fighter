import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { fighters, type Normal } from '../src/data/fighters.ts'

function trial(
  id: number,
  distance: number,
  side: 0 | 1 = 0,
  dir: 1 | -1 = 1,
  mode: 'vs' | 'training' = 'vs',
) {
  const b = new Battle(side ? [0, id] : [id, 0], mode, 1)
  b.state = 'fight'
  const p = b.players[side],
    q = b.players[1 - side]
  p.x = 640 - (dir * distance) / 2
  q.x = 640 + (dir * distance) / 2
  const step = (key = '', other = '') => {
    const a = new Set(key.split(' ').filter(Boolean)),
      d = new Set(other.split(' ').filter(Boolean))
    b.step(side ? [d, a] : [a, d])
  }
  return { b, p, q, step }
}

test('All ground normals hit at the new edge, miss one pixel beyond it, and work facing either way', () => {
  const edges = [
    [193, 207, 218, 242],
    [194, 213, 213, 249],
    [190, 209, 212, 244],
    [189, 226, 219, 243],
    [183, 202, 213, 261],
    [195, 214, 196, 250],
    [189, 208, 233, 243],
    [188, 207, 243, 242],
    [180, 199, 240, 264],
    [209, 228, 239, 263],
    [186, 205, 236, 241],
    [203, 222, 256, 258],
    [190, 209, 220, 265],
  ]
  assert.equal(edges.length, fighters.length)
  const keys: Normal[] = ['lp', 'lk', 'hp', 'hk']
  for (const f of fighters)
    for (const [i, k] of keys.entries()) {
      const m = f.basics[k]
      for (const [side, dir] of [
        [0, 1],
        [1, -1],
        [1, 1],
        [0, -1],
      ] as const)
        for (const extra of [0, 1]) {
          const { p, q, step } = trial(f.id, edges[f.id][i] + extra, side, dir)
          step(k)
          assert.equal(p.moveAge, 0)
          for (let frame = 1; frame <= m.startup; frame++) {
            assert.equal(q.hp, q.data.hp)
            step()
          }
          if (extra) for (let t = 0; t < m.active; t++) step()
          const damage = Math.round(m.damage * ((1 + f.power / 100) * (1 - q.data.defense / 100)))
          assert.equal(q.hp, q.data.hp - (extra ? 0 : damage), f.short + ' ' + k + ' ' + dir)
        }
    }
})

test('The servo shoulder can connect on its last step, but cannot reach one pixel farther or across lanes', () => {
  for (const side of [0, 1] as const) {
    const dir = side ? -1 : 1
    for (const [distance, depth, hit] of [[374, 39, true], [375, 39, false], [374, 40, false]] as const) {
      const { p, q, step } = trial(12, distance, side, dir)
      q.z = depth
      const x = p.x
      const skill = p.data.specials[2]
      step('c')
      for (let t = 1; t < skill.startup + skill.active - 1; t++) step()
      assert.equal(q.hp, q.maxHp)
      step()
      assert.equal(p.x, x + dir * 176)
      assert.equal(q.maxHp - q.hp, hit ? skill.damage : 0)
    }
  }
})

test('Constitution blocks a projectile from either side but only retaliates up close', () => {
  for (const side of [0, 1] as const) {
    for (const distance of [204, 205]) {
      const { p, q, step } = trial(1, distance, side, side ? -1 : 1)
      step('a', 'a')
      for (let t = 0; t < 30; t++) step()
      assert.equal(p.hp, p.maxHp)
      assert.equal(p.shield, 0)
      assert.equal(q.maxHp - q.hp, distance === 204 ? 140 : 0)
    }
  }
})

test('Liang can spend his last 20 meter to blink a fixed distance past a close opponent', () => {
  for (const side of [0, 1] as const) {
    const dir = side ? -1 : 1
    const { p, step } = trial(3, 300, side, dir)
    const start = p.x
    p.meter = 20
    step('a')
    step()
    assert.equal(p.meter, 0)
    assert.equal(p.x, start + dir * 460)
    assert.equal(p.dir, -dir)
  }
})

test('Beam, MoE and R1 still miss one lane unit beyond their depth on either side', () => {
  for (const [id, key, distance, depth, damage] of [
    [1, 'b', 540, 39, 126],
    [3, 'b', 210, 39, 148],
    [3, 'd', 540, 45, 166],
  ] as const) {
    for (const side of [0, 1] as const) {
      for (const extra of [0, 1]) {
        const { p, q, step } = trial(id, distance, side, side ? -1 : 1)
        p.meter = 100
        q.z = p.z + depth + extra
        step(key)
        for (let t = 0; t < 60; t++) step()
        assert.equal(q.maxHp - q.hp, extra ? 0 : damage, p.data.short + ' ' + key)
      }
    }
  }
})

test('The step ends at close quarters and haste or slowing changes time without changing distance', () => {
  for (const f of fighters)
    for (const k of ['lp', 'lk', 'hp', 'hk'] as const) {
      for (const speed of ['haste', 'laugh', 'normal'] as const) {
        const { p, step } = trial(f.id, 500)
        if (speed !== 'normal') p[speed] = 90
        const start = p.x
        step(k)
        while (p.move) step()
        assert(Math.abs(p.x - start - f.basics[k].step!) < 1e-5)
      }
      const { p, q, step } = trial(f.id, 125)
      step(k)
      for (let i = 1; i < f.basics[k].startup; i++) step()
      assert.equal(Math.round(q.x - p.x), 120)
    }
})

test('Hit confirms, repeat attacks, and a missed projectile respect distinct spacing, with or without a direction', () => {
  for (const [id, first, next, gap] of [
    [0, 'lp', 'lp', 17],
    [0, 'lp', 'lk', 12],
    [0, 'lk', 'hp', 13],
    [0, 'lk', 'lk', 24],
    [0, 'hp', 'hp', 39],
    [0, 'hk', 'hk', 41],
    [0, 'a', 'a', 36],
    [4, 'a', 'a', 50],
  ] as const)
    for (const forward of ['', 'right ']) {
      // Isolate the special's physical recovery in practice, where O+J has no cooldown.
      const projectile = first === 'a' && id === 0
      const { p, q, step } = trial(id, projectile ? 950 : 120, 0, 1, first === 'a' ? 'training' : 'vs')
      p.meter = 100
      for (let t = 0; t <= gap; t++) {
        step(forward + (t === 0 ? first : t % 2 ? '' : next))
        assert.equal(p.sequence, t === gap ? 2 : 1, first + ' ' + next + ' ' + t)
        if (t === 0 || t === gap) assert.equal(p.moveAge, 0)
        if (first === 'a') assert.equal(p.cooldowns[0], 0)
        if (projectile) assert.equal(q.hp, q.data.hp)
      }
    }
})

test('Versus O+J repeats on its 90th playable frame, excluding projectile and kick hitstop', () => {
  for (const [id, distance, freeze, loss] of [
    [0, 950, 7, 112],
    [4, 120, 12, 37 + 41 + 41], // Fracture amplifies the second and third kicks.
  ] as const)
    for (const forward of ['', 'right ']) {
      const { b, p, q, step } = trial(id, distance)
      p.meter = 100
      for (let t = 0; t <= 90 + freeze; t++) {
        step(forward + (t % 2 ? '' : 'a'))
        const recast = t === 90 + freeze
        assert.equal(p.sequence, recast ? 2 : 1)
        assert.equal(p.cooldowns[0], recast ? 90 : 90 - (b.tick - 1))
      }
      assert.equal(b.tick, 91)
      assert.equal(p.move, 'a')
      assert.equal(p.moveAge, 0)
      assert.equal(q.hp, q.data.hp - loss)
      assert.equal(q.fracture, id === 0 ? 57 : 19)
    }
})
