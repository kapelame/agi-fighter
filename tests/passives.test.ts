import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, type Player } from '../src/engine/battle.ts'
import { fighters, type Normal } from '../src/data/fighters.ts'
import { passives } from '../src/data/passives.ts'

function match(left: number, right = 0) {
  const b = new Battle([left, right], 'vs', 1)
  const [p, q] = b.players
  b.state = 'fight'
  function align() {
    p.x = 500
    q.x = 630
    p.z = q.z = 0
  }
  align()
  const keys = (s: string) => new Set(s.split(' ').filter(Boolean))
  const step = (a = '', d = '') => b.step([keys(a), keys(d)])
  const ticks = (frames: number, a = '', d = '') => {
    const end = b.tick + frames
    for (let i = 0; b.tick < end; i++) {
      assert(i < frames * 4 + 100)
      step(a, d)
    }
  }
  const hit = (key: Normal, defense = '') => {
    align()
    const before = q.hp
    step(key, defense)
    ticks(p.data.basics[key].startup, '', defense)
    return before - q.hp
  }
  return { b, p, q, step, ticks, hit }
}

function normal(p: Player, q: Player, key: Normal) {
  return Math.round(p.data.basics[key].damage * (1 + p.data.power / 100) * (1 - q.data.defense / 100))
}

test('Each roster slot has one automatic trait, independent of the four specials and the partner', () => {
  assert.equal(new Set(passives.map(x => x.name)).size, fighters.length)
  for (const f of fighters) {
    const { p } = match(f.id)
    assert.equal(p.passiveCooldown, 0)
    assert.equal(p.passiveActive, 0)
    assert.equal(p.passiveSpent, false)
    assert.equal(p.ally, undefined)
    assert.equal(f.specials.length, 4)
  }
})

test('Sam crosses 35% once, refreshes all four slots, respects jam and never revives', () => {
  for (const jam of [false, true]) {
    const { q, hit, ticks } = match(0)
    q.hp = 742
    q.cooldowns.fill(180)
    q.meter = 10
    q.jam = jam ? 90 : 0
    hit('lp')
    assert.equal(q.hp, 820)
    assert.equal(q.meter, 10 + (6 * q.data.gain + 30) * (jam ? 0.5 : 1))
    assert.deepEqual(q.cooldowns, [0, 0, 0, 0])
    assert.ok(q.passiveSpent)
    ticks(27)
    q.hp = 730
    q.cooldowns.fill(100)
    hit('lp')
    assert.equal(q.cooldowns[0], 95)
  }
  const { q, hit } = match(0)
  q.hp = 10
  hit('lp')
  assert.equal(q.hp, 0)
  assert.equal(q.passiveSpent, false)
})

test('Dario needs a perfect guard. His review protects one hit and expires on the battle clock', () => {
  for (const wait of [30, 180]) {
    const { p, q, hit, ticks } = match(0, 1)
    assert.equal(hit('lp', 'guard'), 0)
    assert.equal(q.passiveActive, 180)
    ticks(wait)
    assert.equal(hit('lp'), Math.round(normal(p, q, 'lp') * (wait === 30 ? 0.6 : 1)))
    assert.equal(q.passiveActive, 0)
    ticks(30)
    assert.equal(hit('lp'), normal(p, q, 'lp'))
  }
  const { q, hit, ticks } = match(0, 1)
  ticks(10, '', 'guard')
  hit('lp', 'guard')
  assert.equal(q.passiveActive, 0)
})

test('Demis can sacrifice a blocked normal to enhance his next landed one. Blocking again does not spend it', () => {
  const { p, q, hit, ticks } = match(2)
  assert.equal(hit('lp', 'guard'), 0)
  ticks(26)
  assert.equal(hit('lp', 'guard'), 0)
  assert.ok(p.passiveActive > 0 && p.passiveActive < 160)
  ticks(26)
  assert.equal(hit('lp'), normal(p, q, 'lp') + 15)
  assert.equal(p.passiveActive, 0)
  ticks(26)
  assert.equal(hit('lp'), normal(p, q, 'lp'))
})

test('Liang Wenfeng banks a refund only after an accepted low-balance special, never for summoning', () => {
  for (const meter of [19, 25, 26]) {
    const { p, step, ticks, hit } = match(3)
    p.meter = meter
    step('a')
    assert.equal(p.passiveActive, meter === 25 ? 180 : 0)
    ticks(22)
    const before = p.meter
    hit('lp')
    assert.equal(p.meter - before, meter === 25 ? 24 : 12)
    assert.equal(p.passiveActive, 0)
  }
  const { p, step } = match(3)
  p.meter = 100
  step('summon')
  assert.equal(p.passiveActive, 0)
})

test('Kimi requires three unique normal buttons in one window. No extra strike or hitstun is added', () => {
  const { p, q, ticks, hit } = match(4)
  for (const key of ['lp', 'lp', 'lk'] as const) {
    assert.equal(hit(key), normal(p, q, key))
    ticks(30)
  }
  assert.equal(p.passiveCount, 2)
  assert.equal(hit('hp'), normal(p, q, 'hp') + 25)
  assert.equal(q.stun, p.data.basics.hp.stun)
  assert.equal(q.pressureHits, 1)
  assert.equal(p.passiveCount, 0)
  assert.equal(p.passiveCooldown, passives[4].cooldown)
  ticks(300)
  hit('lp')
  ticks(180)
  assert.equal(p.passiveCount, 0)
})

test('Tang recognizes repeated normal buttons, not two different attacks. A block cannot prime the reduction', () => {
  const { p, q, ticks, hit } = match(0, 5)
  hit('lp', 'guard')
  ticks(27)
  for (const key of ['lp', 'lk', 'lp'] as const) {
    assert.equal(hit(key), normal(p, q, key))
    ticks(27)
  }
  assert.equal(hit('lp'), Math.round(normal(p, q, 'lp') * 0.65))
  ticks(27)
  assert.equal(hit('lp'), normal(p, q, 'lp'))
})

test('MiniMax mixes hands and feet in either order with no overheal or repeat during cooldown', () => {
  for (const legFirst of [true, false]) {
    const { p, ticks, hit } = match(6)
    p.hp -= legFirst ? 18 : 80
    const hp = p.hp
    hit(legFirst ? 'lk' : 'lp')
    ticks(26)
    hit(legFirst ? 'lk' : 'lp')
    assert.equal(p.hp, hp)
    ticks(26)
    hit(legFirst ? 'lp' : 'lk')
    assert.equal(p.hp, Math.min(hp + 36, p.maxHp))
    const healed = p.hp
    ticks(26)
    hit(legFirst ? 'lk' : 'lp')
    assert.equal(p.hp, healed)
  }
})

test('Yao gets one cleanse and heal on a real manual or automatic breakout, without another immunity', () => {
  for (const automatic of [false, true]) {
    const { q, step } = match(0, 7)
    q.hp -= 90
    q.fracture = q.jam = q.stun = 50
    q.pressureAge = automatic ? 41 : 12
    q.pressureHits = 2
    step('', automatic ? '' : 'right')
    assert.equal(q.escapes, 1)
    assert.equal(q.hp, q.maxHp - 60)
    assert.equal(q.fracture + q.jam, 0)
    assert.equal(q.controlGuard > 0, automatic)
  }
})

test('MiMo only charges while actually moving fast. A light attack preserves the stored heavy', () => {
  const { p, q, ticks, hit } = match(8)
  ticks(36, 'run')
  assert.equal(p.passiveCount, 0)
  ticks(29, 'left run')
  assert.equal(p.passiveCount, 29)
  ticks(1, 'left run')
  assert.equal(p.passiveActive, 180)
  assert.equal(hit('lp'), normal(p, q, 'lp'))
  ticks(28)
  assert.equal(hit('hp'), normal(p, q, 'hp') + 32)
  assert.equal(p.passiveActive, 0)
  ticks(20, 'left run')
  assert.equal(p.passiveCount, 0)
})

test('Doubao does not farm views for Rubo. Three personal cuts give one capped refund across all slots', () => {
  const { p, q, step, ticks } = match(9)
  p.meter = 100
  q.x = 930
  p.cooldowns = [88, 200, 360, 0]
  step('d')
  ticks(36 + 34)
  assert.equal(p.passiveCount, 2)
  const before = p.cooldowns.slice()
  ticks(12)
  assert.deepEqual(p.cooldowns, before.map(n => Math.max(0, n - 12 - 75)))
  assert.equal(p.passiveCooldown, 300)
  const summon = match(9)
  summon.p.meter = 100
  summon.q.x = 920
  summon.step('summon')
  summon.ticks(86)
  assert.ok(summon.q.hp < summon.q.maxHp)
  assert.equal(summon.p.passiveCount + summon.p.passiveCooldown, 0)
})

test('Lauren merges one landed normal and one special, even when the special has three waves', () => {
  for (const wait of [20, 120]) {
    const { p, q, step, ticks, hit } = match(10)
    hit('lp')
    assert.equal(p.passiveWindow, 120)
    ticks(wait)
    const hp = q.hp
    const before = p.meter
    step('a')
    ticks(32)
    assert.equal(hp - q.hp, 3 * p.data.specials[0].damage)
    assert.equal(p.meter, before - p.data.specials[0].cost + (wait < 120 ? 10 : 0))
    assert.equal(p.passiveWindow, 0)
    assert.equal(p.passiveCooldown > 0, wait < 120)
  }
  const { p, q, hit, step, ticks } = match(10)
  hit('lp', 'guard')
  assert.equal(p.passiveWindow, 0)
  ticks(27)
  hit('lp')
  ticks(27)
  p.meter = 100
  const hp = q.hp
  step('summon')
  ticks(80)
  assert.ok(q.hp < hp)
  assert.equal(p.passiveCooldown, 0)
})

test('Wang checks the target’s balance before hurt meter, and rewinding reverses the transfer', () => {
  for (const balance of [59, 60]) {
    const { b, p, q, hit } = match(11)
    q.meter = balance
    const restore = b.checkpoint()
    hit('lp')
    const stolen = balance === 60 ? 8 : 0
    assert.equal(q.meter, balance - stolen + 6 * q.data.gain)
    assert.equal(p.meter, 25 + stolen + 12 * p.data.gain)
    assert.equal(p.passiveCooldown, stolen ? 360 : 0)
    restore()
    assert.equal(q.meter, balance)
    assert.equal(p.meter, 25)
    hit('lp', 'guard')
    assert.equal(p.passiveCooldown, 0)
  }
})

test('Two Wangs have independent purchase cooldowns. A jam halves only the credited amount', () => {
  const b = new Battle([11, 0], 'vs', 1, undefined, [11, 0], 'rival', [true, true, true, true])
  b.state = 'fight'
  const [front, rival, back, other] = b.roster
  for (const p of b.roster) {
    p.x = p.index ? 645 : 515
    p.z = p.mate ? 66 : -66
    p.meter = p.index ? 80 : 25
  }
  back.jam = 60
  for (let t = 0; t < 12; t++) b.step(b.roster.map(p => new Set(!t && !p.index ? ['lp'] : [])))
  for (const target of [rival, other]) assert.equal(target.meter, 80 - 8 + 6 * target.data.gain)
  for (const actor of [front, back]) {
    assert.ok(actor.passiveCooldown > 0)
    assert.equal(actor.meter, 25 + (8 + 12 * actor.data.gain) * (actor.jam ? 0.5 : 1))
  }
})

test('Xingxing absorbs part of one launcher without suppressing lift or ordinary hit damage', () => {
  const { p, q, ticks, hit } = match(0, 12)
  assert.equal(hit('lp'), normal(p, q, 'lp'))
  assert.equal(q.passiveCooldown, 0)
  ticks(30)
  const base = normal(p, q, 'hp')
  assert.equal(hit('hp'), Math.round(base * 0.7))
  assert.equal(q.passiveCooldown, 300)
  assert.ok(q.vy < 0)
  ticks(60)
  assert.equal(hit('hp'), base)
})

test('Hitstop and summon cut-ins freeze a live passive, while a fresh training attempt clears it', () => {
  const { b, p, hit, step, ticks } = match(2)
  hit('lp', 'guard')
  assert.ok(b.hitstop)
  while (b.hitstop) step()
  assert.equal(p.passiveActive, 180)
  ticks(25)
  p.meter = 100
  step('summon')
  assert.equal(b.state, 'cutin')
  const remaining = p.passiveCooldown
  for (let i = 0; i < 72; i++) step()
  assert.equal(p.passiveCooldown, remaining)
  assert.equal(p.passiveActive, 154)
  const training = new Battle([8, 0], 'training')
  for (let i = 0; i < 30; i++) training.step([new Set(['run', 'right']), new Set()])
  assert.ok(training.players[0].passiveActive)
  training.resetTraining()
  assert.equal(training.players[0].passiveActive + training.players[0].passiveCooldown, 0)
})

test('Directional normals use the actual punch or kick button. A same-button variant cannot pad the count', () => {
  const { p, q, hit, step, ticks } = match(4)
  hit('lp')
  ticks(26)
  step('right lp')
  assert.equal(p.directional?.key, 'lp')
  ticks(26)
  assert.ok(q.hp < q.maxHp - normal(p, q, 'lp'))
  assert.equal(p.passiveCount, 1)
  hit('lk')
  assert.equal(p.passiveCount, 2)
})

test('A new round resets Sam’s one-use financing and its notification', () => {
  const { b, q, hit, step, ticks } = match(0)
  q.hp = 730
  hit('lp')
  assert.ok(q.passiveSpent)
  ticks(26)
  q.hp = 1
  hit('lp')
  assert.equal(b.state, 'ko')
  for (let i = 0; b.round === 1 && i < 400; i++) step()
  assert.equal(b.round, 2)
  assert.equal(b.players[1].passiveSpent, false)
  assert.equal(b.players[1].passiveFlash, 0)
})
