import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { finishFrames } from '../src/engine/finish.ts'
import { CPU } from '../src/engine/ai.ts'
import { fighters } from '../src/data/fighters.ts'
import { veoDelay } from '../src/engine/zones.ts'

/** A pair of simulated controllers. `ticks` advances simulation time, so pauses
 * for hitstop or a cinematic do not shorten buffs and status effects. */
function duel(id = 0, enemy = 0, distance = 115) {
  const sounds: string[] = []
  const b = new Battle([id, enemy], 'vs', 1, (s) => sounds.push(s))
  const [p, q] = b.players
  b.state = 'fight'
  p.x = 640 - distance / 2
  q.x = 640 + distance / 2
  const step = (l = '', r = '') =>
    b.step([new Set(l.split(' ').filter(Boolean)), new Set(r.split(' ').filter(Boolean))])
  const ticks = (n: number, l = '', r = '') => {
    const until = b.tick + n
    for (let t = 0; b.tick < until; t++) {
      assert(t < n * 32 + 250, 'simulation stalled')
      step(l, r)
    }
  }
  const summon = () => {
    p.meter = 100
    step('summon')
    assert.equal(b.state, 'cutin')
    assert.equal(p.meter, 0)
    const initial = b.tick
    for (let i = 0; i < 72; i++) step()
    assert.equal(b.tick, initial)
    assert.equal(b.state, 'fight')
    assert(b.effects.some((e) => e.kind === 'assist'))
  }
  return { b, p, q, sounds, step, ticks, summon }
}

test('Full health in every mode and the gallery uses the same roster values', () => {
  const expected = [2000, 2120, 2040, 1980, 1940, 2160, 2060, 1960, 1900, 2010, 1960, 2040, 2040]
  assert.deepEqual(fighters.map(f => f.hp), expected)
  for (const mode of ['vs', 'ai', 'training'] as const) {
    for (const f of fighters) {
      const { players } = new Battle([f.id, f.id], mode, 1, () => {})
      for (const player of players) assert.equal(player.hp, expected[f.id])
    }
  }
})

test('Sam’s three-hit string takes 9% of Luo’s full life bar', () => {
  const { q, step, ticks } = duel(0, 8, 100)
  step('lp')
  ticks(4)
  step('lk')
  ticks(8)
  assert.equal(q.data.hp - q.hp, 42)
  ticks(1)
  step('hp')
  ticks(12)
  assert.equal(q.data.hp - q.hp, 88)
  ticks(1)
  assert.equal(q.data.hp - q.hp, 171)
  assert.equal(q.hp, 1729)
})

test('Directional double-tap, jump, low guard and landing', () => {
  const { p, step, ticks } = duel(0, 0, 600)
  step('right')
  step()
  step('right')
  assert.equal(p.pose, 'dash')
  ticks(12)
  step('up')
  assert(p.y < 590)
  ticks(50, 'down')
  assert.equal(p.y, 590)
  assert.equal(p.pose, 'lowguard')
  assert.ok(p.crouch && p.guard)
})

test('High and low guarding, perfect parry window and hold cost', () => {
  for (const [action, guard, blocked] of [
    ['lp', 'guard', true],
    ['lk', 'guard', false],
    ['lk', 'down', true],
  ] as const) {
    const { q, sounds, step, ticks } = duel()
    step(action, guard)
    ticks(10, '', guard)
    assert.equal(q.hp === q.data.hp, blocked)
    if (blocked) {
      assert(sounds.includes('perfect'))
      assert(q.meter > 40)
    }
  }
  const { q, sounds, ticks } = duel()
  ticks(8, '', 'down')
  ticks(12, 'lk', 'down')
  assert(sounds.includes('block'))
  assert.equal(q.hp, q.data.hp)
})

test('Perfect guard covers exactly six ticks from the press, for both high and low stances', () => {
  for (const [key, stance] of [['lp', 'guard'], ['lk', 'down']] as const) {
    for (const contact of [6, 7]) {
      const { p, q, sounds, step, ticks } = duel()
      const startup = p.data.basics[key].startup
      ticks(contact - startup - 1, '', stance)
      step(key, stance)
      ticks(startup, '', stance)
      assert.equal(q.hp, q.maxHp)
      assert.equal(q.guardstun, contact === 6 ? 5 : 11)
      assert.equal(sounds.includes('perfect'), contact === 6)
      assert.equal(sounds.includes('block'), contact === 7)
    }
  }
})

test('Movement and posture changes cannot refresh a held guard. A full release allows a new parry', () => {
  for (const [before, after] of [
    ['guard', 'right guard'],
    ['guard', 'left guard'],
    ['guard', 'down'],
    ['down', 'guard'],
    ['down', 'guard down'],
  ]) {
    const { p, q, sounds, step, ticks } = duel(0, 0, 140)
    const x = q.x
    ticks(8, '', before)
    step('lp', after)
    ticks(p.data.basics.lp.startup, '', after)
    assert.equal(q.x, x)
    assert.ok(q.guard && q.guardstun && sounds.includes('block'))
    assert.ok(!sounds.includes('perfect'))
  }
  const { p, q, sounds, step, ticks } = duel()
  ticks(10, '', 'guard')
  step()
  assert.ok(!q.guard)
  step('lp', 'guard')
  ticks(p.data.basics.lp.startup, '', 'guard')
  assert.ok(q.guardstun && sounds.includes('perfect'))
})

test('Buffered light → kick → heavy, hitstop and hit flash', () => {
  const { b, p, q, step, ticks } = duel()
  step('lp')
  ticks(4)
  assert(b.hitstop > 0 && q.flash > 0)
  const frozen = b.tick
  step('lk')
  assert.equal(b.tick, frozen)
  ticks(3)
  assert.equal(p.move, 'lp')
  ticks(1)
  assert.equal(p.move, 'lk')
  ticks(5)
  assert.equal(p.combo, 2)
  step('hp')
  ticks(13)
  assert.equal(p.combo, 3)
  assert(q.vy < 0 && b.hitstop > 0)
  ticks(1)
  assert(q.y < 590)
})

test('Every special has a meter gate, a HUD timer and a usable active window', () => {
  const spacing = [
    [410, 110],
    [120, 415],
    [355, 245],
    [350, 115],
    [115, 370],
    [475, 225],
    [130, 420],
    [130, 370],
    [120, 485],
    [210, 420],
    [450, 160, 280, 500],
    [460, 435, 280, 450],
    [400, 145, 235, 400],
  ]
  assert.equal(spacing.length, fighters.length)
  for (const [id, f] of fighters.entries())
    for (const [idx, m] of f.specials.entries()) {
      const { p, q, step, ticks } = duel(id, 0, spacing[id][idx] ?? 280)
      const key = 'abcd'[idx]
      p.meter = m.cost - 1
      step(key)
      assert.equal(p.move, null)
      step()
      p.meter = m.cost
      step(key)
      assert.equal(p.move, key)
      assert.equal(p.meter, 0)
      assert.equal(p.lastSpecial, idx)
      assert.equal(p.specialTimer, 100)
      assert(!('meme' in m) && m.name.length > 0 && m.desc.length > 0)
      if (id === 1 && idx === 0) step('', 'lp')
      ticks(90)
      if (id === 3 && idx === 0) assert(p.x > q.x)
      else if (m.technique === 'rewind') assert(p.rewind > 0)
      else if (m.technique === 'delivery') assert(p.caffeine > 0)
      else if (m.technique === 'boostFeed') assert(p.feedBoost > 0)
      else if (m.technique === 'reviewGate') assert(p.resolveBuff > 0)
      else if (m.technique === 'delegate') assert(p.delegate > 0)
      else if (m.technique === 'mesh') assert(p.mesh > 0)
      else if (m.technique === 'busy') assert.equal(p.specialTimer, 10)
      else assert(q.hp < q.data.hp, m.name)
      if (id === 8 && idx === 0) assert.equal(p.reward, 1)
    }
})

test('Sora strikes six times and drains four 15-point meter pulses', () => {
  const { p, q, ticks, summon } = duel(0)
  q.meter = 80
  summon()
  p.ally!.cooldowns[0] = 250 // isolate entry pulses from GPT's recurring drain
  ticks(17)
  assert.equal(p.drain, 0)
  ticks(1)
  assert.equal(p.drain, 240)
  ticks(47)
  assert.equal(p.combo, 6)
  assert(p.drain > 0)
  ticks(193)
  assert.equal(p.drain, 0)
  assert.equal(p.meter, 64)
  assert(q.meter < 80)
})

test('Claude interrupts after the warning and the crab breaks guard without global silence', () => {
  const { p, q, step, ticks, summon } = duel(1, 0, 350)
  summon()
  ticks(18)
  step('', 'hp')
  assert.equal(q.move, 'hp')
  assert.equal(q.hp, q.maxHp)
  ticks(1)
  assert.equal(q.move, null)
  assert.equal(q.silence, 0)
  ticks(38)
  assert.equal(q.maxHp - q.hp, 185)
  ticks(40)
  assert.equal(q.silence, 0)
  assert.equal(p.assist, 0)
  const guard = duel(1, 0, 350)
  guard.summon()
  guard.ticks(37, '', 'down')
  assert(guard.sounds.includes('block') && guard.sounds.includes('break'))
})

test('Gemini alternates clone positions and accelerates for 300 ticks', () => {
  const { b, p, ticks, summon } = duel(2)
  summon()
  assert.equal(p.haste, 300)
  assert(p.speed > p.data.speed)
  ticks(33)
  assert.deepEqual(
    b.effects.filter((e) => e.kind === 'clone').map((e) => e.dir),
    [1, -1],
  )
  ticks(35)
  assert.equal(p.combo, 7)
  ticks(232)
  assert.equal(p.haste, 0)
})

test('DeepSeek uninterrupted heal or whale counter on interruption', () => {
  const a = duel(3)
  a.p.hp = 400
  a.summon()
  a.ticks(89)
  assert.equal(a.p.hp, 400)
  a.ticks(1)
  assert.equal(a.p.hp, 400 + Math.round(a.p.data.hp * 0.2))
  assert.equal(a.p.meter, 41)
  const c = duel(3)
  c.summon()
  c.step('', 'lp')
  c.ticks(9)
  assert.equal(c.p.hp, c.p.data.hp)
  assert.equal(c.p.meal, 0)
  assert(c.q.hp <= c.q.data.hp - 300)
  assert(c.b.effects.some((e) => e.kind === 'whale'))
})

test('Kimi 240-frame recording replays actual attacks alongside the prism', () => {
  const { b, p, q, ticks, step, summon } = duel(4, 0, 105)
  ticks(20)
  step('lp')
  ticks(30)
  const lost = q.data.hp - q.hp
  const raw = p.data.basics.lp.damage
  assert.equal(lost, Math.round(raw * (1 + p.data.power / 100) * (1 - q.data.defense / 100)))
  // Reset only the opponent position. The past motion must stay recorded.
  q.x = p.x + 100
  q.vx = 0
  q.hp = q.data.hp
  summon()
  ticks(22)
  const before = q.hp
  assert.equal(q.data.hp - before, 109)
  ticks(4)
  // The recorded jab becomes an echo attack, without the human's normal-attack bonus.
  assert.equal(before - q.hp, raw)
  assert.equal(p.combo, 2)
  assert(b.effects.some((e) => e.kind === 'echo'))
  ticks(214)
  assert(!b.effects.some((e) => e.kind === 'echo'))
})

test('Kimi records every strike while slowed to fractional frames', () => {
  const recorded = (key: string, laugh: number) => {
    const { p, ticks, step } = duel(4, 6, 700)
    p.laugh = laugh
    step(key)
    ticks(110)
    return p.trace.flatMap((frame) => frame.events).length
  }
  for (const key of ['lp', 'hp', 'lk', 'hk', 'a', 'b']) {
    const expected = key === 'a' ? 3 : 1
    assert.equal(recorded(key, 0), expected, key)
    assert.equal(recorded(key, 120), expected, key + ' slowed')
  }
})

test('GLM blocks a projectile once, applies Z, then shoots its own lane', () => {
  const { b, p, q, step, ticks, summon } = duel(5, 0, 340)
  summon()
  step('', 'a')
  ticks(25)
  assert(!p.intercept)
  assert.equal(p.hp, p.data.hp)
  assert(q.mark > 0)
  assert.equal(q.data.hp - q.hp, 72)
  const health = q.hp
  ticks(29)
  assert(b.effects.some((e) => e.kind === 'cube'))
  // The moving ally closes the gap before the second cube. Separate the two
  // marked projectiles from its first independent melee attack.
  const cubeDamage = Math.round(21 * 1.25)
  ticks(23)
  assert.equal(health - q.hp, cubeDamage)
  ticks(22)
  assert.equal(health - q.hp, 2 * cubeDamage)
  assert.equal(q.mark, 180)
  assert.equal(p.ally?.contacts, 0)
  ticks(21)
  assert.equal(p.ally?.contacts, 1)
  assert.equal(health - q.hp, 2 * cubeDamage + Math.round(48 * 1.25))
  ticks(179)
  assert.equal(p.follow, 0)
})

test('MiniMax briefly freezes the first contact, then hits only occupants of the frame', () => {
  const a = duel(6, 0, 350)
  a.summon()
  const start = a.q.x
  a.ticks(17)
  assert.equal(a.q.root, 0)
  a.ticks(1)
  assert.equal(a.q.root, 15)
  a.ticks(71)
  assert.equal(a.q.x, start)
  assert.equal(a.q.root, 0)
  a.ticks(2)
  assert(a.q.y < 590)
  const away = duel(6, 0, 1000)
  away.summon()
  away.ticks(100)
  assert.equal(away.q.hp, away.q.data.hp)
})

test('Hunyuan reflects, then empowers exactly one guard-piercing skill', () => {
  const { b, p, q, step, ticks, summon, sounds } = duel(7, 0, 425)
  summon()
  step('', 'a')
  ticks(31)
  assert(b.effects.some((e) => e.kind === 'wave' && e.owner === 0))
  ticks(137)
  // Hold before the ally's swing so this tests ordinary block rather than a perfect guard.
  ticks(12, '', 'down')
  assert.equal(p.reflect, 0)
  assert(p.nextBoost)
  p.meter = 100
  p.x = q.x - 120
  const hp = q.hp
  step('a', 'down')
  // The ally's rising strike is guarded just before the player's empowered strike.
  const startup = p.data.specials[0].startup
  ticks(startup - 1, '', 'down')
  assert(p.ally?.boosted && p.ally.contacts === 1)
  assert(q.guardstun > 0 && sounds.includes('block'))
  assert.equal(hp - q.hp, Math.ceil(82 * 0.075))
  assert.equal(q.fracture, 0)
  const guarded = q.hp
  ticks(1, '', 'down')
  assert(sounds.includes('break'))
  assert.equal(guarded - q.hp, Math.round(p.data.specials[0].damage * 1.4))
  assert.equal(q.fracture, Math.round(90 * (1 - q.data.tenacity / 100)))
  ticks(32 - startup, '', 'down')
  assert.equal(guarded - q.hp, Math.round(p.data.specials[0].damage * 1.4))
  assert(!p.nextBoost)
})

test('MiMo throws three bombs and fires a fourth finishing hit', () => {
  const { p, ticks, summon } = duel(8)
  summon()
  ticks(72)
  assert.equal(p.combo, 4)
  assert.equal(p.pro, 300)
  assert.equal(p.speed, p.data.speed * 1.25)
  ticks(300)
  assert.equal(p.pro, 0)
})

test('Training has infinite time, replenishment and a stationary guard dummy', () => {
  const b = new Battle([0, 0], 'training', 1)
  const [p, q] = b.players
  b.dummy = 1
  const x = q.x
  const idle = () => b.step([new Set(), new Set()])
  for (let i = 0; i < 6200; i++) idle()
  assert.equal(q.x, x)
  assert.equal(p.meter, 100)
  assert.equal(b.time, 99)
  b.dummy = 0
  p.x = q.x - 125
  q.hp = 1
  q.recovery = 120
  b.step([new Set(['hp']), new Set()])
  for (let i = 0; i < 35; i++) idle()
  assert.equal(b.state, 'fight')
  assert.equal(q.hp, 1)
  for (let i = 0; i < 150; i++) idle()
  assert.equal(q.hp, q.data.hp)
  b.resetTraining()
  assert.notEqual(b.players[0], p)
})

test('BO3 awards rounds, resets transient effects and ends with the winner', () => {
  const b = new Battle([0, 1], 'vs', 1)
  for (const [round, side] of [0, 1, 0].entries()) {
    assert.equal(b.round, round + 1)
    assert.equal(b.state, 'intro')
    for (let i = 0; i < 108; i++) b.step([new Set(), new Set()])
    assert.equal(b.state, 'fight')
    assert.equal(b.effects.length, 0)
    b.players[0].x = 600
    b.players[1].x = 710
    b.players[1 - side].hp = 1
    for (let i = 0; i < 10 && b.state === 'fight'; i++) {
      const keys: [Set<string>, Set<string>] = [new Set(), new Set()]
      keys[side].add('lp')
      b.step(keys)
    }
    assert.equal(b.state, 'ko')
    assert.equal(b.winner, side)
    for (let i = 0; i < finishFrames; i++) b.step([new Set(), new Set()])
  }
  assert.deepEqual(b.wins, [2, 1])
  assert.equal(b.state, 'end')
})

test('All AI levels can summon; an aggressive CPU chains ordinary inputs', () => {
  for (const level of [0, 1, 2])
    for (let id = 0; id < fighters.length; id++) {
      const { p, q } = duel(id)
      p.meter = 100
      assert(new CPU(level).act(p, q, []).has('summon'))
    }
  const { b, p, q } = duel(0)
  const cpu = new CPU(2, () => 0.12)
  p.meter = 0
  for (let i = 0; i < 45; i++) {
    const keys = b.hitstop ? p.held : cpu.act(p, q, b.effects)
    b.step([keys, new Set()])
  }
  assert(p.combo >= 3)
})

test('Simultaneous normal attacks trade instead of favoring one controller', () => {
  const { p, q, ticks } = duel()
  ticks(7, 'lp', 'lp')
  assert.equal(p.hp, q.hp)
  assert.equal(p.hp, p.data.hp - p.data.basics.lp.damage)
  assert(p.stun > 0 && q.stun > 0)
})

test('A lethal command throw still settles its target on the ground', () => {
  const { b, q, ticks } = duel(2)
  q.hp = 1
  ticks(56, 'b')
  assert.equal(b.state, 'ko')
  assert.equal(q.pose, 'ko')
  assert.equal(q.y, 590)
})

test('4o agrees once, echoing the next hit at half damage', () => {
  const { p, q, ticks, step } = duel()
  step('c')
  ticks(30)
  assert(q.agree > 0)
  const start = q.hp
  step('lp')
  ticks(14)
  assert.equal(start - q.hp, p.data.basics.lp.damage * 1.5)
  assert.equal(q.agree, 0)
})

test('Claude Code restores the checkpoint position and caps damage rollback', () => {
  const { p, q, ticks, step } = duel(1, 0, 310)
  const x = p.x
  step('c')
  ticks(30, 'right')
  assert(p.rewind > 0)
  p.hp -= 170
  q.x = 1120
  ticks(85, 'right')
  assert(p.x > x + 300)
  ticks(9)
  assert.equal(p.x, x)
  assert.equal(p.hp, p.data.hp - 50)
})

test('Compaction converts available opponent meter into a larger burst', () => {
  const run = (meter: number) => {
    const { p, q, step, ticks } = duel(1, 0, 335)
    q.meter = meter
    p.meter = 60
    step('d')
    ticks(p.data.specials[3].startup + 45)
    return { damage: q.data.hp - q.hp, meter: q.meter }
  }
  assert(run(90).damage > run(0).damage)
  assert(run(90).meter < 90)
})

test('Nano Banana can be jumped over; Veo rewinds only an opponent still inside the frame', () => {
  const trap = duel(2, 0, 320)
  trap.step('c')
  trap.ticks(8)
  trap.step('', 'up right')
  trap.ticks(60, '', 'right')
  assert.equal(trap.q.hp, trap.q.data.hp)
  const video = duel(2, 0, 320)
  video.p.meter = 80
  video.step('d')
  video.ticks(video.p.data.specials[3].startup)
  const start = video.q.x
  video.ticks(8, '', 'right')
  assert(video.q.x > start)
  video.ticks(veoDelay - 8 - 1)
  assert.equal(video.q.hp, video.q.maxHp)
  assert(video.q.x > start)
  video.ticks(1)
  assert.equal(video.q.x, start)
  assert.equal(video.q.maxHp - video.q.hp, video.p.data.specials[3].damage)
  video.ticks(1)
  assert(video.q.y < 590)
  const escaped = duel(2, 0, 320)
  escaped.p.meter = 80
  escaped.step('d')
  escaped.ticks(escaped.p.data.specials[3].startup)
  escaped.ticks(veoDelay, '', 'right')
  assert(escaped.q.x > start + 112)
  assert.equal(escaped.q.hp, escaped.q.maxHp)
})

test('503 caches one hostile projectile and R1 observes enemy actions', () => {
  const shield = duel(3, 0, 510)
  shield.step('c', 'a')
  shield.ticks(44)
  assert.equal(shield.p.hp, shield.p.data.hp)
  assert.equal(shield.p.busy, 0)
  assert.equal(shield.p.meter, 40)
  const beam = duel(3, 0, 510)
  beam.p.meter = 55
  beam.step('d')
  beam.ticks(12)
  beam.step('', 'lp')
  beam.ticks(20)
  beam.step('', 'lk')
  beam.ticks(44)
  assert.equal(beam.q.data.hp - beam.q.hp, beam.p.data.specials[3].damage + 48)
})

test('Moonlight can replay a piercing needle and all three slides', () => {
  const { p, q, b, step, ticks, summon } = duel(4, 0, 470)
  p.meter = 100
  step('c', 'down')
  ticks(p.data.specials[2].startup + 24, '', 'down')
  assert.equal(q.data.hp - q.hp, p.data.specials[2].damage)
  step('d')
  ticks(80)
  summon()
  const seen = new Set<string>()
  for (let i = 0; i < 90; i++) {
    ticks(1)
    for (const e of b.effects) {
      if (e.kind === 'needle' || e.kind === 'slides') seen.add(e.kind + (e.text ?? ''))
    }
  }
  assert.deepEqual([...seen].sort(), ['needle', 'slides1', 'slides2', 'slides3'])
})

test('A coffee order can be stolen; the cursor lifts before throwing', () => {
  const { p, q, step, ticks } = duel(5, 0, 340)
  q.hp -= 135
  step('c')
  ticks(40)
  q.x = p.x
  p.x = 90
  ticks(27)
  assert.equal(q.hp, q.data.hp - 45)
  assert(q.caffeine > 0)
  const drag = duel(5, 0, 440)
  drag.p.meter = 75
  drag.step('d')
  drag.ticks(drag.p.data.specials[3].startup + 33)
  assert(drag.q.y < 500)
  drag.ticks(15)
  assert.equal(drag.q.x, 1218)
})

test('Speech slows startup, Hailuo moves behind the opponent for the finisher', () => {
  const clip = duel(6, 0, 290)
  clip.step('c')
  clip.ticks(40)
  clip.step('', 'hp')
  clip.ticks(8)
  assert.equal(clip.q.moveAge, 6)
  const take = duel(6, 0, 410)
  take.p.meter = 60
  take.step('d')
  take.ticks(36)
  assert(take.p.x > take.q.x)
  assert.equal(take.p.combo, 3)
})

test('A 3D wall stops two projectiles', () => {
  const block = duel(7, 0, 540)
  block.q.meter = 100
  for (let i = 0; i < 3; i++) {
    // Weave an agreement projectile between waves while the wave is cooling down.
    block.step(i === 0 ? 'c' : '', i === 1 ? 'c' : 'a')
    block.ticks(47)
    assert.equal(block.q.sequence, i + 1)
    assert.equal(block.b.effects.find((e) => e.kind === 'mesh')?.durability, i === 0 ? 1 : undefined)
    if (i < 2) assert.equal(block.p.hp, block.p.data.hp)
  }
  assert.equal(block.p.data.hp - block.p.hp, block.q.data.specials[0].damage)
  assert(block.p.fracture > 0)
})

test('Packet rain gives five meter per clean hit, brief early stun and no refund on block', () => {
  for (const guard of ['', 'guard']) {
    const { b, p, q, step, ticks, sounds } = duel(7, 0, 435)
    p.meter = p.data.specials[3].cost
    step('d', guard)
    const damage: number[] = []
    for (let t = 0; t < 100; t++) {
      const hp = q.hp
      ticks(1, '', guard)
      if (q.hp === hp) continue
      damage.push(hp - q.hp)
      if (!guard && damage.length < 5) assert.equal(q.stun, 5)
      assert.equal(p.meter, Math.floor(b.tick / 60) + (guard ? 0 : damage.length * 5))
    }
    if (guard) {
      assert.equal(sounds.filter((s) => s === 'block').length, 5)
      assert.equal(p.meter, Math.floor(b.tick / 60))
    } else {
      assert.deepEqual(damage, [33, 33, 33, 33, 45])
      assert.equal(p.combo, 5)
      assert(q.jam > 0)
    }
  }
})

test('Vacuum sweeps both directions; each RL stack adds one decoding hit', () => {
  const sweep = duel(8, 0, 440)
  sweep.step('c')
  sweep.ticks(59)
  assert.equal(sweep.p.combo, 2)
  for (let stacks = 0; stacks < 4; stacks++) {
    const { p, step, ticks } = duel(8, 0, 340)
    p.meter = 90
    p.reward = stacks
    step('d')
    ticks(p.data.specials[3].startup + 45)
    assert.equal(p.combo, 3 + stacks)
  }
})

test('All new skills behave symmetrically for P2, and respect silence', () => {
  for (let id = 0; id < fighters.length; id++)
    for (const key of ['c', 'd']) {
      const first = duel(id, id, 280)
      const second = duel(id, id, 280)
      first.p.meter = second.q.meter = 100
      first.p.silence = second.q.silence = 12
      first.step(key)
      second.step('', key)
      assert.equal(first.p.move, null)
      assert.equal(second.q.move, null)
      first.ticks(12)
      second.ticks(12)
      first.step(key)
      second.step('', key)
      assert.equal(first.p.move, key)
      assert.equal(second.q.move, key)
      first.ticks(140)
      second.ticks(140)
      assert.equal(first.q.hp, second.p.hp)
      assert.equal(first.p.meter, second.q.meter)
      assert.equal(first.p.specialTimer, 0)
      assert.equal(second.q.specialTimer, 0)
    }
})
