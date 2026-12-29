import type { Battle, Effect } from '../engine/battle'
import { banField, inBanField } from '../engine/battle'
import { actorHeight, companionH } from './battle-layout'
import { mark, tones } from './model-fighter'

type Ctx = CanvasRenderingContext2D
const { PI, sin, cos, min, max, round, abs } = Math
const tau = 2 * PI
const grid = (n: number) => 2 * round(n * 0.5)
const unit = (n: number) => max(0, min(1, n))
const white = '#fffef8'
const ink = '#101137'
// Leading palm, book or instrument in each 188 px cast sprite, from the feet.
const castScale = companionH / 188
const castOrigins = [
  [91, 143],
  [96, 151],
  [96, 152],
  [57, 77],
  [76, 127],
  [83, 122],
  [91, 123],
  [79, 118],
  [68, 124],
  [69, 106],
  [77, 138],
  [67, 133],
  [78, 154],
]

// z is already measured in screen pixels. The floor seal must use exactly
// the same ellipse as the skill test, including when Claude gets launched.
export function drawBanFields(c: Ctx, b: Battle) {
  const roster = b.roster
  for (const owner of roster) {
    const claude = owner.ally
    if (!claude?.hp || !claude.model || claude.id !== 1 || owner.fallen || !owner.hp) continue
    const { rx: banRange, rz: banDepth } = banField(claude, roster)
    const active = roster.some((p) => !p.fallen && p.hp > 0 && inBanField(claude, p, roster))
    const [light, edge, glint] = tones[1]
    const color = active ? glint : light
    c.save()
    c.translate(round(claude.x), round(526 + claude.z))
    c.globalAlpha = active ? 0.95 : 0.73
    c.fillStyle = active ? '#ff671732' : '#ff892313'
    c.beginPath()
    c.ellipse(0, 0, banRange, banDepth, 0, 0, tau)
    c.fill()
    ring(c, 0, 0, banRange, banDepth, '#81233ab0', 6)
    ring(c, 0, 0, banRange, banDepth, color, 3)
    c.setLineDash([10, 10])
    c.lineDashOffset = -b.tick % 20
    ring(c, 0, 0, banRange - 15, banDepth - 6, light, 2)
    c.setLineDash([])
    for (const s of [-1, 1]) {
      const x = 0.6 * banRange * s
      const y = 0.8 * banDepth
      c.fillStyle = '#431933'
      c.beginPath()
      c.arc(x, y, 15, 0, tau)
      c.fill()
      ring(c, x, y, 13, 13, edge, 6)
      ring(c, x, y, 13, 13, color, 3)
      trace(c, [x - 9, y + 9, x + 9, y - 9], 5, edge, color)
      if (active) star(c, s * banRange, 0, 10 + 3 * sin(b.tick * 0.18), glint)
    }
    c.restore()
  }
}

function pixel(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(grid(x), grid(y), grid(w), grid(h))
}

function ring(c: Ctx, x: number, y: number, w: number, h: number, color: string, width: number) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.ellipse(grid(x), grid(y), w, h, 0, 0, tau)
  c.stroke()
}

function halo(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color + 'c0')
  g.addColorStop(0.48, color + '60')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}

function trace(c: Ctx, points: number[], width: number, color: string, core: string) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(grid(points[i]), grid(points[i + 1]))
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
  c.strokeStyle = core
  c.lineWidth = max(2, width * 0.38)
  c.stroke()
}

function star(c: Ctx, x: number, y: number, r: number, color: string) {
  pixel(c, x - 2, y - r, 4, r * 2, color)
  pixel(c, x - r, y - 2, 2 * r, 4, color)
  pixel(c, x - r * 0.42, y - r * 0.42, r * 0.84, r * 0.84, color)
  pixel(c, x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.5, white)
}

// The target tell contracts on the floor. The source charges beside the
// companion's casting hand, so two overlapping summons still have an origin.
function windup(c: Ctx, id: number, e: Effect, x: number, y: number, front: boolean) {
  const [light, edge, glint] = tones[id]
  const u = unit(e.age / e.life)
  if (!front) {
    // The common floor marker already depicts an offensive cast.
    if (e.rx) return
    const w = 108 - 44 * u
    const fy = 526 + e.z
    ring(c, e.x, fy, w, 0.26 * w, edge, 7)
    ring(c, e.x, fy, w, 0.26 * w, light, 3)
    for (let i = 0; i < 4; i++) {
      const a = i * PI * 0.5 + u * PI
      star(c, e.x + cos(a) * w, fy + sin(a) * 0.26 * w, 8, glint)
    }
    return
  }
  // Only shrink the palm cue. The floor warning stays in stage coordinates.
  const cueScale = max(0.8, castScale)
  c.translate(x, y)
  c.scale(cueScale, cueScale)
  c.translate(-x, -y)
  halo(c, x, y, 38 + 28 * u, edge)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8 + u * 2
    const r = 29 + 36 * (1 - u)
    star(c, x + cos(a) * r, y + sin(a) * r, i % 2 ? 4 : 8, i % 2 ? light : glint)
  }
  c.fillStyle = ink
  c.beginPath()
  c.arc(x, y, 19, 0, tau)
  c.fill()
  ring(c, x, y, 19, 19, edge, 4)
  c.beginPath()
  c.arc(x, y, 19, -PI * 0.5, tau * u - PI * 0.5)
  c.strokeStyle = light
  c.stroke()
  mark(c, id, x, y, 3)
}

function lightning(c: Ctx, t: number) {
  const [light, edge] = tones[0]
  const reach = min(1, t / 6)
  const width = 6 + 12 * unit((20 - t) / 12)
  const bend = 14 * sin(Math.floor(t / 3) * 3 + 1)
  if (t < 21) {
    const bolt = [28, -180, -16 + bend, -180 + 92 * reach, 18, -180 + 74 * reach, -4, -180 + 180 * reach]
    trace(c, bolt, width + 7, edge, light)
    trace(c, bolt, width, light, white)
    if (t >= 6) {
      for (const s of [-1, 1]) {
        trace(c, [0, 0, 45 * s, 36 + bend, 34 * s, 40, 72 * s, 89], 7, edge, light)
      }
      star(c, 0, 0, 38 - t, white)
    }
  }
  // Rising bits of the discharging cloud.
  for (let i = 0; i < 9; i++) {
    const x = 12 + (i - 4) * 13
    const y = -176 - sin(i * 2.4) * 10 - max(0, t - 14) * (1 + (i % 3))
    pixel(c, x, y, 16, 18, edge)
    pixel(c, x, y - 4, 16, 14, light)
    pixel(c, x, y - 4, 14, 4, white)
  }
}

function ward(c: Ctx, t: number) {
  const [light, edge, glint] = tones[1]
  const grow = 0.46 + 0.54 * unit(t / 6)
  c.scale(grow, grow)
  for (const s of [-1, 1]) {
    const path = [0, -158, 96 * s, -108, 96 * s, 8, 68 * s, 65, 0, 104]
    trace(c, path, 12, edge, light)
    trace(c, path, 6, light, white)
    star(c, s * 96, -108, 14, glint)
    for (let i = 0; i < 3; i++) {
      const y = 35 - ((i * 40 + 3 * t) % 120)
      trace(c, [s * 88, y, s * 82, y - 8, s * 88, y - 16], 5, light, glint)
    }
  }
  mark(c, 1, 0, 60, 5)
}

function twins(c: Ctx, t: number) {
  for (const s of [-1, 1]) {
    const age = s === 1 ? t : t - 10
    if (age < 0 || age > 18) continue
    const x = (6 - age) * 14 * s
    const y = (age - 6) * 11
    const color = s === 1 ? '#ff79ec' : '#ffdb4a'
    const edge = s === 1 ? '#723ef1' : '#ff672c'
    const size = 42 - 2.5 * abs(age - 6)
    c.save()
    c.translate(grid(x), grid(y))
    trace(c, [52 * s, -40, 0, 0], 14, edge, color)
    trace(c, [70 * s, -32, 18 * s, 4], 4, edge, color)
    halo(c, 0, 0, 64, color)
    c.rotate(s * (6 - age) * 0.12)
    const points = [0, -size, 10, -10, size, 0, 10, 10, 0, size, -10, 10, -size, 0, -10, -10, 0, -size]
    trace(c, points, 12, edge, white)
    c.fillStyle = color
    c.fill()
    star(c, 0, 0, size * 0.48, white)
    c.restore()
  }
}

function tide(c: Ctx, t: number) {
  const [light, edge, glint] = tones[3]
  const y = 82 - t * 3
  for (let i = 0; i < 8; i++) {
    const phase = (i * 13 + t) % 36
    const x = (i % 2 ? 1 : -1) * (50 + 26 * sin(i * 1.3 + t / 13))
    const cy = 98 - phase * 5
    if (i % 3) {
      const r = 5 + (i % 5)
      ring(c, x, cy, r, r, light, 3)
      pixel(c, x - 4, cy - 4, 4, 4, white)
    } else {
      pixel(c, x - 5, cy - 14, 10, 28, '#0c976e')
      pixel(c, x - 14, cy - 5, 28, 10, '#0c976e')
      pixel(c, x - 4, cy - 14, 8, 24, '#78ffbd')
      pixel(c, x - 12, cy - 6, 24, 8, '#78ffbd')
      pixel(c, x - 3, cy - 6, 6, 6, white)
    }
  }
  for (let i = -8; i <= 8; i++) {
    const h = y + 13 * sin(i * 0.6 + t * 0.3)
    pixel(c, i * 9 - 4, h, 10, 14, edge)
    pixel(c, i * 9 - 4, h, 10, 8, light)
    pixel(c, i * 9 - 4, h, 10, 4, glint)
  }
}

function moon(c: Ctx, t: number) {
  const [light, edge, glint] = tones[4]
  for (const s of [-1, 1]) {
    const age = t - (s === 1 ? 6 : 16)
    if (age < -6 || age > 13) continue
    c.save()
    c.globalAlpha *= unit((13 - age) / 7)
    c.translate(grid(s * age * 9), grid(-age * 2))
    c.scale(s, 1)
    c.rotate(0.14 * age - 0.4)
    c.beginPath()
    c.moveTo(-72, -113)
    c.quadraticCurveTo(85, 0, -72, 113)
    c.quadraticCurveTo(12, 0, -72, -113)
    c.fillStyle = s === 1 ? light : glint
    c.fill()
    c.strokeStyle = edge
    c.lineWidth = 4
    c.stroke()
    c.beginPath()
    c.moveTo(-53, -93)
    c.quadraticCurveTo(62, 0, -53, 93)
    c.strokeStyle = white
    c.stroke()
    star(c, 6, 0, 18, white)
    c.restore()
    // Torn context pages fly in opposite directions on the return pass.
    c.save()
    c.translate(grid(-s * (66 + age * 2)), grid(42 - age * 6))
    c.rotate(s * age * 0.08)
    pixel(c, -11, -13, 22, 28, edge)
    pixel(c, -9, -11, 18, 24, white)
    for (let j = 0; j < 4; j++) pixel(c, -6, j * 4 - 7, j === 3 ? 6 : 12, 2, edge)
    c.restore()
  }
}

function scan(c: Ctx, t: number) {
  const [light, edge, glint] = tones[5]
  const y = -96 + ((t * 16) % 192)
  for (let i = -4; i <= 4; i++) {
    const x = i * 18
    for (let k = 0; k < 4; k++) {
      const h = ((t * 5 + 412 + i * 51 + k * 16) % 202) - 100
      pixel(c, x, h, k % 2 ? 4 : 8, 6, k === 3 ? glint : edge)
    }
  }
  pixel(c, -85, y - 3, 170, 10, edge)
  pixel(c, -85, y, 170, 3, glint)
  const r = max(34, 100 - t * 11)
  for (const s of [-1, 1]) {
    trace(c, [s * r, 0, 0, s * r, -s * r, 0], 9, edge, glint)
    pixel(c, r * s - 3, -10, 6, 20, light)
  }
  if (t >= 6) {
    pixel(c, -16, -15, 34, 32, ink)
    mark(c, 5, 0, 0, 3)
  }
}

function shutter(c: Ctx, t: number) {
  const [light, edge, glint] = tones[6]
  const r = 125 - 43 * unit(t / 6)
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      trace(c, [s * (r - 32), v * r, s * r, v * r, s * r, v * (r - 32)], 11, edge, white)
    }
    for (let i = 0; i < 4; i++) pixel(c, s * r - 4, i * 18 - 30, 8, 8, light)
  }
  const lens = 8 + 47 * unit(abs(t - 6) / 6)
  c.save()
  c.rotate(min(t, 13) * 0.09)
  for (let i = 0; i < 6; i++) {
    c.rotate(tau / 6)
    trace(c, [lens, 0, lens * 0.5, lens * 0.87, lens * 0.16, 65], 6, edge, light)
  }
  c.restore()
  if (abs(t - 6) < 4) {
    const flash = 1 - abs(t - 6) / 4
    halo(c, 0, 0, 98 * flash, glint)
    star(c, 0, 0, 36 * flash, glint)
    c.save()
    c.rotate(PI / 4)
    star(c, 0, 0, 24 * flash, white)
    c.restore()
  }
  star(c, r, -r, 15, glint)
}

function mirrorOrbit(c: Ctx, t: number) {
  const [light, , red] = tones[7]
  const r = 86 + 10 * sin(t * 0.25)
  for (const s of [-1, 1]) {
    const a = 0.17 * t + (s * PI) / 2
    const color = s > 0 ? light : red
    const path = []
    for (let i = 0; i <= 12; i++) {
      const b = a - i * 0.21
      path.push(cos(b) * r, sin(b) * r)
    }
    trace(c, path, 12, color, white)
    star(c, path[0], path[1], 14, white)
  }
}

function mirror(c: Ctx, t: number) {
  const [light, , red] = tones[7]
  // Keep the moving orbit behind the torso and the taiji seal in front.
  c.translate(0, 14)
  c.rotate(t * 0.17)
  c.fillStyle = ink
  c.beginPath()
  c.arc(0, 0, 38, 0, tau)
  c.fill()
  for (const [color, contrast] of [
    [light, red],
    [red, light],
  ]) {
    c.rotate(PI)
    c.fillStyle = color
    c.beginPath()
    c.arc(0, 0, 34, 0, PI)
    c.arc(-17, 0, 17, PI, 0)
    c.arc(17, 0, 17, PI, 0, true)
    c.fill()
    c.fillStyle = contrast
    c.fillRect(-21, -4, 8, 8)
  }
}

function beam(c: Ctx, t: number, dx: number, dy: number) {
  const [light, edge, glint] = tones[8]
  if (t < 22) {
    const r = min(1, t / 6)
    const w = 34 * unit((22 - t) / 12)
    const x = dx * (1 - r)
    const y = dy * (1 - r)
    trace(c, [dx, dy, x, y], w, edge, light)
    trace(c, [dx, dy, x, y], w * 0.57, glint, white)
    for (const s of [-1, 1]) {
      trace(c, [dx, dy + s * 32, x, y + s * 14], 5, edge, glint)
      for (let i = 0; i < 5; i++) {
        const a = (((i * 5 + 2 * t) % 23) / 23) * r
        pixel(c, dx * (1 - a), dy * (1 - a) + s * 22, 12, 4, white)
      }
    }
    star(c, x, y, w * 1.15, white)
  }
  if (t >= 6) {
    const r = 18 + (t - 6) * 1.9
    ring(c, 0, 0, r * 0.52, r * 1.4, light, 8)
    ring(c, 0, 0, r * 0.52, r * 1.4, glint, 3)
    mark(c, 8, 0, -r * 1.4, 3)
  }
}

function waveform(c: Ctx, t: number) {
  const [light, edge, glint] = tones[9]
  // The leading pulse opens on the same tick as the cleanse.
  for (let k = 0; k < 3; k++) {
    const u = (t - 6 - 5 * k) / 20
    if (u < 0 || u >= 1) continue
    const x = 56 + 66 * u
    for (const s of [-1, 1]) {
      const points = [s * x, -44, s * (x + 14), -22, s * (x + 14), 22, s * x, 44]
      trace(c, points, 10 - u * 7, edge, k === 1 ? glint : light)
    }
  }
  for (let i = -7; i <= 7; i++) {
    const amp = unit(t / 6) * (1 - abs(i) / 9)
    const h = 3 + amp * (7 + 25 * abs(sin(i * 0.75 - t * 0.39)))
    const x = i * 9
    pixel(c, x - 4, 58 - h, 8, 2 * h + 4, ink)
    pixel(c, x - 2, 60 - h, 4, 2 * h, i % 3 ? light : glint)
    pixel(c, x - 2, 60 - h, 4, 4, white)
  }
}

function pulse(c: Ctx, t: number, dx: number, dy: number) {
  const [pink, purple, gold] = tones[10]
  // Crossed laces close on the marked spot, then the heart bursts.
  const travel = unit(1 - t / 6)
  const x = dx * travel, y = dy * travel - 38 * sin(PI * travel)
  halo(c, x, y, 60, pink)
  if (t <= 6) {
    for (const s of [-1, 1])
      trace(c, [x + dx * 0.18, y + dy * 0.18 + s * 18, x, y], 8, purple, pink)
    mark(c, 10, x, y, 5 + round(t / 2))
    return
  }
  const radius = min(98, 40 + (t - 6) * 7)
  for (const s of [-1, 1]) {
    trace(c, [-radius, s * radius, radius, -s * radius], max(3, 22 - t), purple, pink)
    star(c, s * radius, -radius, 8, gold)
    for (let i = 0; i < 3; i++)
      mark(c, 10, s * (23 + i * 29), 44 + 17 * sin(i * 4) - (t - 6) * (3 + i), 2)
  }
  if (t < 14) star(c, 0, 0, 4 * (14 - t), white)
}

function parallel(c: Ctx, t: number) {
  const [blue, violet, pink] = tones[11]
  // A reverse-running dial splits into two streams around the player.
  const r = 42 + 27 * unit(t / 6)
  ring(c, 0, 0, r, r, violet, 10)
  ring(c, 0, 0, r, r, blue, 3)
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    const k = i % 3 ? 4 : 8
    pixel(c, cos(a) * r - k / 2, sin(a) * r - k / 2, k, k, white)
  }
  const angle = -t * 0.24
  trace(c, [0, -r * 0.45, 0, 0, r * 0.75 * cos(angle), r * 0.75 * sin(angle)], 8, violet, white)
  for (const s of [-1, 1]) {
    const x = s * cos(angle) * r, y = s * sin(angle) * r
    halo(c, x, y, 36, s > 0 ? pink : blue)
    mark(c, 11, x, y, 3)
  }
}

function torque(c: Ctx, t: number, dx: number, dy: number) {
  const [cyan, navy, frost] = tones[12]
  if (t < 14) {
    const u = unit(t / 6)
    for (const s of [-1, 0, 1]) {
      const trail = []
      for (let i = 0; i <= 8; i++) {
        const v = i / 8 * u
        trail.push(dx * (1 - v) - 14 * sin(PI * v), dy * (1 - v) + (1 - v) * s * 22 + 29 * sin(PI * v))
      }
      trace(c, trail, s ? 6 : 13, navy, s ? cyan : white)
    }
  }
  if (t < 6) return
  const r = 14 + 88 * unit((t - 6) / 16)
  ring(c, 0, 0, r, r, navy, 8)
  ring(c, 0, 0, r, r, cyan, 4)
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4 + t * 0.06
    const h = r + (i % 2 ? 14 : 30)
    trace(c, [r * cos(a), r * sin(a), h * cos(a), h * sin(a)], 7, navy, frost)
  }
  if (t < 17) star(c, 0, 0, 4 * (17 - t), white)
}

const skills = [lightning, ward, twins, tide, moon, scan, shutter, mirror, beam, waveform, pulse, parallel, torque]

// Draw using the simulation clock only. Replaying a rollback must reproduce
// both the warning and the strike on the same ticks as the collision checks.
export function drawPartnerFx(c: Ctx, b: Battle, front: boolean, aspect = 1) {
  for (const e of b.effects) {
    if (e.kind !== 'partnerCast' && e.kind !== 'partnerBlast') continue
    const caster = e.mate && b.mates ? b.mates[e.owner] : b.players[e.owner]
    const ally = caster.ally
    const id = caster.id
    const [light, edge, glint] = tones[id]
    const x = grid(e.x)
    const scale = actorHeight(b, caster) / 248
    const chest = 64 + 104 * scale
    const y = grid(e.y + e.z - chest)
    const ax = e.vx ?? ally?.x ?? caster.x
    const ay = e.vy ?? (ally ? ally.y + ally.z : caster.y + caster.z)
    const [palm, lift] = castOrigins[id]
    const handX = grid(ax + e.dir * palm * castScale * aspect)
    const handY = grid(ay - 64 - lift * castScale)
    c.save()
    c.lineJoin = 'bevel'
    if (e.kind === 'partnerCast') {
      if (!front && ally?.inv) {
        const center = ay - 64 - companionH / 2
        halo(c, ax, center, 115 * castScale, '#ffc142')
        ring(c, ax, center, 81 * castScale * aspect, 100 * castScale, '#fffac4', 3)
      }
      windup(c, id, e, handX, handY, front)
    } else {
      const t = e.age
      c.globalAlpha *= unit((e.life - t) / 13)
      if (!front) {
        const pulse = unit(1 - abs(t - 6) / 10)
        halo(c, x, y, 103 + 70 * pulse, edge)
        ring(c, x, 526 + e.z, 64 + t * 2, 16 + t * 0.5, light, 3)
        if (id === 7) {
          c.translate(x, y)
          c.scale(e.dir * scale, scale)
          mirrorOrbit(c, t)
        }
      } else {
        if (t < 7) star(c, handX, handY, (32 - 4 * t) * castScale, glint)
        c.translate(x, y)
        c.scale(e.dir, 1)
        c.save()
        c.scale(scale, scale)
        skills[id](c, t, ((handX - x) * e.dir) / scale, (handY - y) / scale)
        c.restore()
        if ((id === 9 || id === 11) && b.mates && t >= 6) {
          const mate = (caster.mate ? b.players : b.mates)[caster.index]
          if (!mate.fallen && mate.hp > 0) {
            c.translate(grid((mate.x - x) * e.dir), grid(mate.y + mate.z - chest - y))
            c.scale(scale * 0.75, scale * 0.75)
            if (id === 11) parallel(c, t)
            else waveform(c, t)
          }
        } else if (id === 10 && e.phase) {
          // A clean hit sends pink hearts back to Lauren. A block cannot heal.
          for (let i = 0; i < 3; i++) {
            const u = (t - 6 - i * 3) / 18
            if (u < 0 || u > 1) continue
            const dx = (caster.x - x) * e.dir * u
            const dy = (caster.y + caster.z - chest - y) * u - 62 * sin(u * PI)
            mark(c, 10, dx, dy, 3 - i * 0.5)
          }
        } else if (id === 0 && e.phase) {
          // Drain sparkles only fly back if the bolt actually stole meter.
          for (let i = 0; i < e.phase; i++) {
            const u = (t - 6 - 2 * i) / 17
            if (u < 0 || u > 1) continue
            const dx = (caster.x - x) * e.dir * u
            const dy = (caster.y + caster.z - chest - y) * u - 74 * sin(u * PI)
            star(c, dx, dy, 11 - i, i % 2 ? light : '#ffe672')
          }
        } else if (
          id === 3 &&
          ally?.hp &&
          abs(ally.x - x) + abs(ally.y + ally.z - 64 - companionH / 2 - y) > 90
        ) {
          c.translate(grid((ally.x - x) * e.dir), grid(ally.y + ally.z - 64 - companionH / 2 - y))
          c.scale(0.74 * castScale, 0.74 * castScale)
          tide(c, t)
        }
      }
    }
    c.restore()
  }
}
