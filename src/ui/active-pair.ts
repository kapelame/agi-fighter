import type { Battle, Player } from '../engine/battle.ts'

// One skill bar per team. Follow this device's controller through a takeover
// and show the surviving teammate when the local player is spectating.
export function activePair(b: Battle, seat?: number): [Player, Player] {
  const mates = b.mates
  if (!mates) return b.players
  if (b.teamMode === 'coop') return [b.players[0], mates[0]]
  function focus(side: number, mate: Player) {
    const main = b.players[side]
    const pilot = seat !== undefined && seat % 2 === side ? seat : side
    if (mate.pilot === pilot || main.fallen) return mate
    return main
  }
  return [focus(0, mates[0]), focus(1, mates[1])]
}
