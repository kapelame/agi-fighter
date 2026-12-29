import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { fighters } from '../src/data/fighters.ts'
import { checksum } from '../src/net/rules.ts'

function duel(id: number, reverse = false) {
  const b = new Battle(reverse ? [0, id] : [id, 0], 'vs', 1)
  b.state = 'fight'
  const p = b.players[Number(reverse)],
    q = b.players[Number(!reverse)]
  p.x = reverse ? 712 : 568
  q.x = reverse ? 568 : 712
  p.meter = 100
  const step = (button = '', counter = '') => {
    const a = new Set(button ? [button] : [])
    const d = new Set(counter ? [counter] : [])
    b.step(reverse ? [d, a] : [a, d])
  }
  return { b, p, q, step }
}

test('A jab interrupts every charged move before release, from either seat, without a delayed hit', () => {
  let checked = 0
  for (const fighter of fighters) {
    for (const [i, skill] of fighter.specials.entries()) {
      if (!skill.charge) continue
      for (const reverse of [false, true]) {
        const { b, p, q, step } = duel(fighter.id, reverse)
        const key = 'abcd'[i]
        step(key)
        assert.ok(p.charging)
        for (let t = 1; t < skill.charge - 5; t++) step(skill.hold ? key : '')
        const snapshot = b.checkpoint()
        const finish = () => {
          step(skill.hold ? key : '', 'lp')
          for (let t = 0; t < 4; t++) step(skill.hold ? key : '')
          assert.equal(p.move, null, skill.name)
          assert.ok(!p.charging && !p.thinking && p.cooldowns[i] > 0)
          assert.ok(p.meter < 100)
          assert.ok(b.effects.some((e) => e.text === '蓄力打断'))
          for (let t = 0; t < 154; t++) step()
          assert.equal(q.hp, q.maxHp)
          assert.ok(!b.effects.some((e) => e.kind === 'warning' || e.kind === 'inference'))
          return checksum(b)
        }
        const after = finish()
        snapshot()
        assert.equal(finish(), after)
        checked++
      }
    }
  }
  assert.equal(checked, 26)
})

test('MoE has tap, partial and full power, auto-releases once and does not spend twice', () => {
  for (const [hold, expected, damage] of [
    [1, 14, 148],
    [31, 31, 185],
    [100, 48, 222],
  ]) {
    const { p, q, step } = duel(3)
    step('b')
    for (let n = 1; n < expected; n++) {
      step(n < hold ? 'b' : '')
      assert.ok(p.charging)
      assert.equal(q.hp, q.maxHp)
    }
    step(expected < hold ? 'b' : '')
    assert.equal(p.chargeProgress, expected / 48)
    assert.equal(p.charging, false)
    assert.equal(q.maxHp - q.hp, damage)
    for (let n = expected + 1; n <= 182; n++) step('b')
    assert.equal(p.sequence, 1)
    assert.equal(q.maxHp - q.hp, damage)
  }
})

test('Control immunity protects movement, but a hit still interrupts a charged cast', () => {
  const { p, q, step } = duel(0)
  p.controlGuard = 90
  step('d')
  step('', 'lp')
  for (let i = 0; i < 5; i++) step()
  assert.ok(p.controlGuard && p.hp < p.maxHp && !p.locked && !p.move)
  for (let i = 0; i < 130; i++) step()
  assert.equal(q.hp, q.maxHp)
})

test('Utility buffs expire before their real-match cooldowns and cannot be chained', () => {
  for (const [id, cooldown] of [[3, 360], [7, 360], [10, 330], [11, 360]]) {
    const { p, step } = duel(id)
    step('c')
    assert.equal(p.cooldowns[2], cooldown)
    for (let t = 0; t < 195; t++) step()
    assert.equal(p.controlGuard + p.resolveBuff + p.delegate, 0)
    step('c')
    assert.ok(p.cooldowns[2] > 0 && !p.move)
  }
})

test('A charged catch pays for contact even on an escape, without increasing full damage', () => {
  for (const [id, first, full] of [[1, 70, 198], [5, 82, 175]]) {
    for (const reverse of [false, true]) {
      const { p, q, step } = duel(id, reverse)
      q.meter = 65
      step('d')
      for (let t = 0; t < p.data.specials[3].startup + 18; t++) step()
      assert.equal(q.maxHp - q.hp, first)
      for (let t = 0; t < 70; t++) step()
      assert.equal(q.maxHp - q.hp, full)
      const escape = duel(id, reverse)
      escape.q.meter = 65
      escape.step('d')
      for (let t = 0; t < p.data.specials[3].startup + 18; t++) escape.step()
      for (let t = 0; t < 80; t++) escape.step('', 'up')
      assert.ok(escape.q.escapes)
      assert.equal(escape.q.maxHp - escape.q.hp, first)
    }
  }
})
