import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { decodeDelay, packetRain } from '../src/engine/zones.ts'

function release(id: number, side: 0 | 1 = 0, slot: 'a' | 'd' = 'd', onRelease: string[] = []) {
  const b = new Battle(side ? [0, id] : [id, 0], 'vs', 1)
  b.state = 'fight'
  const p = b.players[side]
  const q = b.players[1 - side]
  p.x = side ? 810 : 470
  q.x = side ? 470 : 810
  p.meter = 100
  const step = (keys: string[] = [], move = false) => {
    const caster = new Set(move ? [slot] : [])
    const runner = new Set(keys)
    b.step(side ? [runner, caster] : [caster, runner])
  }
  step([], true)
  const startup = p.skill!.startup
  for (let n = 0; !p.started && n < startup; n++) {
    if (id === 3 && n === 15) q.x = p.x - p.dir * 250
    step(n === startup - 1 ? onRelease : [])
  }
  assert(p.started)
  return { b, p, q, step }
}

test('Sprint out of each announced area on either side', () => {
  for (const side of [0, 1] as const) {
    for (const [id, slot] of [[1, 'd'], [2, 'd'], [5, 'd'], [8, 'd'], [10, 'd'], [11, 'a']] as const) {
      for (const key of [side ? 'left' : 'right', 'south']) {
        // The patch and bounding box must capture both axes after movement
        // on the release tick. Other attacks may use the caster's own lane.
        const moving = id === 10 || id === 11
        const { b, p, q, step } = release(id, side, slot, moving ? [side ? 'left' : 'right', 'north'] : [])
        if (moving) {
          assert.notEqual(q.x, side ? 470 : 810)
          assert(q.z < 0)
        }
        const name = p.skill!.name
        const origin = p.x
        const warning = b.effects.find((f) => f.kind === 'warning')
        assert(warning && warning.life > (id === 8 ? decodeDelay : 18), name)
        assert.deepEqual([warning.x, warning.z], [q.x, q.z], name)
        for (let i = 0; i < 90; i++) step(i < 19 ? ['run', key] : [])
        assert.equal(q.hp, q.maxHp, name)
        assert.equal(q.meter, 25 + Math.floor(b.tick / 60), name)
        assert.equal(p.x, origin, name)
      }
    }
  }
})

test('Each packet warning leaves room to sprint clear, including a turn at the depth boundary', () => {
  for (const side of [0, 1] as const) {
    const away = side ? 'left' : 'right'
    for (const first of [away, 'south']) {
      const { b, p, q, step } = release(7, side)
      const origin = p.x
      for (let wave = 0; wave < 3; wave++) {
        const warning = b.effects.filter((e) => e.kind === 'warning').at(-1)
        assert.ok(warning)
        assert.deepEqual([warning.x, warning.z], [q.x, q.z])
        const key = wave === 0 ? first : away
        for (let i = 0; i < packetRain.interval; i++) {
          const clear = key === 'south' ? q.z >= 88 : Math.abs(q.x - warning.x) > packetRain.rx
          step(clear ? [] : ['run', key])
        }
        if (key === 'south') assert.equal(q.z, 88)
      }
      for (let i = 0; i < 40; i++) step()
      assert.equal(q.hp, q.maxHp)
      assert.equal(p.x, origin)
      assert.equal(p.meter, 100 - p.data.specials[3].cost + Math.floor(b.tick / 60))
      assert(!b.effects.some((e) => e.kind === 'packet'))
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

test('The packet ellipse, not the individual art rectangles, sets the edge and expiry of each drop', () => {
  for (const side of [0, 1] as const) {
    for (const [x, z, damage] of [[0, 34, 33], [84, 0, 33], [55, 28, 0], [20, 34, 0]]) {
      const { b, q, step } = release(7, side)
      const cue = b.effects.find((e) => e.kind === 'warning')!
      q.x = cue.x + (side ? -x : x)
      q.z = cue.z + z
      for (let t = 1; t < packetRain.first; t++) step()
      assert.equal(q.hp, q.maxHp)
      step()
      assert.equal(q.maxHp - q.hp, damage, 'offset ' + [x, z])
    }
    const { b, q, step } = release(7, side)
    const start = q.x
    q.x += side ? -205 : 205
    for (let t = 0; t < packetRain.first + packetRain.gap + 1; t++) step()
    assert.ok(!b.effects.some((e) => e.kind === 'packet' && Math.abs(e.x - start) < 24))
    q.x = start
    for (let t = 0; t < 12; t++) step()
    assert.equal(q.hp, q.maxHp)
  }
})

test('MiMo can move again after the last available prediction without waiting for unearned stacks', () => {
  const { p, step } = release(8)
  for (let ticks = 0; ticks < 59; ticks++) step()
  assert.equal(p.combo, 3)
  assert.equal(p.move, null)
})

test('All three envelope waves leave the same time between warning and first contact', () => {
  for (const side of [0, 1] as const) {
    const { b, q, step } = release(7, side)
    const hits: number[] = []
    let ticks = 0
    for (let i = 0; i < 100; i++) {
      const hp = q.hp
      if (!b.hitstop) ticks++
      step()
      if (q.hp < hp) hits.push(ticks)
    }
    const { first, gap, interval } = packetRain
    assert.deepEqual(hits, [first, first + gap, interval + first, interval + first + gap, interval * 2 + first])
    assert.equal(q.maxHp - q.hp, 177)
  }
})
