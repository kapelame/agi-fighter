import type { Player } from '../engine/battle'
import { g1SpinTicks } from '../engine/zones'
import { sprite, stamp } from './atlas'
import { drawSummon } from './summons'

type Ctx = CanvasRenderingContext2D
const { sin, cos, round, min, max, PI } = Math
const clamp = (v: number) => min(1, max(0, v))
const ease = (v: number) => v * v * (3 - 2 * v)
const grid = (x: number) => round(x / 2) * 2

// Light, edge and glint. These match the accessories in the assist portraits.
export const tones = [
  ['#9dfaff', '#5470e9', '#fff5ff'],
  ['#ffad48', '#db3e23', '#fff1ab'],
  ['#f98bff', '#7547ed', '#ffe88d'],
  ['#4edcfc', '#1267de', '#c3fffa'],
  ['#cecaff', '#7142c6', '#fff8ab'],
  ['#e9f8ff', '#31529d', '#8ffcff'],
  ['#ff94af', '#ec356c', '#fff090'],
  ['#7ce3ff', '#2555a2', '#ff544d'],
  ['#ff9432', '#f54d16', '#ffef6c'],
  ['#63e1ff', '#2268d6', '#f1fdff'],
  ['#ff81d0', '#8031cf', '#fff3b7'],
  ['#80ddff', '#6644dc', '#ffbfef'],
  ['#48efff', '#1354b7', '#e9feff'],
]
// Cloud, sunburst, four-point star, water, music, Z, waveform, yin-yang,
// hare, chat, heart, iridescent orb and G1's ring visor.
const insignia = [
  ['...###...', '..#***#..', '.#*****#.', '#**#*#**#', '#**#*#**#', '.#######.'],
  ['.#..#..#.', '..#.#.#..', '#..***..#', '.##***##.', '#..***..#', '..#.#.#..', '.#..#..#.'],
  [
    '....#....',
    '...##....',
    '...#*#...',
    '..#***#..',
    '##*****##',
    '..#***#..',
    '...#*#...',
    '....##...',
    '....#....',
  ],
  ['....#....', '...###...', '...#*#...', '..#**##..', '.#**####.', '.#*#####.', '..#####..', '...###...'],
  ['....####*', '..####***', '..#.....*', '..#.....*', '..#...***', '###...***', '###......'],
  ['#########', '......##.', '.....#*..', '....#*...', '...#*....', '..#*.....', '.##......', '#########'],
  [
    '......*..',
    '...#..*..',
    '.#.#..*..',
    '.#.#*.*.*',
    '##*#*#*#*',
    '.#.#*.*.*',
    '...#*.*..',
    '...#..*..',
    '......*..',
  ],
  ['..####...', '.######..', '###**###.', '###*####.', '##*****#.', '****#***.', '.**##**..', '..****...'],
  ['.#....#..', '.##..##..', '.##..##..', '..####...', '.##**##..', '#*#**#*#.', '#**##**#.', '.######..'],
  ['..#####..', '.#######.', '#########', '##*#*#*##', '#########', '.#######.', '..#####..', '..##.....'],
  ['.###.###.', '#**######', '#*#######', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  ['...###...', '.##***##.', '.#**.**#.', '#**....*#', '#..***..#', '#*....**#', '.#**.**#.', '.##***##.', '...###...'],
  ['..#####..', '.##...##.', '##.....##', '#.*****.#', '#.......#', '.#.....#.', '.##...##.', '..#####..'],
]
export function mark(c: Ctx, id: number, x: number, y: number, size: number) {
  const rows = insignia[id]
  const [light, edge, glint] = tones[id]
  const left = grid(x) - 4 * size,
    top = grid(y) - 4 * size
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j]
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue
      const u = left + i * size,
        v = top + j * size
      if (rows[j + 1]?.[i] === '.' || j === rows.length - 1) {
        c.fillStyle = edge
        c.fillRect(u, v + size, size, size)
      }
      c.fillStyle = row[i] === '#' ? light : glint
      c.fillRect(u, v, size, size)
    }
  }
}

// Local dimensions at the same 248 px scale as the human fighters. Feet and
// hips stay put through the transition from anticipation to the striking cel.
const base = {
  heights: [1, 1, 0.84, 0.89, 0.9, 0.98, 0.94, 1.09, 0.64, 0.99, 0.93, 1],
  pivot: [0.52, 0.52, 0.59, 0.5, 0.49, 0.48, 0.45, 0.5, 0.42, 0.4, 0.56, 0.52],
}
// Doubao's sheet uses a consistent head size even in crouch and low sweep.
const doubao = {
  heights: [1, 1, 0.83, 0.87, 0.78, 0.96, 0.84, 1.01, 0.72, 0.99, 0.97, 0.99],
  pivot: [0.48, 0.47, 0.57, 0.56, 0.48, 0.41, 0.45, 0.45, 0.3, 0.33, 0.47, 0.52],
}
// Match the planted foot on each sheet. Jolly's compact plush body sits
// lower, while G1 balances its outstretched side kick on the rear foot.
const profiles: Record<number, typeof base> = {
  9: doubao,
  10: {
    heights: [1, 1, 0.87, 0.87, 0.75, 0.99, 0.82, 1.05, 0.72, 1, 0.98, 0.99],
    pivot: [0.54, 0.53, 0.57, 0.54, 0.5, 0.51, 0.42, 0.52, 0.35, 0.39, 0.56, 0.5],
  },
  11: {
    heights: [0.91, 0.92, 0.73, 0.84, 0.77, 0.92, 0.82, 1, 0.72, 0.96, 0.92, 0.91],
    pivot: [0.48, 0.48, 0.54, 0.49, 0.49, 0.39, 0.38, 0.45, 0.32, 0.31, 0.47, 0.5],
  },
  12: {
    heights: [1, 1, 0.84, 0.86, 0.76, 0.97, 0.8, 1.07, 0.71, 1, 0.96, 0.96],
    pivot: [0.49, 0.48, 0.6, 0.52, 0.51, 0.42, 0.4, 0.45, 0.3, 0.19, 0.5, 0.48],
  },
}
const profile = (id: number) => profiles[id] ?? base

// Use the gameplay atlas and its foot pivots for the scripted follow-up.
export function drawPartnerCel(c: Ctx, id: number, cel: number, x: number, y: number, h: number, dir: number) {
  const { heights, pivot } = profile(id)
  c.save()
  c.translate(round(x), round(y))
  c.scale(dir, 1)
  c.imageSmoothingEnabled = false
  stamp(c, sprite('r' + id, cel), 0, 0, h * heights[cel], pivot[cel])
  c.restore()
}
const windup = [0.48, 0.63, 0.38, 0.57, 0.5, 0.61, 0.39, 0.72, 0.32, 0.44, 0.36, 0.62, 0.72]
const stride = [6, 7, 5, 7, 6, 6, 5, 7, 4, 5, 4, 6, 5]
const bob = [3, 0, 2, 1, 2, 0, 2, 1, 4, 2, 3, 5, 0]
const contactCel = { lp: 5, hp: 6, lk: 8, hk: 9, a: 6, b: 7, c: 10, d: 7 }
const pose = (cel: number, dx = 0, dy = 0, slash = -1, turn = 0) => ({ cel, dx, dy, slash, turn })

// The simulation moves G1's feet. Only rotate the tucked pose about its
// centre here, so the two kicks and the airborne turn all pause on hitstop.
function g1Entry(age: number) {
  const { first, flip, second } = g1SpinTicks
  if (age < first) return pose(4, -8 * sin(PI * age / first))
  if (age >= flip && age < second) return pose(3, 0, 0, -1, -2 * PI * (age - flip) / (second - flip))
  // The entry effect already supplies the two long arcs.
  const u = clamp((age - (age < flip ? first : second)) / 9)
  return pose(9, 30 - 17 * ease(u))
}

function sample(p: Player) {
  const m = p.attack,
    f = p.frame
  if (p.pose === 'ko' || p.pose === 'hit') {
    const push = 11 * clamp(1 - f / 8)
    return pose(11, -push, 0)
  }
  if (p.move && m) {
    const { startup, active, recovery } = m
    const contact = p.move === 'hp' && p.boosted ? 7 : contactCel[p.move]
    const leg = contact === 9 || contact === 8,
      rising = contact === 7
    const drive = [0, 0, 0, 0, 0, 9, 20, 12, 11, 13, 3][contact]
    const beat = p.moveAge - startup
    if (beat < 0) {
      const t = p.moveAge / max(1, startup)
      const coil = windup[p.id]
      const push = t < coil ? -ease(t / coil) : 1.6 * ease((t - coil) / (1 - coil)) - 1
      return pose(leg && t > 0.55 ? 1 : 4, 10 * push)
    }
    if (beat < active) {
      const u = beat / active
      return pose(contact, drive + sin(PI * u) * 5, rising ? -18 * sin(PI * u * 0.76) : 0, u)
    }
    const u = clamp((beat - active) / max(1, recovery))
    if (!p.grounded && u > 0.13) return pose(3)
    if (rising && u < 0.26) return pose(3, 8, -12 * (1 - u / 0.26))
    const recover = leg ? 1 : 4
    return pose(u < 0.38 ? recover : 0, drive * (1 - ease(clamp(u * 2))))
  }
  switch (p.pose) {
    case 'dash':
      return pose(2, p.dashDir === -p.dir ? -7 : 8, -Math.abs(sin(f * 0.52)) * 5)
    case 'jump':
      return pose(3, 6 * sin(p.phase * PI))
    case 'walk': {
      const step = f / stride[p.id],
        phase = Math.floor(step) % 4
      return pose(phase % 2 ? 0 : 1, 2 * sin((step * PI) / 2), -2 * (1 + cos(step * PI)))
    }
    case 'lowguard':
    case 'guard':
      return pose(10, -min(p.guardstun, 6))
    case 'crouch':
      return pose(4)
    case 'cast':
      if (p.id === 12 && !p.cast) return pose(9, 13, 0, clamp((p.phase - 0.85) * 4))
      return pose(4, -4)
    default: {
      if (p.landing > 2) return pose(4)
      const a = (2 * PI * f) / (stride[p.id] * 9)
      return pose(0, 3 * sin(a), -bob[p.id] * (1 - cos(a)))
    }
  }
}

// Fist, shoe or weapon location at first contact, in the atlas's facing
// direction. Kimi's flute is longer than a palm strike, for instance.
const tips = [
  [
    [120, 161],
    [125, 175],
    [125, 159],
    [120, 146],
    [140, 159],
    [127, 146],
    [109, 159],
    [127, 163],
    [120, 145],
    [101, 141],
    [100, 144],
    [119, 132],
    [112, 163],
  ],
  [
    [159, 136],
    [155, 164],
    [170, 132],
    [118, 132],
    [166, 125],
    [141, 148],
    [127, 140],
    [134, 139],
    [134, 125],
    [145, 114],
    [158, 119],
    [178, 105],
    [185, 128],
  ],
  [
    [61, 245],
    [106, 255],
    [94, 236],
    [77, 245],
    [55, 243],
    [104, 244],
    [86, 235],
    [95, 243],
    [88, 226],
    [75, 247],
    [80, 259],
    [81, 246],
    [70, 265],
  ],
  [
    [130, 14],
    [132, 41],
    [130, 30],
    [127, 18],
    [148, 25],
    [143, 21],
    [130, 15],
    [150, 23],
    [114, 25],
    [158, 19],
    [154, 19],
    [166, 21],
    [174, 20],
  ],
  [
    [148, 186],
    [141, 200],
    [159, 175],
    [141, 152],
    [154, 157],
    [150, 150],
    [127, 177],
    [150, 188],
    [143, 166],
    [137, 187],
    [139, 190],
    [147, 157],
    [156, 204],
  ],
]
// Quadratic arcs in local space. Parameter zero coincides with the leading
// edge of the limb on the first active tick and holds there during hitstop.
const paths = [
  [106, -64, -18, 32],
  [88, -120, -99, 35],
  [-65, -114, -224, 41],
  [80, -145, 37, 20],
  [-49, -196, -186, 16],
]
function slash(c: Ctx, p: Player, cel: number, u: number) {
  const id = p.id,
    jab = cel === 5,
    rising = cel === 7
  const [light, edge, glint] = tones[id]
  const [x0, y0] = tips[cel - 5][id]
  const [ax, bx, ay, by] = paths[cel - 5]
  const cx = x0 + 5 * sin(PI * u)
  const cy = -y0 - (rising ? 18 * sin(PI * u * 0.76) : 0)
  const head = 0.29 * ease(clamp(u * 1.55)),
    tail = -0.68 + 0.76 * ease(u)
  const points: { x: number; y: number; nx: number; ny: number; w: number }[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16,
      s = tail + t * (head - tail)
    const vx = ax + 2 * bx * s,
      vy = ay + 2 * by * s
    const len = Math.hypot(vx, vy)
    points.push({
      x: cx + s * (ax + bx * s),
      y: min(-5, cy + s * (ay + by * s)),
      nx: -vy / len,
      ny: vx / len,
      w: sin(PI * t) * (0.32 + t),
    })
  }
  const ribbon = (offset: number, width: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i <= 32; i++) {
      const point = points[i <= 16 ? i : 32 - i]
      const d = offset + (i <= 16 ? width : -width) * point.w
      c.lineTo(grid(point.x + point.nx * d), grid(point.y + point.ny * d))
    }
    c.fill()
  }
  c.save()
  c.globalAlpha *= clamp((1 - u) * 2.4)
  ribbon(0, jab ? 6 : 10, edge)
  ribbon(1, jab ? 4 : 7, light)
  ribbon(2, 2.5, '#fff')
  if (!jab) ribbon(14, 2, glint)
  const tip = points[16]
  mark(c, id, tip.x, tip.y, jab ? 2 : 3)
  for (let i = 0; i < 6; i++) {
    const point = points[16 - i * 2]
    const d = 12 + ((i * 13 + id * 7) % 20) + u * 14
    c.fillStyle = i % 2 ? glint : light
    c.fillRect(grid(point.x + point.nx * d), grid(min(-5, point.y + point.ny * d)), 4, 4)
  }
  c.restore()
}

function dash(c: Ctx, p: Player, t: number) {
  const [light, edge, glint] = tones[p.id]
  const dir = p.dashDir === -p.dir ? 1 : -1
  c.save()
  c.scale(dir, 1)
  for (let i = 0; i < 9; i++) {
    const d = (t * 11 + i * 29) % 73
    const len = round(8 + d * 0.62)
    const x = 36 + d,
      y = -14 - ((i * 37 + p.id * 11) % 140)
    c.fillStyle = edge
    c.fillRect(x, y, len, 5)
    c.fillStyle = i % 2 ? light : glint
    c.fillRect(x, y, len - 3, 2)
  }
  c.restore()
}

function dissolve(c: Ctx, p: Player, body: HTMLCanvasElement) {
  const u = clamp(p.frame / 27)
  const { heights, pivot } = profile(p.id)
  const [light, edge, glint] = tones[p.id]
  c.save()
  c.globalAlpha *= 1 - ease(clamp((u - 0.14) * 1.6))
  stamp(c, body, -8 - 15 * u, -26 * sin(u * PI), 248 * heights[11], pivot[11])
  c.restore()
  if (u < 0.12) return
  c.globalAlpha *= 1 - ease(clamp((u - 0.61) * 2.56))
  for (let i = 0; i < 27; i++) {
    const a = i * 2.4 + p.id * 0.37
    const r = (24 + ((i * 29) % 48)) * (0.8 + u * 0.9)
    c.fillStyle = i % 3 === 0 ? glint : i % 2 ? light : edge
    const size = 3 + ((i * 11) % 7)
    c.fillRect(grid(cos(a) * r - 18), grid(-92 + sin(a) * r - 176 * u * u), size, size)
  }
}

export function drawModelFighter(c: Ctx, p: Player, x: number, y: number, h: number, t: number) {
  const entry = p.id === 12 && p.partnerAge > 0 && p.partnerAge < g1SpinTicks.end && p.pose !== 'hit' && p.pose !== 'ko'
  const torqueKick = p.id === 12 && p.pose === 'cast' && !p.cast && p.phase >= 0.85
  if (p.pose === 'cast' && p.cast <= 16 && !entry && !torqueKick) {
    // Four frames of anticipation, then the model's own signature casting cel.
    const lift = 9 * sin((16 - p.cast) * PI / 16)
    drawSummon(c, p.id, x, y - lift, h, p.dir, 'cast', t)
    return
  }
  if (p.pose === 'win') {
    drawSummon(c, p.id, x, y, h, p.dir, 'win', t)
    return
  }
  const { cel, dx, dy, slash: u, turn } = entry ? g1Entry(p.partnerAge) : sample(p)
  const { heights, pivot } = profile(p.id)
  const body = sprite('r' + p.id, cel)
  const unit = h / 248
  c.save()
  c.translate(round(x), round(y))
  c.scale(p.dir * unit, unit)
  if (torqueKick && !entry) c.translate(17, 0)
  c.imageSmoothingEnabled = false
  if (p.pose === 'ko') {
    dissolve(c, p, body)
    c.restore()
    return
  }
  if (turn) {
    const centre = 124 * heights[cel]
    c.translate(0, -centre)
    c.rotate(turn)
    c.translate(0, centre)
  }
  const dashMove = p.pose === 'dash' && cel === 2
  if (dashMove) dash(c, p, t)
  if (dashMove || (cel === 7 && u >= 0)) {
    c.save()
    c.globalAlpha *= 0.22
    const behind = dashMove && p.dashDir === -p.dir ? 32 : -32
    stamp(c, body, dx + behind, min(0, dy + (dashMove ? 0 : 18)), 248 * heights[cel], pivot[cel])
    c.restore()
  }
  stamp(c, body, dx, dy, 248 * heights[cel], pivot[cel])
  if (u >= 0 && cel >= 5 && cel <= 9) slash(c, p, cel, u)
  else if (cel === 10 && (p.pose === 'guard' || p.pose === 'lowguard')) {
    const [light, edge] = tones[p.id]
    c.save()
    c.globalAlpha *= p.guardstun ? 0.92 : 0.6
    for (const [i, border] of [edge, light, '#fff'].entries()) {
      c.strokeStyle = border
      c.lineWidth = 10 - 4 * i
      c.beginPath()
      c.ellipse(60, -101, 31, 84, 0, -1.26, 1.26)
      c.stroke()
    }
    mark(c, p.id, 90, -98, 2)
    c.restore()
  } else if (cel === 0 && p.pose === 'idle') {
    mark(c, p.id, -86 + 6 * sin(t * 0.069), -146 + 8 * cos(0.077 * t + p.id), 2)
  }
  c.restore()
}
