import type { Battle } from '../engine/battle.ts'
import { victoryQuote } from '../data/lore.ts'

// The gallery uses a real rivalry line, without starting a match or inventing a score.
const rivals = [1, 0, 6, 8, 5, 4, 2, 3, 3]

export type Victory = {
  lead: number
  mate?: number
  quote: string
} & (
  | { preview: true; rival: number }
  | { preview: false; side: string; hp: number; maxHp: number; score: string }
)

export function galleryVictory(id: number): Victory {
  const rival = rivals[id]
  return { preview: true, lead: id, rival, quote: victoryQuote([id], [rival]) }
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
