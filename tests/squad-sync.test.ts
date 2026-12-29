import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checksum, decode, heldMask, mask, maxMask, rulesVersion } from '../src/net/rules.ts'
import { SquadSync } from '../src/net/squad-sync.ts'
import { fighters } from '../src/data/fighters.ts'
import { activePair } from '../src/ui/active-pair.ts'
import { roundVictory, type RoundVictory } from '../src/ui/victory-data.ts'

const seats = [0, 1, 2, 3]
const idle = (): [Set<string>, Set<string>] => [new Set(), new Set()]

function room(occupied = seats, picks = [0, 8, 4, 1]) {
  const out: string[] = []
  const errors: string[] = []
  const finished = [0, 0, 0, 0]
  const cues: string[][] = [[], [], [], []]
  const humans = seats.map((i) => occupied.includes(i))
  const clients = occupied.map(
    (seat) =>
      new SquadSync(
        { game: 1, stage: 2, seat, ids: picks, humans },
        {
          send(raw) {
            out[seat] = raw
          },
          run(battle, stage) {
            assert.equal(stage, 2)
            assert.deepEqual(
              battle.roster.map((p) => p.id),
              picks,
            )
            assert.deepEqual(
              battle.roster.map((p) => p.pilot),
              humans.map((h, i) => (h ? i : undefined)),
            )
          },
          done() {
            finished[seat]++
          },
          play(cue) {
            cues[seat].push(cue)
          },
          error(msg) {
            errors.push(msg)
          },
        },
      ),
  )
  const sync = () => {
    for (const client of clients) {
      for (const seat of occupied) if (seat !== client.seat) client.receive(seat, out[seat])
    }
  }
  const cycle = () => {
    for (const client of clients) client.step(idle)
    sync()
  }
  return { clients, cues, errors, out, finished, sync, cycle }
}

test('Digit boundaries distinguish different lineups before the first simulated frame', () => {
  // Both used to produce "10102" when serialized without separators.
  const first = room(seats, [1, 0, 10, 2])
  const other = room(seats, [10, 1, 0, 2])
  first.clients[0].receive(1, other.out[1])
  assert.match(first.errors[0], /阵容/)
  assert.equal(first.clients[0].played, 0)
})

test('Late summons retain their owners with identical two-digit picks and CPU stand-ins', () => {
  for (const { id } of fighters.slice(10)) {
    for (const occupied of [seats, [0, 1]]) {
      const { clients, errors, sync, out } = room(occupied, [id, id, id, id])
      for (const c of clients) {
        c.battle.state = 'fight'
        c.battle.roster[0].meter = 100
      }
      for (let t = 0; t < 186; t++) {
        for (const c of clients) c.step(() => (c.seat === 0 && !t ? [new Set(['summon']), new Set()] : idle()))
        if (t >= 15) sync()
      }
      assert.deepEqual(errors, [])
      for (const c of clients) {
        const [owner, mirror] = c.battle.roster
        assert.equal(owner.ally?.id, id)
        assert.equal(mirror.ally, undefined)
        assert.ok(c.played >= 180)
        assert.equal(checksum(c.battle), checksum(clients[0].battle))
        assert.deepEqual(JSON.parse(out[c.seat]).checks, JSON.parse(out[0]).checks)
      }
    }
  }
})

test('The tenth fighter works in human and CPU slots, with old clients and invalid lineups rejected', () => {
  for (const occupied of [seats, [0, 1]]) {
    const { clients, errors, out, sync } = room(occupied, [9, 0, 4, 9])
    for (const c of clients) c.battle.state = 'fight'
    for (let t = 0; t < 110; t++) {
      for (const c of clients) c.step(() => (c.seat === 0 && t === 0 ? [new Set(['c']), new Set()] : idle()))
      // Let other clients predict past the start of the traffic boost.
      if (t >= 15) sync()
    }
    assert.deepEqual(errors, [])
    for (const c of clients) {
      assert.ok(c.battle.players[0].feedBoost > 0)
      assert.equal(checksum(c.battle), checksum(clients[0].battle))
    }
    const stale = JSON.parse(out[1])
    stale.rules = stale.rules.replace(/^s\d+\//, 's' + (rulesVersion - 1) + '/')
    clients[0].receive(1, JSON.stringify(stale))
    assert.match(errors[0], /版本/)
  }
  for (const id of [-1, 9.5, fighters.length]) {
    assert.throws(() => room(seats, [9, 0, 4, id]), /fighter slots/)
  }
})

test('Four independent seats attack immediately and a single late peer does not hold back the others', () => {
  const { clients, errors, out, sync, cycle } = room()
  const moves = ['lp', 'hp', 'lk', 'hk']
  for (const c of clients) {
    c.battle.state = 'fight'
    c.step(() => [new Set(), new Set([moves[c.seat]])])
    const roster = c.battle.roster
    assert.equal(roster[c.seat].move, moves[c.seat])
    assert.equal(roster.filter((p) => p.move).length, 1)
    assert.equal(c.played, 0)
  }
  clients[0].receive(1, out[1])
  clients[0].receive(2, out[2])
  for (const c of clients) c.step(idle)
  assert.equal(clients[0].played, 0)
  assert.deepEqual(
    clients[0].battle.roster.map((p) => p.move),
    ['lp', 'hp', 'lk', null],
  )
  sync()
  cycle()
  for (const c of clients) {
    assert.equal(c.played, 2)
    assert.deepEqual(
      c.battle.roster.map((p) => p.move),
      moves,
    )
    assert.deepEqual(c.offsets[c.seat], { x: 0, y: 0, z: 0 })
  }
  assert.deepEqual(errors, [])
})

test('One suspended ally stalls at the prediction limit, then catches up despite stale relay snapshots', () => {
  const { clients, errors, out, cycle, sync } = room()
  const paused = clients[3]
  const old = out.slice()
  for (let tick = 0; tick < 115; tick++) {
    for (const client of clients.slice(0, 3)) client.step(idle)
    sync()
  }
  assert.equal(paused.battle.tick, 0)
  for (const client of clients.slice(0, 3)) {
    assert.equal(client.waiting, true)
    assert.equal(client.battle.tick, 36)
    assert.equal(client.played, 0)
  }
  for (let tick = 0; tick < 270; tick++) cycle()
  const progress = clients[0].played
  assert.ok(progress > 270)
  for (const c of clients) {
    for (const seat of seats) c.receive(seat, old[seat])
    assert.equal(c.played, progress)
    assert.equal(c.waiting, false)
  }
  assert.deepEqual(errors, [])
})

test('Only distant remote fighters ease movement corrections, with no change to simulation positions', () => {
  const { clients, cycle, errors, sync } = room()
  for (const c of clients) c.battle.state = 'fight'
  const walk = () => {
    for (const c of clients) c.step(() => [new Set(c.seat === 3 ? ['right'] : []), new Set()])
  }
  for (let t = 0; t < 13; t++) walk()
  sync()
  walk()
  sync()
  const [one, , , four] = clients
  assert.notEqual(one.offsets[3].x, 0)
  assert.equal(four.offsets[3].x, 0)
  assert.equal(one.battle.mates![1].x, four.battle.mates![1].x)
  for (let i = 0; i < 15; i++) cycle()
  assert.equal(one.offsets[3].x, 0)
  assert.deepEqual(errors, [])
})

test('A predicted elimination waits for all seats and seats take over only surviving CPU partners', () => {
  for (const occupied of [[0, 1, 3], seats]) {
    const { clients, errors, cycle } = room(occupied)
    for (const c of clients) {
      c.battle.state = 'fight'
      c.battle.players[0].hp = 0
    }
    cycle()
    for (const c of clients) assert.equal(c.battle.players[0].fallen, false)
    cycle()
    for (const c of clients) {
      assert.equal(c.battle.players[0].fallen, true)
      assert.equal(c.battle.mates![0].pilot, occupied.includes(2) ? 2 : 0)
      assert.equal(c.battle.mates![1].pilot, 3)
    }
    for (let i = 0; i < 115; i++) cycle()
    assert.deepEqual(errors, [])
  }
})

test('KO, result and restoring all four pilots across rounds are synchronized', () => {
  const { clients, errors, finished, cycle } = room()
  for (const c of clients) {
    c.battle.state = 'fight'
    c.battle.players[1].hp = 0
    c.battle.mates![1].hp = 0
  }
  cycle()
  for (const c of clients) assert.equal(c.battle.state, 'fight')
  for (let i = 0; i < 135; i++) cycle()
  for (const c of clients) {
    assert.equal(c.battle.round, 2)
    assert.deepEqual(
      c.battle.roster.map((p) => p.pilot),
      seats,
    )
    // Schedule another KO after the opening countdown.
    c.battle.players[1].hp = 0
    c.battle.mates![1].hp = 0
  }
  for (let i = 0; i < 240; i++) cycle()
  assert.deepEqual(errors, [])
  assert.deepEqual(finished, [1, 1, 1, 1])
  for (const c of clients) {
    assert.equal(c.battle.winner, 0)
    assert.equal(c.battle.state, 'end')
    assert.equal(c.played, clients[0].played)
  }
})

test('Every peer sees the same round portraits after a red teammate wins, with or without CPU takeover', () => {
  for (const occupied of [[0, 1], [0, 1, 3], seats]) {
    const { clients, finished, cycle, errors } = room(occupied)
    const cards: (RoundVictory | undefined)[] = []
    const shown = clients.map(() => 0)
    for (const { battle: b } of clients) {
      b.state = 'fight'
      b.players[1].hp = b.players[0].hp = b.mates![0].hp = 0
    }
    for (let i = 0; i < 166; i++) {
      cycle()
      for (const [peer, c] of clients.entries()) {
        const card = roundVictory(c.battle, cards[peer])
        cards[peer] = card
        if (!card) continue
        assert.equal(card.age, shown[peer])
        shown[peer]++
        assert(!card.win.preview)
        assert.equal(card.win.side, '红队')
        assert.equal(card.win.lead, 1)
        assert.equal(card.win.mate, 8)
        assert.equal(card.win.score, '0 - 1')
      }
    }
    assert.deepEqual(shown, clients.map(() => 110))
    assert.deepEqual(finished, [0, 0, 0, 0])
    assert.deepEqual(errors, [])
  }
})

test('Stale matches are ignored and contradictory, impossible or invalid masks are rejected', () => {
  for (const change of [
    { keys: [1 << 17] },
    { keys: [4] },
    { keys: new Array(40).fill(0) },
    { rules: 'wrong' },
    { rules: 's1/2/0841/1111' },
    { rules: 's10/2/0841/1111' },
    { rules: 's11/2/0841/1111' },
    { rules: 's12/2/0841/1111' },
    { played: 10 },
    { start: 1, played: 1 },
  ]) {
    const { clients, out, errors } = room()
    clients[1].step(idle)
    const packet = JSON.parse(out[1])
    clients[0].receive(1, JSON.stringify({ ...packet, game: 0 }))
    clients[0].receive(1, out[1])
    assert.deepEqual(errors, [])
    clients[0].receive(1, JSON.stringify({ ...packet, ...change }))
    assert.equal(errors.length, 1)
  }
})

test('Input windows converge after packet loss, reordering, staggered joins and asymmetric relay delay', () => {
  for (const occupied of [[0, 2], [0, 1, 3], seats]) {
    const { clients, errors, out, cycle, cues } = room(occupied, [1, 0, 6, 2])
    const prior: string[][] = []
    for (const c of clients) for (const p of c.battle.roster) p.meter = 100
    for (let t = 0; t < 1250; t++) {
      prior.push(out.slice())
      for (const c of clients) {
        const seat = c.seat
        if (t < seat * 7 || (t > 400 && t < 500 && seat === 0)) continue
        for (const i of occupied) {
          if (i === seat || t % (3 + seat + i) !== 0) continue
          const lag = 2 + ((seat * 13 + i * 7 + t) % 17)
          const packet = prior[t - lag]?.[i]
          if (packet) c.receive(i, packet)
        }
        c.step(() => {
          const buttons = new Set([seat % 2 === 0 ? 'right' : 'left'])
          if (t % 95 < 20) buttons.add(seat > 1 ? 'south' : 'north')
          if (t % 47 === 0) buttons.add('a')
          if (t % 63 === 0) buttons.add('hp')
          if (t === 115 + seat * 170) buttons.add('summon')
          return [buttons, new Set()]
        })
      }
      assert.deepEqual(errors, [])
    }
    for (let i = 0; i < 230; i++) cycle()
    assert.deepEqual(errors, [])
    const first = clients[0]
    assert.ok(first.played > 1200)
    for (const c of clients) {
      assert.equal(c.played, first.played)
      assert.equal(c.battle.tick, first.battle.tick)
      assert.ok(cues[c.seat].includes('special'))
      assert.ok(!cues[c.seat].some((s) => /^(voice|caption):/.test(s)))
      assert.deepEqual(
        c.battle.roster.map((p) => [p.hp, p.x, p.z]),
        first.battle.roster.map((p) => [p.hp, p.x, p.z]),
      )
      assert.deepEqual(JSON.parse(out[c.seat]).checks, JSON.parse(out[0]).checks)
    }
  }
})

test('A different confirmed world terminates the match on every connected device', () => {
  const { clients, errors, cycle } = room()
  clients[3].battle.players[0].hp -= 7
  for (let tick = 0; tick < 110; tick++) cycle()
  assert.equal(errors.length, 4)
  assert.ok(errors.every((e) => e.includes('不同步')))
})

test('Late 2v2 input restores Claude’s field and sidestepping out re-enables skills on all seats', () => {
  const { clients, sync, errors, out } = room(seats, [0, 0, 1, 2])
  for (const c of clients) {
    c.battle.state = 'fight'
    const [blue, red, dario, rival] = c.battle.roster
    Object.assign(blue, { x: 450, z: 35 })
    Object.assign(red, { x: 580, z: 32, meter: 100 })
    Object.assign(dario, { x: 672, z: -40, meter: 100 })
    Object.assign(rival, { x: 827, z: -44 })
  }
  for (let t = 0; t < 95; t++) {
    for (const c of clients) {
      const keys = new Set<string>()
      if (c.seat === 2 && t === 0) keys.add('summon')
      if (c.seat === 1) {
        if (t === 73 || t === 87) keys.add('a')
        if (t >= 75 && t < 86) keys.add('south')
      }
      c.step(() => [keys, new Set()])
    }
    // Drop snapshots for the summon, then again around the escape.
    if ((t >= 10 && t < 75) || t >= 89) sync()
    if (t === 88) {
      // The other clients still predict the fighter is standing inside.
      assert.deepEqual(
        clients.map((c) => c.battle.roster[1].banned),
        [true, false, true, true],
      )
    }
    if (t === 74) {
      for (const c of clients) {
        const roster = c.battle.roster
        assert.equal(roster[2].ally?.id, 1)
        assert.deepEqual(
          roster.map((p) => p.banned),
          [false, true, false, false],
        )
        assert.equal(roster[1].meter, 100)
        assert.equal(roster[1].cooldowns[0], 0)
      }
    }
  }
  assert.deepEqual(errors, [])
  for (const c of clients) {
    const red = c.battle.roster[1]
    assert.equal(red.banned, false)
    assert.ok(red.cooldowns[0] > 0)
    assert.equal(red.move, 'a')
    const checks = JSON.parse(out[c.seat]).checks
    assert.equal(checks[0][0], 90)
    assert.deepEqual(checks, JSON.parse(out[0]).checks)
  }
})

test('Four seats can sprint, brake to guard, and release independently through a relay outage', () => {
  const { clients, sync, errors, out } = room()
  for (const c of clients) c.battle.state = 'fight'
  const snapshot = (c: SquadSync) =>
    c.battle.roster.map((p) => [p.x, p.z, p.heading, p.sprinting, p.guard, p.guardTap, p.crouch])
  for (let t = 0; t < 94; t++) {
    for (const c of clients) {
      const i = c.seat
      c.step(() =>
        t < 5 + i
          ? [new Set(['run']), new Set([i % 2 ? 'right' : 'left', i < 2 ? 'north' : 'south'])]
          : t < 17 + i
            ? [new Set([i % 2 ? 'down' : 'guard']), new Set()]
            : idle(),
      )
    }
    if (t === 1 || t === 12 || t >= 23) sync()
    if (t === 4) {
      for (const c of clients) {
        assert.ok(c.battle.roster.every((p) => p.sprinting && !p.guard))
        assert.deepEqual(snapshot(c), snapshot(clients[0]))
      }
    }
    if (t === 10) {
      // Each local guard is immediate while the missing seats still run.
      for (const c of clients) {
        for (const [i, p] of c.battle.roster.entries()) {
          assert.equal(p.sprinting, i !== c.seat)
          assert.equal(p.guard, i === c.seat)
        }
      }
    }
    if (t === 14) {
      for (const c of clients) {
        assert.deepEqual(snapshot(c), snapshot(clients[0]))
        assert.ok(c.battle.roster.every((p) => p.guard && !p.sprinting))
        assert.deepEqual(
          c.battle.roster.map((p) => p.crouch),
          [false, true, false, true],
        )
      }
    }
    if (t === 21)
      for (const c of clients)
        assert.deepEqual(
          c.battle.roster.map((p) => p.guard),
          seats.map((i) => i !== c.seat),
        )
    if (t === 25)
      for (const c of clients) assert.ok(c.battle.roster.every((p) => !p.sprinting && !p.guard && !p.crouch))
  }
  assert.deepEqual(errors, [])
  assert.equal(JSON.parse(out[0]).checks[0][0], 90)
  for (const c of clients) assert.deepEqual(JSON.parse(out[c.seat]).checks, JSON.parse(out[0]).checks)
})

test('Full 17-bit inputs fit the 2v2 relay budget, with movement, defense and charge hold retained in prediction', () => {
  const { out } = room(seats, seats.map(() => fighters.length - 1))
  const continuous = ['left', 'right', 'north', 'south', 'run', 'guard', 'down', 'b']
  const all = [...continuous, 'lp', 'hp', 'lk', 'hk', 'a', 'c', 'd', 'summon', 'up']
  const bits = mask(new Set(all))
  assert.equal(bits, maxMask)
  assert.equal(bits, (1 << 17) - 1)
  assert.deepEqual(decode(bits), new Set(all))
  assert.deepEqual(decode(bits & heldMask), new Set(continuous))
  const packet = JSON.parse(out[0])
  packet.game = Number.MAX_SAFE_INTEGER
  packet.start = 99999856
  packet.keys = new Array(144).fill(bits)
  packet.played = packet.start + packet.keys.length
  packet.checks = seats.map((i) => [packet.played - i * 90, 0xffffffff])
  assert.ok(Buffer.byteLength(JSON.stringify(packet)) <= 2048)
})

test('Four peers correct a late MoE release without duplicating its hit, even when held beyond tap startup', () => {
  const { clients, sync, errors, out } = room(seats, [3, 0, 4, 7])
  for (const c of clients) {
    const b = c.battle
    b.state = 'fight'
    b.players[0].x = 560
    b.players[1].x = 705
  }
  for (let t = 0; t < 110; t++) {
    for (const c of clients) c.step(() => (c.seat === 0 && t < 31 ? [new Set(['b']), new Set()] : idle()))
    if (t < 23 || t > 43) sync()
    if (t === 26) assert.ok(clients.every((c) => c.battle.players[0].charging))
    if (t === 40) {
      assert.equal(clients[0].battle.players[1].hp, 2000 - 185)
      assert.ok(clients[1].battle.players[0].charging)
    }
  }
  assert.deepEqual(errors, [])
  for (const c of clients) {
    assert.equal(c.battle.players[1].hp, 2000 - 185)
    assert.equal(c.battle.players[0].sequence, 1)
    assert.deepEqual(JSON.parse(out[c.seat]).checks, JSON.parse(out[0]).checks)
  }
})

test('All 60 seat assignments keep controls and local skill bars with the chosen fighter', () => {
  const moves = ['lp', 'hp', 'lk', 'hk']
  function* assignments(order: number[] = []): Generator<number[]> {
    if (order.length >= 2) yield order
    for (const seat of seats) if (!order.includes(seat)) yield* assignments([...order, seat])
  }
  for (const order of assignments()) {
    // Clients are in join order. Even 1P may be a CPU, with all humans on red.
    const { clients, errors, sync, cycle } = room(order)
    for (const [i, c] of clients.entries()) {
      c.battle.state = 'fight'
      c.step(() => [new Set([moves[i]]), new Set()])
    }
    sync()
    cycle()
    assert.deepEqual(errors, [], order.join(','))
    const expected = checksum(clients[0].battle)
    for (const c of clients) {
      const fighters = c.battle.roster
      assert.equal(activePair(c.battle, c.seat)[c.seat % 2], fighters[c.seat])
      assert.deepEqual(order.map((seat) => fighters[seat].move), moves.slice(0, order.length))
      assert.equal(checksum(c.battle), expected)
    }
  }
})
