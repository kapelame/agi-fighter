import type { Battle } from '../engine/battle.ts'
import { finishFrames, ordinaryKoFrames } from '../engine/finish.ts'
import { victoryQuote } from '../data/lore.ts'

// The gallery uses a real rivalry line, without starting a match or inventing a score.
const rivals = [1, 0, 6, 8, 5, 4, 2, 3, 3, 7, 1, 0, 8]

export type Victory = {
  lead: number
  mate?: number
  quote: string
} & (
  | { preview: true; rival: number; practice?: '1P' | 'CPU' }
  | { preview: false; side: string; hp: number; maxHp: number; score: string }
)

export function galleryVictory(id: number): Victory {
  const rival = rivals[id]
  return { preview: true, lead: id, rival, quote: victoryQuote([id], [rival]) }
}

export function trainingVictory(b: Battle, side = 0): Victory {
  const lead = b.players[side].id
  const rival = b.players[1 - side].id
  return { preview: true, practice: side ? 'CPU' : '1P', lead, rival, quote: victoryQuote([lead], [rival]) }
}

export function matchVictory(b: Battle): Victory {
  const side = b.winner
  const team = b.roster.filter((p) => p.index === side)
  const losers = b.roster.filter((p) => p.index !== side)
  const lead = team.find((p) => !p.fallen) ?? team[0]
  return {
    preview: false,
    lead: lead.id,
    // Compare seats, not character IDs. Both players can choose the same fighter.
    mate: team.find((p) => p !== lead)?.id,
    side: b.mates ? (side ? '红队' : '蓝队') : side === 0 ? '1P' : b.mode === 'vs' ? '2P' : 'CPU',
    hp: team.reduce((sum, p) => sum + Math.max(0, p.hp), 0),
    maxHp: team.reduce((sum, p) => sum + p.maxHp, 0),
    score: b.wins.join(' - '),
    quote: victoryQuote(team.map((p) => p.id), losers.map((p) => p.id)),
  }
}

export type RoundVictory = { win: Victory; age: number; round: number; duration: number }

// Display only. Both transports confirm a KO before exposing it. Reuse the
// settled stats through the first half of the next intro, when no controller
// input is accepted yet. Never delay Battle.step or transmit a local UI clock.
const introOverlap = 30
export function roundVictory(b: Battle, previous?: RoundVictory): RoundVictory | undefined {
  if (b.state === 'intro' && b.age < introOverlap && previous && previous.round + 1 === b.round)
    return { ...previous, age: previous.duration - introOverlap + b.age }
  if (b.state !== 'ko' || b.winner < 0 || b.wins[b.winner] >= 2) return

  // Leave the finisher's impact, model portrait, KO stamp and score intact.
  const training = b.mode === 'training'
  const tail = training ? 100 : b.finisher ? 60 : 80
  const age = b.age - ((b.finisher ? finishFrames : ordinaryKoFrames) - tail)
  if (age < 0) return
  const win = previous?.round === b.round
    ? previous.win
    : training ? trainingVictory(b, b.winner) : matchVictory(b)
  return { win, age, round: b.round, duration: tail + (training ? 0 : introOverlap) }
}
