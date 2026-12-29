// Optional headless playtest. Uses the shipped AI, timing and damage tables.
// One round per sample. Swap seats with the same seeds to control for spawn side.
import { Battle } from '../src/engine/battle.ts'
import { CPU } from '../src/engine/ai.ts'
import { fighters } from '../src/data/fighters.ts'

function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

const idle = [new Set<string>(), new Set<string>()]
const summary = () => fighters.map(() => ({ rounds: 0, points: 0 }))
const duels = summary()
const teams = summary()

function score(table: ReturnType<typeof summary>, ids: number[], winner: number) {
  for (const [seat, id] of ids.entries()) {
    table[id].rounds++
    table[id].points += winner < 0 ? 0.5 : Number(winner === seat % 2)
  }
}

function duel(left: number, right: number, seed: number) {
  const level = (seed % 2) + 1
  const b = new Battle([left, right], 'vs', level)
  const bots = [left, right].map((id) => new CPU(level, random(Math.imul(seed + 666, 61321) + id * 309151)))
  for (let n = 0; b.state !== 'ko'; n++) {
    if (n >= 15000) throw Error('Duel did not finish')
    const live = b.state === 'fight' || (b.state === 'intro' && b.age === 65)
    b.step(!live || b.hitstop ? idle : b.players.map((p, j) => bots[j].act(p, b.players[1 - j], b.effects)))
  }
  score(duels, [left, right], b.winner)
}

function teamRound(ids: number[], seed: number) {
  const [left, right, leftMate, rightMate] = ids
  const b = new Battle([left, right], 'vs', 1, undefined, [leftMate, rightMate], 'rival', [
    false, false, false, false,
  ])
  // Team bots consume the match's shared rollback RNG.
  b['rng'] = 123456 + seed * 16383
  for (let n = 0; b.state !== 'ko'; n++) {
    if (n >= 15000) throw Error('Team round did not finish')
    b.step([])
  }
  score(teams, ids, b.winner)
}

for (let seed = 0; seed < 64; seed++) {
  for (const { id: left } of fighters) {
    for (const { id: right } of fighters) if (left !== right) duel(left, right, seed)
  }
}
// Each pair meets every disjoint pair. Mirror the teams and rotate both
// lineups so each fighter plays all four seats with the same random seed.
const pairs = fighters.flatMap(({ id: a }, i) => fighters.slice(i + 1).map(({ id: b }) => [a, b]))
let seed = 0
for (const [i, [a, b]] of pairs.entries()) {
  for (const [c, d] of pairs.slice(i + 1)) {
    if (a === c || a === d || b === c || b === d) continue
    teamRound([a, c, b, d], seed)
    teamRound([c, a, d, b], seed)
    teamRound([b, d, a, c], seed)
    teamRound([d, b, c, a], seed)
    seed++
  }
}

for (const [name, table] of [['1v1', duels], ['2v2', teams]] as const) {
  for (const [id, { rounds, points }] of table.entries()) {
    console.log(name, fighters[id].short, rounds, ((100 * points) / rounds).toFixed(1) + '%')
  }
}
