import type { Normal } from '../data/fighters.ts'
import type { CommandDirection, DirectionMove } from '../engine/directions.ts'

type Ctx = CanvasRenderingContext2D
type Cut = [
  x: number,
  y: number,
  controlX: number,
  controlY: number,
  endX: number,
  endY: number,
  width: number,
]
const color = [
  '#38ffae',
  '#ff9a44',
  '#ab8dff',
  '#4daaff',
  '#bcbfff',
  '#91e9ff',
  '#ff709e',
  '#3af1fe',
  '#ff862e',
  '#56e4ff',
  '#69ff9b',
  '#a498ff',
  '#4de6ff',
]
const clamp = (u: number) => Math.max(0, Math.min(1, u))
const px = (x: number) => Math.round(x / 2) * 2

// Paths are in the fighter's local space at a standing height of 248.
// The heel of a sweep passes near the floor, while a hook doubles back
// from full extension and a launcher ends above the opponent's head.
const cuts: Record<CommandDirection, Record<Normal, Cut>> = {
  forward: {
    lp: [-44, -162, 92, -169, 164, -182, 10],
    hp: [-35, -88, 104, -123, 176, -179, 21],
    lk: [-102, -2, 69, -8, 187, -45, 14],
    hk: [-84, -90, 95, -118, 217, -153, 19],
  },
  back: {
    lp: [45, -138, 89, -164, 168, -169, 11],
    hp: [55, -88, 244, -178, 80, -210, 21],
    lk: [32, -20, 121, -26, 185, -110, 14],
    hk: [73, -45, 218, -129, 91, -265, 22],
  },
  north: {
    lp: [68, -57, 181, -123, 99, -199, 15],
    hp: [23, -33, 159, -150, 67, -269, 24],
    lk: [26, -24, 108, -78, 106, -152, 16],
    hk: [59, -191, 198, -229, 205, -131, 21],
  },
  south: {
    lp: [37, -73, 106, -87, 152, -129, 11],
    hp: [51, -260, 188, -234, 178, -48, 24],
    lk: [54, -99, 89, -16, 180, -32, 13],
    hk: [-108, -55, 108, 29, 207, -90, 20],
  },
}

// Depth shifts leave a short trace on the old lane. Keep it on the ground
// even during a flying attack, and behind the planted leg at landing.
export function drawFootwork(c: Ctx, id: number, move: DirectionMove, age: number) {
  const t = (age + 1) / (move.startup + move.active)
  if (t > 1) return
  const retreat = move.travel < 0 || (move.pull && age < move.startup * 0.4)
  const distance = 52 + Math.abs(move.travel) * 0.58
  c.save()
  c.globalAlpha *= Math.sin(t * Math.PI) * 0.78
  c.scale(retreat ? -1 : 1, 1)
  c.translate(-13, -3)
  c.rotate(Math.atan2(move.lane, distance))
  for (let i = 0; i < 6; i++) {
    const u = (t * 1.4 + i * 0.43) % 1
    const x = px(-distance * u)
    const y = px(-i * 2 - u * (i % 3) * 12)
    c.fillStyle = i % 2 ? '#fffae0' : color[id]
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - 14, y + 4)
    c.lineTo(x - 32 - (i % 3) * 9, y - i)
    c.closePath()
    c.fill()
    c.fillRect(x - 40, y - 5, 4, 4)
  }
  c.restore()
}

// Reused between draws, including the four-player mobile layout.
const n = 14
const x = new Float32Array(n + 1),
  y = new Float32Array(n + 1)
const nx = new Float32Array(n + 1),
  ny = new Float32Array(n + 1)

// Taper both edges and quantize the contour to match the atlas pixels.
// All motion comes from moveAge, so impact freeze also freezes the sparks.
export function drawDirectionalCut(c: Ctx, id: number, move: DirectionMove, age: number, lift: number) {
  const { direction, key, startup, active } = move
  const beat = age - startup
  if (beat < -2 || beat >= active + 4) return
  const [x0, y0, x1, y1, x2, y2, width] = cuts[direction][key]
  const heavy = key[0] === 'h'
  const t = beat / active
  const contact = move.pull ? 0.6 : direction === 'back' && key === 'hk' ? 0.67 : 0.86
  const head = clamp(contact + t * 0.59)
  const tail = clamp((beat - 0.5) / (active + 3))
  const ink = color[id]
  c.save()
  c.globalAlpha *= Math.min(1, (beat + 3) / 3, (active + 4 - beat) / 5)
  // Luo's flying attacks are drawn in profile with both feet off the
  // floor. Lower the trail to follow the raised leg and forward fist.
  if (id === 8 && key === 'hk' && direction === 'north') lift += 57
  if (id === 8 && key === 'hp' && direction === 'forward') lift += 37
  c.translate(move.pull && id !== 8 ? -14 : 0, px(lift))
  // Sample the moving section once. A narrow white core runs through
  // the coloured edge, with a separate jagged filament on heavy blows.
  for (let i = 0; i <= n; i++) {
    const u = tail + (head - tail) * (i / n)
    const v = 1 - u
    x[i] = v * v * x0 + 2 * u * v * x1 + u * u * x2
    y[i] = v * v * y0 + 2 * u * v * y1 + u * u * y2
    const dx = v * (x1 - x0) + u * (x2 - x1)
    const dy = v * (y1 - y0) + u * (y2 - y1)
    const len = Math.max(1, Math.hypot(dx, dy))
    nx[i] = -dy / len
    ny[i] = dx / len
  }
  const ribbon = (size: number, offset: number, fill: string) => {
    c.beginPath()
    for (let i = 0; i <= n * 2; i++) {
      const j = i <= n ? i : n * 2 - i
      const u = j / n
      const r = (offset + size * (i <= n ? 1 : -1) * (1 - u) * 4 * u) * u
      c.lineTo(px(x[j] + nx[j] * r), px(y[j] + ny[j] * r))
    }
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
  ribbon(width * 1.7, 0, ink + '44')
  ribbon(width + 2, 0, '#17193670')
  ribbon(width, 0, ink)
  ribbon(width * 0.46, 2, '#ffffff')
  ribbon(3, -width - 6, ink)
  if (key === 'hk') {
    ribbon(4, 1.1 * width, '#ffffffdf')
    ribbon(6, 1.45 * width, ink)
  } else if (key === 'hp') {
    c.beginPath()
    for (let i = 2; i <= n; i++) {
      const r = i === n ? 0 : width * (0.95 + Math.sin(age * 1.9 + i * 13.7) * 0.45)
      c.lineTo(px(x[i] + nx[i] * r), px(y[i] + ny[i] * r))
    }
    c.strokeStyle = ink
    c.lineWidth = 5
    c.stroke()
    c.strokeStyle = '#fff8da'
    c.lineWidth = 2
    c.stroke()
  }
  for (let i = 0; i < (heavy ? 8 : 4); i++) {
    const j = 2 + ((i * 5 + Math.floor(age)) % (n - 2))
    const r = (i % 2 ? 1 : -1) * (width + ((i * 11 + age * 4) % 23))
    c.fillStyle = i % 3 ? ink : '#fff'
    const size = 3 + (i % 4)
    c.fillRect(px(x[j] + nx[j] * r), px(y[j] + ny[j] * r), size, size)
  }
  c.restore()
}
