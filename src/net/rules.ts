import type { Battle, Player } from '../engine/battle'

// Keep invitation links and match negotiation on the same ruleset.
export const rulesVersion = 10
export const hostedGame = 'https://agi-fighter-arcade.kape.chatgpt.site/?v=' + rulesVersion
export function inviteUrl(kind: 'room' | 'team', code: string) {
  return location.origin + location.pathname + '?v=' + rulesVersion + '#' + kind + '=' + code
}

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
    p.directional?.direction,
    p.buffer.map((press) => [press.key, press.direction, press.until]),
    p.runningBlow,
    p.attackRest,
    p.stun,
    p.root,
    p.protection,
    p.escapes,
    p.pressureAge,
    p.pressureHits,
    p.assist,
    p.partnerAge,
    p.partnerRetry,
    p.partnerWait,
    p.slow,
    p.fracture,
    p.jam,
    p.cast,
    p.ward,
    p.banned,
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
