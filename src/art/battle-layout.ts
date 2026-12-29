import type { Battle } from '../engine/battle.ts'

// Only live actors are scaled. Keep the floor, projectile paths, and ability
// radii in stage coordinates so their edges still match collision tests.
export const actorHeight = (b: Battle) => (b.mates ? 160 : 192)

// Shared by nameplates, status icons and floating hit labels.
export const pilotOffset = 30
