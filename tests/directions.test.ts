import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { Controls } from '../src/engine/control.ts'
import { SquadSync } from '../src/net/squad-sync.ts'
import { fighters } from '../src/data/fighters.ts'

const attacks = ['lp', 'hp', 'lk', 'hk'] as const
const levels = {
  forward: ['mid', 'mid', 'low', 'high'],
  back: ['mid', 'mid', 'low', 'high'],
  north: ['mid', 'mid', 'mid', 'high'],
  south: ['mid', 'high', 'low', 'low'],
}
function setup(id = 0, mirror = false, distance = 120, training = false) {
  const b = new Battle(mirror ? [0, id] : [id, 0], training ? 'training' : 'vs', 1)
  b.state = 'fight'
  if (training) b.dummy = 1
  const [p, q] = mirror ? [b.players[1], b.players[0]] : b.players
  const facing = mirror ? -1 : 1
  p.x = 640 - (facing * distance) / 2
  q.x = 640 + (facing * distance) / 2
  const keys = (s: string) => new Set(s.split(' ').filter(Boolean))
  const step = (a = '', d = '') => b.step(mirror ? [keys(d), keys(a)] : [keys(a), keys(d)])
  const frames = (n: number, a = '', d = '') => {
    for (let i = 0; i < n; i++) step(a, d)
  }
  const input = {
    forward: mirror ? 'left' : 'right',
    back: mirror ? 'right' : 'left',
    north: 'north',
    south: 'south',
  }
  return { b, p, q, facing, input, step, frames }
}

test('Every fighter can land 16 distinct direction attacks in either seat and recover while holding the button', () => {
  for (const f of fighters)
    for (const mirror of [false, true]) {
      const names = new Set<string>()
      for (const dir of ['forward', 'back', 'north', 'south'] as const)
        for (const [i, key] of attacks.entries()) {
          const { p, q, step, frames, input } = setup(f.id, mirror)
          const label = [f.short, dir, key, p.index].join(' ')
          p.meter = 0
          step(input[dir] + ' ' + key)
          const m = p.directional
          assert(m, label)
          assert.equal(m.direction, dir, label)
          assert.equal(m.key, key, label)
          names.add(m.name)
          frames(m.startup - 1, key)
          assert.equal(q.hp, q.maxHp, label)
          step(key)
          const damage = Math.round(m.damage * ((1 + f.power / 100) * (1 - q.data.defense / 100)))
          assert(damage > 0, label)
          assert.equal(q.hp, q.maxHp - damage, label)
          assert.equal(q.impactLevel, levels[dir][i], label)
          assert.equal(p.combo, 1, label)
          frames(80, key)
          assert.equal(q.hp, q.maxHp - damage, label)
          assert.equal(p.sequence, 1, label)
          assert.equal(p.move, null, label)
          assert.equal(p.directional, undefined, label)
          assert(!q.locked && p.grounded && q.grounded, label)
        }
      assert.equal(names.size, 16)
    }
})

test('Movement and reach depend on the attack, including retreat and cross-lane hits', () => {
  for (const f of fighters)
    for (const key of attacks) {
      const { p, q, step, frames } = setup(f.id, false, 328)
      const x = p.x
      step('right ' + key)
      frames(26)
      assert(p.x > x)
      assert.equal(q.hp < q.maxHp, key !== 'lp', f.short + ' ' + key)
    }
  for (const mirror of [false, true]) {
    const { p, facing, step, frames, input } = setup(0, mirror, 500)
    const x = p.x
    step(input.back + ' lp')
    frames(24)
    assert((p.x - x) * facing < 0)

    const hook = setup(0, mirror, 175)
    const start = hook.p.x
    hook.step(input.back + ' hp')
    hook.frames(3)
    assert((hook.p.x - start) * facing < 0)
    hook.frames(hook.p.attack!.startup - 3)
    assert(hook.q.hp < hook.q.maxHp)
    assert.equal((hook.q.x - hook.p.x) * facing, 120)
  }
  for (const lane of [-1, 1])
    for (const attack of ['north hp', 'south hk']) {
      const { p, q, step, frames } = setup()
      q.z = lane * 55
      step(attack)
      frames(p.attack!.startup)
      const shift = attack === 'north hp' ? -1 : 1
      assert(p.z * shift > 0)
      assert.equal(q.hp < q.maxHp, lane === shift)
      if (lane === shift && shift < 0) assert(q.vy < 0)
    }
})

test('Standing, crouching and auto guard read the strike height of the actual variation', () => {
  for (const dir of ['forward', 'back', 'north', 'south'] as const)
    for (const [i, key] of attacks.entries())
      for (const defense of ['guard', 'down', 'auto']) {
        const { p, q, step, frames, input } = setup(0, false, 120, defense === 'auto')
        const command = input[dir] + ' ' + key
        const level = levels[dir][i]
        step(command, defense)
        frames(p.attack!.startup, '', defense)
        const wrong = (level === 'low' && defense === 'guard') || (level === 'high' && defense === 'down')
        assert.equal(q.guardstun > 0, !wrong, command + ' / ' + defense)
        assert.equal(q.hp < q.maxHp, wrong)
      }
})

test('Diagonal input favors the horizontal axis, opposite directions cancel, dash and air K still work', () => {
  for (const mirror of [false, true]) {
    for (const dir of ['forward', 'back'] as const)
      for (const z of ['north', 'south']) {
        const { p, input, step } = setup(0, mirror)
        step(input[dir] + ' ' + z + ' lp')
        assert.equal(p.directional?.direction, dir)
      }
    const { p, step } = setup(0, mirror)
    step('right left south north hp')
    assert.equal(p.move, 'hp')
    assert.equal(p.directional, undefined)
    const crossed = setup(0, mirror)
    const x = crossed.p.x
    crossed.p.x = crossed.q.x
    crossed.q.x = x
    crossed.step()
    crossed.step(crossed.input.back + ' hp')
    assert.equal(crossed.p.directional?.direction, 'forward')
  }
  const air = setup()
  air.step('up north hp')
  air.step()
  assert.equal(air.p.move, 'hp')
  assert(!air.p.grounded && !air.p.directional)
  const dash = setup()
  dash.step('right')
  dash.step()
  dash.step('right')
  dash.step('right hp')
  assert(dash.p.runningBlow)
  dash.frames(dash.p.attack!.startup)
  assert.equal(dash.q.vy, -16)
})

test('A direction tapped in hitstop survives steering and rollback through the J → U → K chain', () => {
  const { b, p, q, step, frames } = setup()
  step('right lp')
  frames(p.attack!.startup)
  assert(b.hitstop > 0)
  step('north lk')
  const restore = b.checkpoint()
  function play() {
    const trace = []
    for (let i = 0; i < 90; i++) {
      step(i < 4 ? 'south' : p.combo === 2 ? 'right hp' : '')
      trace.push([
        p.directional?.direction,
        p.move,
        p.moveAge,
        p.combo,
        p.x,
        p.z,
        q.hp,
        q.vx,
        q.vy,
        b.hitstop,
      ])
    }
    return trace
  }
  const first = play()
  assert(first.some(([dir, key]) => dir === 'north' && key === 'lk'))
  assert(first.some(([dir, key, , combo]) => dir === 'forward' && key === 'hp' && combo === 3))
  assert.equal(p.sequence, 3)
  restore()
  assert.equal(p.directional?.direction, 'forward')
  assert.equal(p.buffer[0].direction, 'north')
  assert.deepEqual(play(), first)
})

test('Holding W or S through J → U → K stops at the opponent’s flank instead of overshooting', () => {
  for (const f of fighters)
    for (const lane of ['north', 'south']) {
      const { b, p, q, step } = setup(f.id)
      for (const [i, key] of ['lp', 'lk', 'hp'].entries()) {
        step(lane + ' ' + key)
        for (let t = 0; t < 32 && p.combo < i + 1; t++) step(lane)
        const label = [f.short, lane, key].join(' ')
        assert.equal(p.combo, i + 1, label)
        assert(b.hitstop > 0 && p.directional?.direction === lane, label)
        assert(p.z !== q.z && Math.abs(p.z - q.z) <= p.directional.depth, label)
      }
    }
})

test('A directional chain at either wall causes recoil and can be escaped during the second hit', () => {
  for (const mirror of [false, true]) {
    const { b, p, q, step, frames, facing, input } = setup(0, mirror)
    q.x = mirror ? 62 : 1218
    p.x = q.x - facing * 120
    step(input.forward + ' lp')
    frames(p.attack!.startup)
    assert(p.vx * facing < 0)
    step(input.forward + ' lk')
    for (let t = 0; t < 25 && !q.canEscape; t++) step()
    assert(q.canEscape && b.hitstop > 0)
    step(input.forward + ' hp', 'up')
    frames(b.hitstop + 1)
    assert.equal(q.escapes, 1)
    assert(!q.locked && q.vy < 0 && q.protection > 0)
    assert.equal(p.combo, 0)
  }
})

test('Four peers reconcile arrow keys and J K U I after three missing network frames', () => {
  const ids = [0, 1, 2, 3]
  const inputs = ['ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown']
  const expected = ['forward', 'back', 'north', 'south']
  const packets: string[] = []
  const peers = ids.map((seat) => {
    const client = new SquadSync(
      { game: 1, stage: 0, seat, ids, humans: ids.map(() => true) },
      {
        send(raw) {
          packets[seat] = raw
        },
        error(msg) {
          assert.fail(msg)
        },
        run() {},
        play() {},
        done() {},
      },
    )
    const keys = new Controls()
    client.battle.state = 'fight'
    keys.set(inputs[seat], true)
    keys.set('Key' + 'JKUI'[seat], true)
    keys.set('Key' + 'JKUI'[seat], false)
    client.step(() => keys.frame())
    assert.equal(client.battle.roster[seat].directional?.direction, expected[seat])
    keys.clear()
    for (let i = 0; i < 2; i++) client.step(() => keys.frame())
    return client
  })
  for (const peer of peers) for (const seat of ids) if (seat !== peer.seat) peer.receive(seat, packets[seat])
  for (const peer of peers) {
    peer.step(() => [new Set(), new Set()])
    assert.equal(peer.played, 3)
    assert.deepEqual(
      peer.battle.roster.map((p) => p.directional?.direction),
      expected,
    )
    assert.deepEqual(
      peer.battle.roster.map((p) => p.move),
      attacks,
    )
  }
})
