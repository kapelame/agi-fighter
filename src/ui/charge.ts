import type { Special } from '../data/fighters'
import type { Player } from '../engine/battle'
import { box, en, grad, ice, ink, poly, rect, rose, star, txt, white, yellow } from './draw'

export function chargeHint(move: Special) {
  if (!move.charge) return ''
  const seconds = Number((move.charge / 60).toFixed(2))
  return (move.hold ? '长按 ' : '蓄力 ') + seconds + ' 秒'
}

// Keep the same cue on the fighter, the desktop hotbar and the touch key.
// The flash belongs to the release, never to the last interruptible frame.
export function chargeLabel(p: Player) {
  if (p.charging) return '蓄力'
  const m = p.skill
  return m?.charge && p.chargeProgress >= 1 && p.moveAge < m.startup + 9 ? '满蓄' : ''
}

// Draw behind every actor. Finite pixel trails accelerate inward as the
// charge grows. The simulation clock freezes the trails during hitstop.
export function chargeFlow(p: Player, x: number, y: number, h: number, tick: number) {
  const power = p.chargeProgress
  const tint = p.data.color
  const radius = Math.round(h * 0.45)
  const intensity = 0.25 + power * 0.6
  const glow = grad(y - h, h, tint + '00', tint + '25', tint + '66')
  poly([x - radius, y - h, x + radius, y - h, x + radius * 0.64, y, x - radius * 0.64, y], glow)
  for (let i = 0; i < 12; i++) {
    const dir = i % 2 ? -1 : 1
    const t = ((tick + i * 13) % 27) / 27
    const dx = radius * (0.85 + (i % 4) / 10 - 0.38 * t * t)
    const px = x + dir * Math.round(dx)
    const py = y - Math.round(h * t * (0.65 + (i % 3) * 0.13))
    const size = Math.round(3 * intensity * Math.sin(Math.PI * t))
    if (!size) continue
    rect(px - 1, py, 3, size * (6 + i % 4), tint + 'ac')
    rect(px - 1, py, 3, size * 3, power > 0.78 ? yellow : white)
    if (!(i % 3)) star(px, py, size, white)
  }
}

// The pilot and meter share a single collision slot above the fighter.
export function chargeTag(p: Player, x: number, y: number, label: string, below: boolean) {
  const side = p.index ? rose : ice
  const released = label === '满蓄'
  const accent = released ? white : yellow
  const pilot = p.pilot === undefined ? 'CPU' : p.pilot + 1 + 'P'
  box(x - 51, y - 21, 102, 43, ink, 5)
  box(x - 46, y - 17, 40, 21, side, 3)
  en(pilot, x - 26, y - 7, 11, ink, 'center', 34)
  txt(label, x + 21, y - 7, 20, accent, 'center', 44, false, 1)
  rect(x - 45, y + 8, 90, 9, '#363459')
  const fill = 90 * p.chargeProgress
  rect(x - 45, y + 8, fill, 9, released ? white : yellow)
  rect(x - 45, y + 8, fill, 3, '#fffacd')
  for (let i = 1; i < 6; i++) rect(x - 46 + 15 * i, y + 8, 2, 9, ink)
  const d = below ? -1 : 1
  poly([x - 7, y + d * 21, x + 7, y + d * 21, x, y + d * 28], side)
}
