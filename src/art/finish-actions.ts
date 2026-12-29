// The partner enters in the arena after the lethal hit. Positions are in
// screen pixels relative to the victim, mirrored once for the opposite side.
import { c, poly, rect, white } from '../ui/draw'
import { finishAction } from '../engine/finish'
import { actions, type FinishKey } from '../data/finishers'
import { drawPartnerCel } from './model-fighter'
import { drawSummon } from './summons'
import { glow, strikes, unit } from './finish-strikes'

function sample(keys: FinishKey[], frame: number) {
  let i = 0
  while (i + 1 < keys.length && keys[i + 1][0] <= frame) i++
  const [start, pose, x, z, face = 1] = keys[i]
  const [end, , x2, z2] = keys[i + 1] ?? keys[i]
  const t = unit((frame - start) / Math.max(1, end - start))
  const travel = pose === 2 ? t : t * t * (3 - 2 * t)
  const lift = z2 > z ? 1 - (1 - t) ** 2 : t * t
  return { pose, face, x: x + (x2 - x) * travel, z: z + (z2 - z) * lift }
}

// Called inside the victim-centred transform, facing right. Ghosts sample
// the same track as the live actor, without a render-history buffer.
export function followUp(id: number, age: number, floor: number) {
  const t = age - finishAction
  const { color, shade } = strikes[id]
  const { keys } = actions[id]
  const body = sample(keys, t)
  const height = id === 11 ? 233 : 283
  function paint(s: ReturnType<typeof sample>, frame: number, echo = false) {
    const h = echo ? height * 0.84 : height
    const x = echo ? -s.x * 0.69 : s.x
    const y = floor - s.z - (echo ? 39 : 0)
    const look = echo ? -s.face : s.face
    if (id === 12 && frame >= 51 && frame < 79 && typeof s.pose === 'number') {
      // Tuck at takeoff and rotate around the hip, keeping the centre of
      // mass on the jump arc. Each afterimage has its own earlier angle.
      const spin = ((frame - 51) / 28) * Math.PI * 2
      c.save()
      c.translate(x, y - 119)
      c.rotate(spin)
      if (frame === t) {
        for (let i = 0; i < 3; i++) {
          c.rotate(Math.PI * 2 / 3)
          c.beginPath()
          c.arc(0, 0, 148, -1.5, 0)
          c.lineWidth = 7
          c.strokeStyle = color
          c.stroke()
          rect(143, -6, 12, 12, white)
        }
      }
      drawPartnerCel(c, id, s.pose, 0, 119, h, look)
      c.restore()
    } else if (typeof s.pose === 'number') drawPartnerCel(c, id, s.pose, x, y, h, look)
    else drawSummon(c, id, x, y, h, look, s.pose, t)
  }
  c.save()
  c.globalAlpha = unit(t / 7)
  const contact = 1 - unit(body.z / 260)
  const width = 72 + 48 * contact
  c.fillStyle = '#05051e96'
  c.beginPath()
  c.ellipse(body.x, floor, width, 9 + 11 * contact, 0, 0, 2 * Math.PI)
  c.fill()
  const y = floor - body.z - 125
  glow(body.x, y, 204, shade)
  const prev = sample(keys, t - 4)
  if (Math.abs(body.x - prev.x) + Math.abs(body.z - prev.z) > 42) {
    c.save()
    for (let j = 3; j > 0; j--) {
      const ghost = sample(keys, t - j * 2)
      c.globalAlpha = unit(t / 10) * (4 - j) * 0.1
      paint(ghost, t - j * 2)
      poly([ghost.x, floor - ghost.z - 115, body.x, y - 100, body.x, y + 91], color)
    }
    c.restore()
  }
  if (id === 2 && t > 19 && t < 102) {
    c.save()
    c.globalAlpha = unit((t - 19) / 14) * unit((102 - t) / 14) * 0.94
    glow(-body.x * 0.69, y, 178, '#37d9ff')
    paint(body, t, true)
    c.restore()
  }
  if (body.z < 25) {
    for (let j = 0; j < 19; j++) {
      const u = ((t + j * 17) % 31) / 31
      const x = body.x + (j % 2 ? -1 : 1) * (57 + (41 + j * 4) * u)
      rect(x, floor - 4 * u * (1 - u) * (11 + j * 3), 11 - 8 * u, 5, j % 3 ? color : white)
    }
  }
  paint(body, t)
  c.restore()
}
