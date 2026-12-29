import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Controls } from '../src/engine/control.ts'
import { Duel } from '../src/net/duel.ts'
import { rulesVersion } from '../src/net/rules.ts'
import { fighters } from '../src/data/fighters.ts'
import { Player } from '../src/engine/battle.ts'
import { finishFrames } from '../src/engine/finish.ts'
import { directionMoves } from '../src/engine/directions.ts'
import type { Link } from '../src/net/link.ts'
import { roundVictory, type RoundVictory } from '../src/ui/victory-data.ts'

function pair() {
  const sounds: string[][] = [[], []],
    wins = [0, 0]
  const outgoing = ['', '']
  const errors: string[] = []
  const teams: number[][] = []
  const links = [0, 1].map(
    (side) =>
      ({
        side,
        route: 'relay',
        ping: 168,
        send(data: string) {
          outgoing[side] = data
        },
      }) as Link,
  )
  const players = links.map(
    (link) =>
      new Duel(link, {
        play(s) {
          sounds[link.side].push(s)
        },
        choose() {},
        done() {
          wins[link.side]++
        },
        run(b, stage) {
          teams.push([b.players[0].id, b.players[1].id, stage])
        },
        error(e) {
          errors.push(e)
        },
      }),
  )
  const sync = () => {
    const [a, b] = outgoing
    players[0].receive(b)
    players[1].receive(a)
  }
  return { outgoing, sounds, wins, errors, teams, links, players, sync }
}
test('A jab starts on the very tick sampled and reaches the peer next tick, even if ping spikes', () => {
  const { players, links, errors, sync } = pair()
  for (const link of links) {
    link.route = 'direct'
    link.ping = 6
  }
  players.forEach((d, i) => d.pick(i, 0, true))
  sync()
  for (const d of players) d.battle!.state = 'fight'
  for (let i = 0; i < 48; i++) {
    if (i === 20) links[0].ping = 380
    if (i === 24) links[0].ping = 5
    for (const [side, d] of players.entries()) {
      d.step(() => [new Set((side === 0 ? i === 0 : i === 21) ? ['lp'] : []), new Set<string>()])
      assert.equal(d.me.played, i)
      if (i === (side === 0 ? 0 : 21)) {
        const local = d.battle!.players[side]
        assert.equal(local.move, 'lp')
        assert.equal(local.moveAge, 0)
      }
      if (i === 1 || i === 22) {
        const fighter = d.battle!.players[i === 1 ? 0 : 1]
        assert.equal(fighter.move, 'lp')
        assert.equal(fighter.moveAge, 1)
      }
    }
    sync()
  }
  assert.deepEqual(errors, [])
})

test('The early player sheds extra input lag after a late start by the other peer', () => {
  const { players, links, errors, sync } = pair()
  for (const link of links) {
    link.route = 'direct'
    link.ping = 5
  }
  players.forEach((d, i) => d.pick(i, 0, true))
  sync()
  for (let i = 0; i < 90; i++) {
    players[0].step(() => [new Set(), new Set()])
    if (i >= 9) players[1].step(() => [new Set(), new Set()])
    sync()
  }
  for (const { me } of players) assert.equal(me.start + me.keys.length - me.played, 1)
  assert.deepEqual(errors, [])
})

test('Relay stalls stop at a bounded horizon and direct recovery never fast-forwards the picture', () => {
  const { players, links, errors, sync } = pair()
  players.forEach((d, i) => d.pick(i, 0, true))
  sync()
  for (let i = 0; i < 220; i++) {
    if (i === 80)
      for (const link of links) {
        link.route = 'direct'
        link.ping = 5
      }
    for (const d of players) {
      const before = d.battle!.tick
      d.step(() => [new Set(), new Set()])
      // A whole batch can be confirmed without advancing the visible simulation.
      assert.ok(d.battle!.tick - before <= 2)
      if (i === 79) assert.equal(d.battle!.tick - d.me.played, 36)
      const queue = d.me.start + d.me.keys.length - d.me.played
      if (i > 180) assert.equal(queue, 1)
    }
    if (i >= 80 || (i < 40 && i % 12 === 0)) sync()
  }
  assert.deepEqual(errors, [])
})
test('Relay drops intermediate updates, switches to direct and resumes without losing inputs', () => {
  const { teams, players, links, errors, sync } = pair()
  players[1].pick(2, 0, true)
  players[0].pick(0, 2, true)
  sync()
  assert.deepEqual(teams, [
    [0, 2, 2],
    [0, 2, 2],
  ])
  for (let i = 1; i < 3300; i++) {
    for (const [seat, d] of players.entries()) {
      if (i === 800) {
        links[seat].route = 'direct'
        links[seat].ping = 47
      }
      if (i === 1950) {
        links[seat].route = 'relay'
        links[seat].ping = 130
      }
      d.step(() => [
        new Set(i % 241 === 0 ? ['a'] : i % 353 === 0 ? ['hp'] : [seat === 0 ? 'right' : 'left']),
        new Set<string>(),
      ])
    }
    if (i < 800 ? i % 12 === 0 : i < 1950 ? i % 2 === 0 : i > 2050 && i % 15 === 0) sync()
  }
  sync()
  assert.deepEqual(errors, [])
  assert.ok(players[0].me.played > 2800)
  assert.ok(Math.abs(players[0].me.played - players[1].me.played) < 20)
  assert.ok(
    players[0].me.checks.some(([n, sum]) => players[1].me.checks.some(([m, s]) => m === n && s === sum)),
  )
})
test('A vote to change fighters starts selection on both peers even when a vote packet is coalesced', () => {
  const {
    players: [a, b],
    errors,
    sync,
  } = pair()
  a.pick(2, 1, true)
  b.pick(7, 0, true)
  sync()
  a.battle!.state = 'end'
  b.battle!.state = 'end'
  a.vote(true)
  sync()
  b.vote(false)
  sync()
  sync()
  assert.equal(a.me.game, 1)
  assert.equal(b.me.game, 1)
  assert.ok(!a.battle && !b.battle)
  a.pick(8, 2, true)
  b.pick(5, 0, true)
  sync()
  assert.equal(a.me.stage, 2)
  assert.equal(b.me.stage, 2)
  assert.deepEqual(errors, [])
})
test('Malformed peer data and inconsistent results stop the game cleanly', () => {
  const { players, errors } = pair()
  players[0].receive(JSON.stringify({ ...players[1].me, keys: [-42] }))
  assert.equal(errors.length, 1)
  const b = pair()
  b.players[0].me.checks = [[90, 'different']]
  b.players[1].me.checks = [[90, 'results']]
  b.players.forEach((d) => d.pick(1, 2, true))
  b.sync()
  assert.equal(b.errors.length, 2)
})

test('Rooms with older attack timing or network rules cannot start a mixed-version match', () => {
  for (let v = 1; v < rulesVersion; v++) {
    const { players, errors } = pair()
    players[0].pick(0, 0, true)
    players[0].receive(JSON.stringify({ ...players[1].me, ready: true, v }))
    assert.equal(players[0].battle, undefined)
    assert.match(errors[0], /版本/)
  }
})

test('Every fighter can lock in on either side or mirror, and invalid IDs cannot enter a duel', () => {
  for (const { id } of fighters) {
    const rival = (id + 1) % fighters.length
    for (const ids of [[id, rival], [rival, id], [id, id]]) {
      const { players, errors, sync, teams } = pair()
      players.forEach((d, i) => d.pick(ids[i], 2, true))
      sync()
      assert.deepEqual(errors, [])
      assert.deepEqual(teams, [ids.concat(2), ids.concat(2)])
    }
  }
  for (const change of [
    { pick: -1 }, { pick: 9.5 }, { pick: '9' }, { pick: fighters.length }, { mate: fighters.length },
  ]) {
    const { players: [host, guest], errors } = pair()
    host.pick(0, 0, true)
    host.receive(JSON.stringify({ ...guest.me, ...change, ready: true }))
    assert.equal(host.battle, undefined)
    assert.match(errors[0], /版本/)
  }
})

test('Invalid local picks preserve the last roster entry chosen as a CPU teammate', () => {
  const last = fighters.length - 1
  const { players: [host, guest], sync, errors } = pair()
  host.team(true, last)
  host.team(false, fighters.length)
  host.pick(fighters.length, 0, true)
  assert.equal(host.me.ready, false)
  host.pick(1, 0, true)
  guest.pick(2, 0, true)
  sync()
  assert.deepEqual(errors, [])
  for (const d of [host, guest]) assert.equal(d.battle!.mates![0].id, last)
})

test('Escape timers and health remain synchronized across a batched relay and direct link', () => {
  for (const route of ['direct', 'relay'] as const) {
    const { players, links, errors, sync } = pair()
    for (const link of links) link.route = route
    players.forEach((d, i) => d.pick(i ? 8 : 0, 0, true))
    sync()
    for (const { battle } of players) {
      battle!.state = 'fight'
      battle!.players[0].x = 350
      battle!.players[1].x = 470
    }
    for (let t = 0; t < 225; t++) {
      players[0].step(() => [new Set(t === 0 || t === 15 ? ['lp'] : []), new Set()])
      players[1].step(() => [new Set(t >= 6 && t < 42 ? ['right'] : []), new Set()])
      if (route === 'direct' || t % 8 === 0) sync()
    }
    for (const d of players) {
      const target = d.battle!.players[1]
      assert.equal(target.escapes, 1)
      assert.equal(target.hp, 1816)
      assert.equal(target.protection, 0)
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(players[0].me.checks, players[1].me.checks)
  }
})

test('Batched inputs restore a missed parry before showing KO, without replaying the jab cue', () => {
  const { players, sync, errors, sounds } = pair()
  players.forEach((d) => d.pick(0, 0, true))
  sync()
  for (const d of players) {
    const b = d.battle!
    b.state = 'fight'
    b.players[0].x = 350
    b.players[1].x = 470
    b.players[1].hp = 1
  }
  for (let t = 0; t < 120; t++) {
    players[0].step(() => [new Set(t === 0 ? ['lp'] : []), new Set()])
    players[1].step(() => [new Set(t < 18 ? ['guard'] : []), new Set()])
    if (t >= 13 && t % 2 === 1) sync()
    for (const d of players) {
      assert.equal(d.battle!.state, 'fight')
      assert.equal(roundVictory(d.battle!), undefined)
    }
  }
  for (const [i, d] of players.entries()) {
    assert.equal(d.battle!.players[1].hp, 1)
    assert.equal(sounds[i].filter((s) => s === 'jab').length, 1)
    assert.equal(sounds[i].filter((s) => s === 'perfect').length, 1)
    assert.equal(d.battle!.finisher, undefined)
    assert(!sounds[i].some((s) => s === 'ko' || s.startsWith('finish')))
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(players[0].me.checks, players[1].me.checks)
})

test('A late guard undoes the predicted loss of both Muse buffs to Lauren’s slash', () => {
  const { players, sync, errors } = pair()
  players[0].pick(10, 0, true)
  players[1].pick(11, 0, true)
  sync()
  for (const duel of players) {
    const battle = duel.battle!
    battle.state = 'fight'
    const [lauren, wang] = battle.players
    lauren.x = 560
    wang.x = 700
    wang.delegate = 180
    wang.museShield = 300
  }
  for (let t = 0; t < 96; t++) {
    players[0].step(() => [new Set(!t ? ['b'] : []), new Set()])
    players[1].step(() => [new Set(t >= 8 && t < 20 ? ['guard'] : []), new Set()])
    if (t === 15) {
      const predicted = players[0].battle!.players[1]
      assert.equal(predicted.delegate + predicted.museShield, 0)
      assert.ok(predicted.fracture > 0)
    }
    if (t >= 15) sync()
  }
  for (const duel of players) {
    const wang = duel.battle!.players[1]
    assert.ok(wang.delegate > 0 && wang.museShield > 0)
    assert.equal(wang.fracture, 0)
    assert.equal(wang.hp, wang.maxHp)
    assert.ok(duel.me.played >= 90)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(players[0].me.checks, players[1].me.checks)
})

test('Alternating browser paints do not make both peers speed through the finisher', () => {
  const { players, sync, errors } = pair()
  players.forEach((d, i) => d.pick(i, 0, true))
  sync()
  for (const d of players) {
    const b = d.battle!
    b.state = 'fight'
    b.players[0].x = 350
    b.players[1].x = 470
    b.players[1].hp = 1
  }
  const shown = [0, 0]
  const cards: (RoundVictory | undefined)[] = []
  const ages: number[][] = [[], []]
  for (let t = 0; t < finishFrames + 45; t++) {
    for (const [side, d] of players.entries()) {
      d.step(() => [new Set(!side && !t ? ['lp'] : []), new Set()])
      // Direct delivery between two 60 Hz paints can look like a one-tick lead.
      sync()
      if (d.battle!.finisher) shown[side]++
      const card = roundVictory(d.battle!, cards[side])
      cards[side] = card
      if (card) {
        assert.equal(card.win.lead, 0)
        ages[side].push(card.age)
      }
    }
  }
  for (const frames of shown) assert.ok(Math.abs(frames - finishFrames) <= 2, String(frames))
  for (const ticks of ages) {
    // The final 30 ticks overlap the intro, where a peer may catch up by
    // one extra tick every fifth paint. It must never rewind the portrait.
    assert.equal(ticks[0], 0)
    assert.ok(ticks.length >= 84 && ticks.length <= 90)
    assert.ok(ticks.at(-1)! >= 88)
    assert.ok(ticks.every((age, i) => !i || age > ticks[i - 1]))
  }
  assert.deepEqual(errors, [])
})

test('A real KO and result are committed exactly once across a high-jitter match', () => {
  const { players, sync, errors, wins, sounds } = pair()
  players.forEach((d, i) => d.pick(i ? 0 : 3, 0, true))
  sync()
  for (const d of players) {
    const b = d.battle!
    b.state = 'fight'
    b.wins[0] = 1
    b.players[0].x = 350
    b.players[1].x = 470
    b.players[1].hp = 1
  }
  for (let t = 0; t < finishFrames + 100; t++) {
    players[0].step(() => [new Set(!t ? ['lp'] : []), new Set()])
    players[1].step(() => [new Set(), new Set()])
    if (t % 17 === 16) sync()
    if (t < finishFrames) assert.deepEqual(wins, [0, 0])
    if (t < 17) {
      assert.deepEqual(
        players.map((d) => d.battle!.state),
        ['fight', 'fight'],
      )
      assert(!sounds.flat().some((s) => s === 'ko' || s.startsWith('finish')))
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(wins, [1, 1])
  for (const [i, d] of players.entries()) {
    assert.equal(d.battle!.state, 'end')
    assert.equal(d.me.played, 1 + d.battle!.players[0].data.basics.lp.startup + finishFrames)
    assert.deepEqual(d.battle!.wins, [2, 0])
    assert.equal(d.battle!.finisher, d.battle!.players[0])
    assert.deepEqual(sounds[i].filter((s) => s === 'ko' || s.startsWith('finish')), ['finish3'])
  }
  assert.deepEqual(players[0].me.checks, players[1].me.checks)
  assert.equal(players[0].battle!.winner, 0)
})

test('Local movement and rapid taps stay responsive across a 300 ms mailbox gap', () => {
  const { players, sync, errors } = pair()
  players.forEach((d) => d.pick(0, 0, true))
  sync()
  for (const d of players) d.battle!.state = 'fight'
  for (let t = 0; t < 180; t++) {
    for (const [side, d] of players.entries()) {
      const p = d.battle!.players[side],
        prev = p.x
      d.step(() => [new Set(t < 18 ? [side ? 'left' : 'right'] : t === 18 ? ['lp'] : []), new Set()])
      if (t < 18) assert.equal(Math.round(Math.abs(p.x - prev) * 10), 56)
      if (t === 18) assert.equal(p.move, 'lp')
    }
    if (t % 18 === 17) sync()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(players[0].me.checks, players[1].me.checks)
  assert.deepEqual(
    players[0].battle!.players.map((p) => p.x),
    players[1].battle!.players.map((p) => p.x),
  )
})

test('A delayed walk is eased visually at range without changing either hitbox', () => {
  const { players, sync, errors } = pair()
  players.forEach((d) => d.pick(0, 0, true))
  sync()
  for (const d of players) d.battle!.state = 'fight'
  const remote = players[0].battle!.players[1],
    start = remote.x
  for (let t = 0; t < 39; t++) {
    players[0].step(() => [new Set(), new Set()])
    players[1].step(() => [new Set(t < 19 ? ['left'] : []), new Set()])
    if (t >= 17) sync()
    if (t === 18) {
      assert.equal(remote.x, players[1].battle!.players[1].x)
      assert.ok(start - remote.x > 90)
      const visible = remote.x + players[0].remoteOffset.x
      assert.ok(visible < start && visible > start - 40)
      assert.equal(players[1].remoteOffset.x, 0)
    }
  }
  assert.equal(players[0].remoteOffset.x, 0)
  assert.equal(remote.x, players[1].battle!.players[1].x)
  assert.deepEqual(errors, [])
})

test('Depth input is instant locally, predicted while held, and eased after a late correction', () => {
  for (const direction of ['north', 'south']) {
    const {
      players: [a, b],
      sync,
      errors,
    } = pair()
    a.pick(0, 0, true)
    b.pick(0, 0, true)
    sync()
    a.battle!.state = b.battle!.state = 'fight'
    const remote = a.battle!.players[1],
      local = b.battle!.players[1]
    const sign = direction === 'north' ? -1 : 1
    for (let t = 0; t < 40; t++) {
      a.step(() => [new Set(), new Set()])
      b.step(() => [new Set(), new Set(t < 4 ? [direction] : [])])
      if (t === 0) assert.ok(sign * local.z > 0)
      if (t === 2) assert.equal(remote.z, local.z)
      if (t === 11) assert.ok(sign * (remote.z - local.z) > 15)
      if (t === 12) {
        assert.equal(remote.z, local.z)
        assert.ok(sign * a.remoteOffset.z > 0)
        assert.equal(b.remoteOffset.z, 0)
      }
      if (t === 0 || t >= 11) sync()
    }
    assert.equal(a.remoteOffset.z, 0)
    assert.deepEqual(errors, [])
  }
})

test('Only the host selects team mode, even when the guest locks first or the mailbox skips a packet', () => {
  const last = fighters.length - 1
  const {
    players: [host, guest],
    sync,
    errors,
  } = pair()
  assert.equal(host.me.team, false)
  assert.equal(guest.me.mate, -1)
  guest.team(true, 3)
  assert.equal(guest.me.team, false)
  guest.pick(3, 0, true)
  assert.equal(guest.me.mate, 4)
  guest.team(false, 2)
  sync()
  host.pick(last, 2)
  host.team(true, last)
  assert.equal(host.me.mate, 0)
  host.pick(last, 2, true)
  host.team(false, 7)
  sync()
  const checkTeams = () => {
    for (const d of [host, guest]) {
      assert.equal(d.me.team, true)
      assert.deepEqual(
        d.battle!.players.map((p) => p.id),
        [last, 3],
      )
      assert.deepEqual(
        d.battle!.mates?.map((p) => p.id),
        [0, 4],
      )
    }
  }
  checkTeams()
  for (const repick of [false, true]) {
    host.battle!.state = guest.battle!.state = 'end'
    host.vote(repick)
    sync()
    guest.vote(false)
    sync()
    sync()
    assert.equal(host.me.mate, 0)
    assert.equal(guest.me.mate, 4)
    if (repick) {
      host.pick(last, 2, true)
      guest.pick(3, 0, true)
      sync()
    }
    checkTeams()
  }
  assert.deepEqual(errors, [])
})

test('Network selection rejects invalid masks and mode or teammate changes after lock', () => {
  for (const change of [
    { keys: [1 << 17] },
    { mate: fighters.length },
    { mate: 0 },
    { team: 1 },
    { team: true },
    { mate: 4 },
  ]) {
    const {
      players: [host, guest],
      sync,
      errors,
    } = pair()
    host.pick(0, 1, true)
    sync()
    guest.receive(JSON.stringify({ ...host.me, ...change }))
    assert.equal(errors.length, 1)
    assert.equal(guest.battle, undefined)
  }
})

test('Fast rematches reject a changed teammate even if both votes are coalesced', () => {
  const {
    players: [host, guest],
    sync,
    errors,
  } = pair()
  host.team(true, 2)
  host.pick(0, 1, true)
  guest.pick(1, 1, true)
  sync()
  host.battle!.state = guest.battle!.state = 'end'
  guest.vote(false)
  sync()
  host.vote(false)
  guest.receive(JSON.stringify({ ...host.me, mate: 4 }))
  assert.match(errors[0], /选人状态异常/)
  assert.equal(guest.battle, undefined)
})

test('Default AI teammates and summoned actors stay synchronized through repeated delayed depth inputs', () => {
  const { players, sync, errors } = pair()
  players[0].team(true, -1)
  players.forEach((d, i) => d.pick(i ? 8 : 1, 0, true))
  sync()
  for (const d of players) {
    assert.deepEqual(
      d.battle!.mates?.map((p) => p.id),
      [2, 9],
    )
    d.battle!.state = 'fight'
    d.battle!.players[0].meter = 100
  }
  for (let t = 0; t < 550; t++) {
    for (const [i, d] of players.entries()) {
      const moving = (t + i * 8) % 48 < 24 ? 'south' : 'north'
      const action = !t && !i ? 'summon' : t % 47 === 0 ? 'lp' : t % 83 === 20 ? 'a' : i ? 'left' : 'right'
      d.step(() => [new Set([moving, action]), new Set()])
    }
    if (t % 13 === 12 || t >= 540) sync()
  }
  assert.deepEqual(errors, [])
  assert.ok(players[0].me.played >= 540)
  assert.equal(players[0].me.checks.length, 4)
  assert.deepEqual(players[0].me.checks, players[1].me.checks)
})

test('After a team knockout, the surviving pilot takes depth inputs and receives remote smoothing', () => {
  const {
    players: [host, guest],
    sync,
    errors,
  } = pair()
  host.team(true, 2)
  host.pick(0, 0, true)
  guest.pick(1, 0, true)
  sync()
  for (const d of [host, guest]) {
    const b = d.battle!
    b.state = 'fight'
    b.players[1].hp = 0
    d.step(() => [new Set(), new Set()])
    assert.equal(b.mates![1].pilot, 1)
    assert.equal(d.remoteOffset.z, 0)
  }
  sync()
  const start = guest.battle!.mates![1].z
  for (let t = 0; t < 12; t++) {
    host.step(() => [new Set(), new Set()])
    guest.step(() => [new Set(['south']), new Set()])
    if (t === 10) sync()
  }
  assert.equal(host.battle!.mates![1].z, guest.battle!.mates![1].z)
  assert.ok(guest.battle!.mates![1].z > start + 15)
  assert.ok(host.remoteOffset.z < 0)
  assert.deepEqual(errors, [])
})

test('Confirmed checks detect divergence in depth, cooldowns, status effects, pilot and summon state', () => {
  for (const change of [
    (p: Player) => p.z++,
    (p: Player) => (p.sprinting = true),
    (p: Player) => (p.heading = p.heading === 1 ? -1 : 1),
    (p: Player) => (p.guard = true),
    (p: Player) => (p.guardTap = 4),
    (p: Player) => (p.guardstun = 4),
    (p: Player) => (p.controlGuard = 90),
    (p: Player) => p.freeTicks++,
    (p: Player) => p.pressureMoves++,
    (p: Player) => p.consecutiveJabs++,
    (p: Player) => p.lastSource++,
    (p: Player) => (p.crouch = true),
    (p: Player) => p.held.add('guard'),
    (p: Player) => p.cooldowns[1]++,
    (p: Player) => (p.slow = 7),
    (p: Player) => (p.feedBoost = 180),
    (p: Player) => (p.museShield = 300),
    (p: Player) => (p.delegate = 180),
    (p: Player) => (p.fracture = 7),
    (p: Player) => (p.jam = 7),
    (p: Player) => (p.pilot = 1),
    (p: Player) => p.ally!.hp--,
    (p: Player) => p.ally!.z++,
    (p: Player) => p.ally!.cast++,
    (p: Player) => p.ally!.cooldowns[0]++,
    (p: Player) => (p.banned = true),
    (p: Player) => (p.ward = 90),
    (p: Player) => (p.reflect = 90),
    (p: Player) => (p.mark = 90),
    (p: Player) => (p.directional = directionMoves.north.hp),
    (p: Player) => p.buffer.push({ key: 'hp', direction: 'back', until: 21 }),
  ]) {
    const { players, sync, errors } = pair()
    players.forEach((d, i) => d.pick(i, 0, true))
    sync()
    for (const d of players) {
      const b = d.battle!
      b.step = () => {}
      b.players[0].ally = new Player(1, 0)
    }
    change(players[0].battle!.players[0])
    for (let t = 0; t < 91; t++) {
      for (const d of players) d.step(() => [new Set(), new Set()])
      sync()
    }
    assert.match(errors[0], /战况不一致/)
  }
})

test('Full teams with four summons fit the mailbox and detect a changed AI teammate', () => {
  const { players, sync, errors } = pair()
  players[0].team(true, 2)
  players.forEach((d, i) => d.pick(i, 0, true))
  sync()
  for (const d of players) {
    const b = d.battle!
    b.step = () => {}
    for (const p of [...b.players, ...b.mates!]) p.ally = new Player(1, p.index)
  }
  for (let t = 0; t < 181; t++) {
    if (t === 91) {
      assert.deepEqual(errors, [])
      assert.equal(players[0].me.checks[0][0], 90)
      players[0].battle!.mates![1].hp--
    }
    for (const d of players) d.step(() => [new Set(), new Set()])
    sync()
  }
  assert.match(errors[0], /战况不一致/)
})

test('Delayed inputs replay a summon and its automatic ward with one summon sound and no dialogue', () => {
  const { players, sync, sounds, errors } = pair()
  players[0].pick(1, 0, true)
  players[1].pick(0, 0, true)
  sync()
  for (const d of players) {
    const b = d.battle!
    b.state = 'fight'
    b.players[0].meter = 100
  }
  for (let t = 0; t < 280; t++) {
    players[0].step(() => [new Set(t === 0 ? ['summon'] : []), new Set()])
    // The second player initially predicts a sidestep, then receives
    // the cut-in. Keep correcting the target while Claude charges.
    players[1].step(() => [new Set(t % 46 < 23 ? ['south'] : ['north']), new Set()])
    if (t % 13 === 12 || t >= 265) sync()
  }
  assert.deepEqual(errors, [])
  for (const [side, duel] of players.entries()) {
    const owner = duel.battle!.players[0]
    assert.equal(owner.ally?.id, 1)
    assert.ok(owner.ward > 0)
    assert.equal(sounds[side].filter((s) => s === 'summon').length, 1)
    assert.ok(sounds[side].includes('special'))
    assert.ok(sounds[side].includes('perfect'))
    assert.ok(!sounds[side].some((s) => /^(voice|caption):/.test(s)))
  }
  assert.deepEqual(players[0].me.checks, players[1].me.checks)
  assert.equal(players[0].battle!.players[0].ward, players[1].battle!.players[0].ward)
})

test('Duel predicts each eight-way sprint and restores the exact guard press after dropped snapshots', () => {
  for (const [x, z] of [
    [-1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
    [1, 0],
    [1, -1],
    [0, -1],
    [-1, -1],
  ]) {
    const { players, errors, sync } = pair()
    players.forEach((d) => d.pick(0, 0, true))
    sync()
    for (const d of players) d.battle!.state = 'fight'
    const controls = new Controls()
    // Mix the two physical key layouts on a single device.
    controls.set('ShiftLeft', true)
    if (x) controls.set(x > 0 ? 'ArrowRight' : 'ArrowLeft', true)
    if (z) controls.set(z > 0 ? 'ArrowDown' : 'ArrowUp', true)
    const start = players[0].battle!.players[1].x
    const [remote, local] = players.map((d) => d.battle!.players[1])
    for (let t = 0; t < 94; t++) {
      if (t === 5 || t === 24) controls.clear()
      if (t === 5) controls.set('Space', true)
      if (t === 15) controls.set('KeyS', true)
      players[0].step(() => [new Set(), new Set()])
      players[1].step(() => controls.frame())
      // Drop the first switch to guard, the stance change, then the release.
      if (t === 0 || t === 10 || t === 19 || t >= 28) sync()
      if (t === 4) {
        assert.ok(local.sprinting && remote.sprinting)
        assert.ok(!local.guard && !remote.guard)
        assert.equal(Math.sign(remote.x - start), x)
        assert.equal(Math.sign(remote.z), z)
        assert.deepEqual([remote.x, remote.z, remote.look], [local.x, local.z, local.look])
      }
      if (t === 8) assert.ok(remote.sprinting && local.guard)
      if (t === 11) {
        assert.ok(remote.guard && !remote.sprinting && !remote.crouch)
        assert.deepEqual([remote.x, remote.z, remote.guardTap], [local.x, local.z, local.guardTap])
      }
      if (t === 17) assert.ok(remote.guard && !remote.crouch && local.crouch)
      if (t === 21) assert.ok(remote.guard && remote.crouch)
      if (t === 26) assert.ok(remote.guard && !local.guard)
      if (t === 30) assert.ok(!remote.guard && !remote.crouch)
    }
    assert.deepEqual(errors, [])
    assert.equal(players[0].me.checks[0][0], 90)
    assert.deepEqual(players[0].me.checks, players[1].me.checks)
  }
})

test('A delayed chain breaks at the same tick on both clients and the defender can punish', () => {
  for (const route of ['direct', 'relay'] as const) {
    const { players, links, errors, sync } = pair()
    for (const link of links) link.route = route
    players[0].pick(5, 0, true)
    players[1].pick(1, 0, true)
    sync()
    for (const d of players) {
      const b = d.battle!
      b.state = 'fight'
      b.players[0].x = 400
      b.players[1].x = 800
    }
    const started = [-1, -1]
    for (let frame = 0; frame <= 136; frame++) {
      players[0].step(() => [new Set(frame === 0 ? ['a'] : []), new Set()])
      players[1].step(() => [new Set(frame === 99 ? ['lp'] : []), new Set()])
      if (route === 'direct' || frame % 8 === 7) sync()
      players.forEach((d, i) => {
        if (d.battle!.players[1].controlGuard === 90) started[i] = d.battle!.tick
      })
    }
    assert.ok(started[0] > 42)
    assert.equal(started[0], started[1])
    for (const d of players) {
      const [p, q] = d.battle!.players
      assert.ok(p.hp < p.maxHp && q.hp < q.maxHp)
      assert.ok(q.controlGuard && !q.locked && q.escapes === 1)
    }
    assert.deepEqual(players[0].me.checks, players[1].me.checks)
    assert.deepEqual(errors, [])
  }
})
