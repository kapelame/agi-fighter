import type { Battle, Player } from '../engine/battle.ts'

// Only live actors are scaled. Keep the floor, projectile paths, and ability
// radii in stage coordinates so their edges still match collision tests.
export const companionH = 128
export const actorHeight = (b: Battle, p: Player) => (p.model ? companionH : b.mates ? 160 : 192)

// Shared by nameplates, status icons and floating hit labels.
export const pilotOffset = 30
export const gaugeGap = 12
export const gaugeHalf = (b: Battle) => (b.mates ? 34 : 40)
