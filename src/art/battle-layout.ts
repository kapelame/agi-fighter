import type { Battle, Player } from '../engine/battle.ts'

// Only live actors are scaled. Keep the floor, projectile paths, and ability
// radii in stage coordinates so their edges still match collision tests.
export const companionH = 158
export const actorHeight = (b: Battle, p: Player) => (p.model ? companionH : b.mates ? 188 : 220)
