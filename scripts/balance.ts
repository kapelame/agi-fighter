// Optional headless playtest. Uses the shipped AI, timing and damage tables.
// One round per sample. Swap seats with the same seeds to control for spawn side.
import { Battle } from '../src/engine/battle.ts'
import { CPU } from '../src/engine/ai.ts'
import { fighters } from '../src/data/fighters.ts'

function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

const idle = [new Set<string>(), new Set<string>()]
const summary = fighters.map(() => ({ rounds: 0, points: 0 }))
const percent = (a: number, b: number) => ((100 * a) / b).toFixed(1) + '%'

function duel(left: number, right: number, seed: number) {
  const level = (seed % 2) + 1
  const b = new Battle([left, right], 'vs', level)
  const bots = [left, right].map((id) => new CPU(level, random(Math.imul(seed + 666, 61321) + id * 309151)))
  for (let n = 0; b.state !== 'ko'; n++) {
    if (n >= 15000) throw Error('Duel did not finish')
    const live = b.state === 'fight' || (b.state === 'intro' && b.age === 65)
    b.step(!live || b.hitstop ? idle : b.players.map((p, j) => bots[j].act(p, b.players[1 - j], b.effects)))
  }
  for (const [seat, id] of [left, right].entries()) {
    summary[id].rounds++
    summary[id].points += b.winner < 0 ? 0.5 : Number(b.winner === seat)
  }
}

function series(double: boolean) {
  const rivals = fighters.map((f) => f.id).filter((id) => id !== 1)
  const at = (i: number) => rivals[i % rivals.length]
  let wins = 0,
    rounds = 0
  for (let seed = 0; seed < 32; seed++) {
    for (let i = 0; i < rivals.length; i++) {
      const blue = [1, double ? 1 : at(i + 5 + seed)]
      const red = [at(i), at(i + 1 + seed * 2)]
      for (const side of [0, 1]) {
        const [l, r] = side === 0 ? [blue, red] : [red, blue]
        const b = new Battle([l[0], r[0]], 'vs', 1, undefined, [l[1], r[1]], 'rival', [
          false,
          false,
          false,
          false,
        ])
        // Team bots consume the match's shared rollback RNG.
        b['rng'] = 123456 + seed * 16383 + i * 97
        for (let n = 0; b.state !== 'ko'; n++) {
          if (n >= 15000) throw Error('Team round did not finish')
          b.step([])
        }
        wins += Number(b.winner === side)
        rounds++
      }
    }
  }
  console.log(double ? '2v2 双 Claude' : '2v2 单 Claude', rounds, percent(wins, rounds))
}

for (let seed = 0; seed < 64; seed++) {
  for (const { id: left } of fighters) {
    for (const { id: right } of fighters) if (left !== right) duel(left, right, seed)
  }
}
for (const [id, { rounds, points }] of summary.entries()) {
  console.log('1v1', fighters[id].short, rounds, percent(points, rounds))
}
series(false)
series(true)
