import type { Battle, Player } from '../engine/battle'
import { fighters } from '../data/fighters'
import { seats } from './seating'

// Room compatibility is separate from the permanent public game URL.
export const rulesVersion = 21
export const hostedGame = 'https://kpae.ai/agi-fighter/'
export const roomEndpoint = './api/room'
export function inviteUrl(kind: 'room' | 'team', code: string) {
  const path = location.pathname.replace(/\/index\.html$/, '/')
  return location.origin + path + '#' + kind + '=' + code
}

// Picks, CPU replacements and the final team lock all use the same roster.
export const validFighter = (id: unknown): id is number =>
  typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < fighters.length
export const validLineup = (ids: unknown) =>
  Array.isArray(ids) && ids.length === seats.length && seats.every((i) => validFighter(ids[i]))

// Both room types send the same controller mask. During packet loss keep
// continuous inputs only. Never predict a new jump, attack or summon.
const heldKeys = ['left', 'right', 'north', 'south', 'run', 'guard', 'down']
const keys = [...heldKeys, 'up', 'lp', 'hp', 'lk', 'hk', 'a', 'b', 'c', 'd', 'summon']
// Keep a held MoE button down if its release packet is late. Repeating the
// previous bit cannot trigger a second press in the edge-based input handler.
export const heldMask = ((1 << heldKeys.length) - 1) | (1 << keys.indexOf('b'))
export const maxMask = (1 << keys.length) - 1
export const mask = (s: Set<string>) => keys.reduce((v, k, i) => (s.has(k) ? v | (1 << i) : v), 0)
export const decode = (bits: number) => new Set(keys.filter((_, i) => bits & (1 << i)))

// Confirmed simulation state only. Send a fixed-size check even if all
// four fighters have partners, spells in flight and buffered moves.
export function checksum(b: Battle) {
  const actor = (p: Player) => [
    p.id,
    p.pilot,
    p.fallen,
    p.hp,
    Math.round(p.meter * 10),
    Math.round(p.x * 10),
    Math.round(p.y * 10),
    Math.round(p.z * 10),
    p.dir,
    p.move,
    p.sequence,
    p.moveAge,
    p.recordedBeats,
    p.chargeFrames,
    p.observed,
    p.thinking,
    p.controlGuard,
    p.resolveBuff,
    p.passiveCooldown,
    p.passiveActive,
    p.passiveCount,
    p.passiveWindow,
    p.passiveMemory,
    p.passiveTarget,
    p.passiveFlash,
    p.passiveSpent,
    p.directional?.direction,
    p.buffer.map((press) => [press.key, press.direction, press.until]),
    p.runningBlow,
    p.sprinting,
    p.heading,
    p.guard,
    p.crouch,
    p.guardTap,
    p.guardstun,
    p.dash,
    p.dashDir,
    p.taps,
    mask(p.held),
    p.attackRest,
    p.stun,
    p.root,
    p.protection,
    p.escapes,
    p.pressureAge,
    p.pressureHits,
    p.freeTicks,
    p.pressureMoves,
    p.consecutiveJabs,
    p.lastSource,
    p.assist,
    p.partnerAge,
    p.partnerRetry,
    p.partnerWait,
    p.slow,
    p.feedBoost,
    p.museShield,
    p.delegate,
    p.fracture,
    p.jam,
    p.cast,
    p.ward,
    p.banned,
    p.drain,
    p.drainTarget,
    p.aim?.x,
    p.aim?.z,
    p.silence,
    p.reflect,
    p.mark,
    // Kimi's returning strike scales with recent events as older frames expire.
    p.trace.map((frame) => frame.events.length),
    ...p.cooldowns,
  ]
  const state = JSON.stringify([
    b.round,
    ...b.wins,
    b.tick,
    b.state,
    b.age,
    b.time,
    b.winner,
    b.hitstop,
    ...b.roster.map((p) => [actor(p), p.ally && actor(p.ally)]),
    b.effects.map((e) => [
      e.owner,
      e.mate,
      e.targetMate,
      e.kind,
      e.dragFrames,
      e.dropX,
      e.life,
      e.age,
      e.dir,
      Math.round(e.x),
      Math.round(e.y),
      Math.round(e.z),
    ]),
  ])
  let sum = 2166136261
  for (let i = 0; i < state.length; i++) sum = Math.imul(sum ^ state.charCodeAt(i), 16777619)
  return sum >>> 0
}
