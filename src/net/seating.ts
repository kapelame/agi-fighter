// Mailboxes, credentials and WebRTC peers never change during a room.
// The host assigns each mailbox (including empty ones) a unique arena seat.
export const seats = [0, 1, 2, 3]
export type Seating = {
  positions: number[]
  members: (string | null)[]
  resolved: number[] // signed request number, positive on success
}

export type SeatChoice = {
  preferred?: number
  move?: { no: number; to: number; occupant: string | null }
  answer?: { from: string; no: number; yes: boolean }
}

export function initialSeating(): Seating {
  return { positions: seats.slice(), members: seats.map(() => null), resolved: seats.map(() => 0) }
}

const four = (v: unknown): v is unknown[] => Array.isArray(v) && v.length === 4
const member = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v)
const serial = (v: number) => Number.isSafeInteger(v) && v > 0

export function validSeating(p: Seating) {
  return p && four(p.positions) && seats.every((i) => p.positions.includes(i)) &&
    four(p.members) && p.members.every((id) => id === null || member(id)) &&
    four(p.resolved) && p.resolved.every(Number.isSafeInteger)
}

export function validChoice({ preferred, move, answer }: SeatChoice) {
  return (preferred === undefined || seats.includes(preferred)) &&
    (move === undefined || (move && serial(move.no) && seats.includes(move.to) &&
      (move.occupant === null || member(move.occupant)))) &&
    (answer === undefined || (answer && member(answer.from) && serial(answer.no) && typeof answer.yes === 'boolean'))
}

export function outstanding(plan: Seating, side: number, choice?: SeatChoice) {
  const move = choice?.move
  return move && move.no > Math.abs(plan.resolved[side]) ? move : undefined
}

// Only the host runs this reducer. Requests name the occupant that the sender
// actually saw, so replacing a disconnected player cannot inherit consent.
export function arrange(
  plan: Seating, ids: (string | null)[], choices: (SeatChoice | undefined)[], cpu: number[],
) {
  const { positions, members, resolved } = plan
  let changed = false
  function swap(i: number, j: number) {
    const old = positions[i]
    positions[i] = positions[j]
    positions[j] = old
    changed = true
  }
  for (const i of seats) {
    if (members[i] && members[i] !== ids[i]) {
      members[i] = null
      resolved[i] = 0
      changed = true
    }
  }
  // Process explicit preferences before automatic seating on simultaneous joins.
  const joining = seats.filter((i) => ids[i] && !members[i] && choices[i])
  const priority = (i: number) => i === 0 ? 0 : choices[i]?.preferred !== undefined ? 1 : 2
  joining.sort((a, b) => priority(a) - priority(b))
  for (const i of joining) {
    if (i !== 0) {
      const want = choices[i]?.preferred
      const free = seats.filter((n) => !members[positions.indexOf(n)])
      const blue = free.filter((n) => n % 2 === 0).length
      const red = free.length - blue
      // Prefer the less populated team. An explicit pick first falls back
      // to the other seat on that same team when the requested spot is taken.
      const auto = blue === red ? positions[0] % 2 : Number(red > blue)
      const team = want === undefined ? auto : want % 2
      const dest = want !== undefined && free.includes(want) ? want : free.find((n) => n % 2 === team)
      swap(i, positions.indexOf(dest ?? free[0]))
    }
    members[i] = ids[i]
    changed = true
  }
  for (const i of seats) {
    const move = outstanding(plan, i, choices[i])
    if (!members[i] || !move) continue
    const j = positions.indexOf(move.to)
    const answer = choices[j]?.answer
    const other = outstanding(plan, j, choices[j])
    let accept = false
    if (i !== j && ids[j] === move.occupant && ids[j] === members[j]) {
      if (!ids[j]) accept = true
      else if (other) {
        // Simultaneous reciprocal requests count as mutual consent.
        accept = other.to === positions[i] && other.occupant === ids[i]
        if (accept) resolved[j] = other.no
      } else if (answer?.from === ids[i] && answer.no === move.no) accept = answer.yes
      else continue
    }
    if (accept) {
      // CPU picks belong to arena seats, not mailbox numbers. Only an
      // explicit move into a CPU seat should displace that computer.
      if (!ids[j]) {
        const from = positions[i], to = positions[j]
        const displaced = cpu[to]
        cpu[to] = cpu[from]
        cpu[from] = displaced
      }
      swap(i, j)
    }
    resolved[i] = accept ? move.no : -move.no
    changed = true
  }
  return changed
}
