import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'

function release(id: number, side: 0 | 1 = 0) {
  const b = new Battle(side ? [0, id] : [id, 0], 'vs', 1)
  b.state = 'fight'
  const p = b.players[side]
  const q = b.players[1 - side]
  p.x = side ? 810 : 470
  q.x = side ? 470 : 810
  p.meter = 100
  const step = (keys: string[] = [], move = false) => {
    const caster = new Set(move ? ['d'] : [])
    const runner = new Set(keys)
    b.step(side ? [runner, caster] : [caster, runner])
  }
  step([], true)
  const startup = p.skill!.startup
  for (let n = 0; !p.started && n < startup; n++) {
    if (id === 3 && n === 15) q.x = p.x - p.dir * 250
    step()
  }
  assert(p.started)
  return { b, p, q, step }
}

test('Sprint out of each announced area or the whole packet volley on either side', () => {
  for (const side of [0, 1] as const) {
    for (const id of [1, 2, 5, 7, 8]) {
      for (const key of [side ? 'left' : 'right', 'south']) {
        const { b, p, q, step } = release(id, side)
        const name = p.data.specials[3].name
        const origin = p.x
        if (id !== 7) {
          const warning = b.effects.find((f) => f.kind === 'warning')
          assert(warning && warning.life > 18, name)
          assert.deepEqual([warning.x, warning.z], [q.x, q.z], name)
        }
        for (let i = 0; i < 90; i++) step(i < 19 ? ['run', key] : [])
        assert.equal(q.hp, q.maxHp, name)
        assert.equal(q.meter, 25 + Math.floor(b.tick / 60), name)
        assert.equal(p.x, origin, name)
      }
    }
  }
})

test('R1 stays on the firing side and the original lane if the opponent crosses behind', () => {
  for (const side of [0, 1] as const) {
    const { p, q, b, step } = release(3, side)
    const origin = p.x
    const facing = p.dir
    assert.equal(q.x, origin - facing * 250)
    const beam = b.effects.find((e) => e.kind === 'inference')
    assert(beam)
    assert.deepEqual([beam.x, beam.z, beam.dir], [origin, 0, facing])
    assert.equal(q.hp, q.maxHp)
  }
})

test('An interrupted MiMo prediction cannot resume after hitstun, and a rewind restores it', () => {
  const { p, q, b, step } = release(8)
  const undo = b.checkpoint()
  p.stopAttack()
  p.stun = 10
  for (let i = 0; i < 60; i++) step()
  assert.equal(q.hp, q.maxHp)
  undo()
  for (let i = 0; i < 60; i++) step()
  assert.equal(p.combo, 3)
})
