import assert from 'node:assert/strict'
import test from 'node:test'
import {
  arrange, initialSeating, outstanding, seats, validChoice, validSeating, type SeatChoice,
} from '../src/net/seating.ts'

const players = seats.map((i) => String(i + 1).repeat(16))

function room(count = 1) {
  const ids = players.map((id, i) => i < count ? id : null)
  const choices: SeatChoice[] = seats.map(() => ({}))
  const cpu = [0, 1, 3, 8]
  const plan = initialSeating()
  const update = () => arrange(plan, ids, choices, cpu)
  update()
  return { plan, ids, choices, cpu, update }
}

test('The host can move to red, fill both red seats and leave blue to selected CPUs', () => {
  const { plan, ids, choices, cpu, update } = room()
  choices[0].move = { no: 1, to: 1, occupant: null }
  assert.ok(update())
  assert.deepEqual(plan.positions, [1, 0, 2, 3])
  assert.deepEqual(cpu, [1, 0, 3, 8])
  cpu[0] = 3
  cpu[2] = 8
  ids[1] = players[1]
  choices[1].preferred = 3
  update()
  assert.deepEqual(plan.positions, [1, 3, 2, 0])
  assert.deepEqual(cpu, [3, 0, 8, 8])
  for (const [no, to] of [[1, 2], [2, 3]]) {
    choices[1].move = { no, to, occupant: null }
    assert.ok(update())
    assert.equal(plan.positions[1], to)
    assert.equal(cpu[0], 3)
    assert.equal(update(), false)
  }
  assert.equal(cpu[2], 8)
  ids[2] = players[2]
  choices[2].preferred = 0
  update()
  assert.equal(plan.positions[2], 0)
  assert.equal(plan.positions[0], 1)
})

test('Two claims for a single seat cannot move the winner a second time', () => {
  const { plan, ids, choices, update } = room()
  ids[1] = players[1]
  ids[2] = players[2]
  choices[1].preferred = choices[2].preferred = 1
  update()
  assert.deepEqual(plan.positions.slice(0, 3), [0, 1, 3])
  choices[1].move = choices[2].move = { no: 1, to: 2, occupant: null }
  update()
  assert.deepEqual(plan.positions, [0, 2, 3, 1])
  assert.deepEqual(plan.resolved, [0, 1, -1, 0])
  assert.equal(update(), false)
})

test('Full-room swaps need consent for the exact request and are applied just once', () => {
  const { plan, choices, update } = room(4)
  const offer = { no: 1, to: 3, occupant: players[3] }
  choices[0].move = offer
  assert.equal(update(), false)
  assert.equal(outstanding(plan, 0, choices[0]), offer)
  choices[3].answer = { from: players[0], no: 1, yes: false }
  update()
  assert.deepEqual(plan.positions, seats)
  assert.equal(plan.resolved[0], -1)
  choices[0].move = { ...offer, no: 2 }
  choices[3].answer.yes = true
  assert.equal(update(), false)
  choices[3].answer.no = 2
  assert.equal(update(), true)
  assert.deepEqual(plan.positions, [3, 1, 2, 0])
  assert.equal(update(), false)
  assert.equal(outstanding(plan, 0, choices[0]), undefined)
})

test('A replacement never inherits a request, even when reusing a mailbox and seat', () => {
  const { plan, ids, choices, update } = room(4)
  choices[2].move = { no: 7, to: 1, occupant: players[1] }
  ids[1] = '9999999999999999'
  choices[1].preferred = 1
  choices[1].answer = { from: players[2], no: 7, yes: true }
  update()
  assert.equal(plan.resolved[2], -7)
  assert.deepEqual(plan.positions, seats)
  ids[2] = 'aaaaaaaaaaaaaaaa'
  choices[2] = { preferred: 2 }
  update()
  assert.equal(plan.resolved[2], 0)
})

test('Simultaneous reciprocal requests complete without a deadlock or a second swap', () => {
  const { plan, choices, update } = room(4)
  choices[1].move = { no: 6, to: 2, occupant: players[2] }
  choices[2].move = { no: 9, to: 1, occupant: players[1] }
  update()
  assert.deepEqual(plan.positions, [0, 2, 1, 3])
  assert.deepEqual(plan.resolved, [0, 6, 9, 0])
  assert.equal(update(), false)
})

test('Reject malformed positions, identities or stale request numbers', () => {
  const plan = initialSeating()
  assert.ok(validSeating(plan))
  assert.ok(!validSeating({ ...plan, positions: [0, 1, 1, 2] }))
  assert.ok(!validSeating({ ...plan, members: ['fake', null, null, null] }))
  assert.ok(!validChoice({ preferred: 4 }))
  assert.ok(!validChoice({ move: { no: 1, to: -1, occupant: null } }))
  assert.ok(!validChoice({ answer: { from: players[1], no: 0, yes: true } }))
})
