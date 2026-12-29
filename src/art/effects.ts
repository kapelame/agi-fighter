/**
 * Battle VFX have no clock of their own. Everything, including each loose spark,
 * is sampled from the simulated tick so pause, KO slow motion and hitstop agree.
 */
import type { Battle, Effect, Player } from '../engine/battle.ts'
import { citations, seedanceZone, inZone, doubaoZone, veoDelay, patchZone, labelZone, g1SpinTicks } from '../engine/zones'
import { samplePose, strikeWeight } from './choreography.ts'
import { drawFighter } from './fighters.ts'
import { paintSU7 } from './su7.ts'
import { actorHeight as height, companionH, gaugeGap, gaugeHalf, pilotOffset } from './battle-layout.ts'
import { drawSummon } from './summons.ts'

type Ctx = CanvasRenderingContext2D
const pilotTags = (b: Battle) => !!b.mates || b.players[0].id === b.players[1].id || b.tick < 160
// Owner is a team number. The second member can still be fighting after
// the first has fallen, so the pilot and the current front fighter can differ.
const actor = (b: Battle, e: Effect) => (e.mate && b.mates ? b.mates[e.owner] : b.players[e.owner])
// Fold and Veo follow the captured opponent even if another runs past.
const captured = (b: Battle, e: Effect) =>
  e.targetMate && b.mates ? b.mates[1 - e.owner] : b.players[1 - e.owner]
const WHITE = '#ffffff',
  INK = '#101233',
  CYAN = '#58faff',
  GOLD = '#ffe567'
const ice = '#56e4ff', pop = '#ff487d'
const tone = [
  '#38ffae',
  '#ff9a44',
  '#ab8dff',
  '#4daaff',
  '#bcbfff',
  '#91e9ff',
  '#ff709e',
  '#3af1fe',
  '#ff862e',
  ice,
  '#69ff9b',
  '#a498ff',
  '#4de6ff',
]
const prism = ['#ff4c7e', '#ffa02b', '#ffe565', '#55ff9c', '#31edff', '#7a9eff', '#df79ff']
const { cos, sin, PI, round, min, max, abs } = Math
const tau = 2 * PI
const clamp = (v: number) => min(1, max(0, v))
const pixel = (n: number) => round(n / 2) * 2
const hash = (i: number) => {
  const v = sin(i * 78.233 + 13.95) * 43758.5453
  return v - Math.floor(v)
}
const fade = (e: Effect, n = 8) => clamp((e.life - e.age) / n)
// Y is the height in the original side view. Z moves the entire local
// coordinate system along the floor, including an airborne actor's shadow.
const screenY = (o: Pick<Effect, 'y' | 'z'>) => o.y - 64 + o.z
const floorY = (e: Effect) => 526 + e.z

// Respect the two corner callouts and the central training / network HUD.
function clearTop(b: Battle, x: number, halfWidth: number) {
  let bottom = 130
  if (abs(x - 640) < halfWidth + 137) bottom = 171
  if (b.mode === 'training') {
    if (abs(x - 640) < halfWidth + 274) bottom = 175
    if (b.players[0].move && abs(x - 640) < halfWidth + 159) bottom = 220
  }
  for (const p of b.players) {
    if ((p.index ? 1280 - x : x) > (b.mates ? 496 : 382) + halfWidth) continue
    // Teammates have separate banners and a shared combo counter.
    const mate = b.mates?.[p.index]
    const banner = b.state === 'fight' && !!(p.specialTimer || mate?.specialTimer)
    const combo = max(p.combo, mate?.combo ?? 0) > 1
    const top = mate ? 141 : p.ally && hasStatus(p) ? 158 : 132
    if (banner) bottom = max(bottom, top + 39)
    if (combo) bottom = max(bottom, mate ? (banner ? 246 : 211) : top + (banner ? 110 : 98))
  }
  return bottom
}

function rect(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(pixel(x), pixel(y), pixel(w), pixel(h))
}

function poly(c: Ctx, color: string, ...p: number[]) {
  c.beginPath()
  c.moveTo(pixel(p[0]), pixel(p[1]))
  for (let i = 2; i < p.length; i += 2) c.lineTo(pixel(p[i]), pixel(p[i + 1]))
  c.closePath()
  c.fillStyle = color
  c.fill()
}

function line(c: Ctx, color: string, width: number, ...p: number[]) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(pixel(p[0]), pixel(p[1]))
  for (let i = 2; i < p.length; i += 2) c.lineTo(pixel(p[i]), pixel(p[i + 1]))
  c.stroke()
}

function ring(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, size = 0, a = 0, b = tau) {
  if (rx <= 0 || ry <= 0) return
  c.beginPath()
  c.ellipse(pixel(x), pixel(y), rx, ry, 0, a, b)
  if (size) {
    c.lineWidth = size
    c.strokeStyle = color
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}

function aura(c: Ctx, x: number, y: number, size: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, color + 'bc')
  g.addColorStop(0.54, color + '48')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - size, y - size, size * 2, size * 2)
}

// Leave the text upright, even on mirrored projectiles.
function text(c: Ctx, str: string, x: number, y: number, color = WHITE, size = 24, stroke = INK) {
  c.save()
  c.translate(pixel(x), pixel(y))
  if (c.getTransform().a < 0) c.scale(-1, 1)
  c.font = pixel(size) + 'px Pixel, Menlo, Consolas, "PingFang SC", monospace'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.lineWidth = 6
  c.lineJoin = 'round'
  c.strokeStyle = stroke
  c.strokeText(str, 0, 0)
  c.fillStyle = color
  c.fillText(str, 0, 0)
  c.restore()
}

function glint(c: Ctx, x: number, y: number, size: number, color: string) {
  const h = size * 0.24,
    w = size * 0.74
  poly(
    c,
    color,
    x - w,
    y,
    x - h,
    y - h,
    x,
    y - size,
    x + h,
    y - h,
    x + w,
    y,
    x + h,
    y + h,
    x,
    y + size,
    x - h,
    y + h,
  )
  if (size > 7) rect(c, x - 2, y - 2, 4, 4, WHITE)
}

function streaks(c: Ctx, t: number, color: string, width: number, height: number, count = 10) {
  for (let i = 0; i < count; i++) {
    const offset = (t * (7 + (i % 4)) + hash(i) * width) % width
    const y = (hash(i + 1) - 0.5) * height
    rect(
      c,
      -offset - 12,
      y,
      min(16 + hash(i + 12) * 66, offset + 6),
      i % 4 === 2 ? 4 : 2,
      i % 3 ? color : WHITE,
    )
  }
}

function burst(c: Ctx, t: number, life: number, r: number, color: string, cold = false) {
  const p = clamp(t / life)
  const out = 1 - (1 - p) ** 3
  const secondary = cold ? '#3284ff' : '#fa4b1d'
  aura(c, 0, 0, r * 0.8, color)
  c.save()
  c.globalAlpha *= clamp((1 - p) * 2.4)
  ring(c, 0, 0, r * out * 0.79, r * out * 0.79, color, max(2, 8 * (1 - p)))
  for (let i = 0; i < 20; i++) {
    const a = (tau * (i + hash(i) * 0.72)) / 20
    const x = cos(a),
      y = sin(a)
    const dist = (0.48 + out * 0.64) * r * (0.45 + hash(i + 95) * 0.9)
    const tail = p * p * dist,
      d = tail + (dist - tail) * 0.28
    const w = (1 - p) * r * (i % 3 ? 0.05 : 0.125)
    poly(
      c,
      i % 2 ? color : secondary,
      x * tail,
      y * tail,
      x * d - y * w,
      y * d + x * w,
      x * dist,
      y * dist,
      x * d + y * w,
      y * d - x * w,
    )
    if (i % 2) line(c, WHITE, 3, x * tail, y * tail, x * dist * 0.8, y * dist * 0.8)
    if (i % 4 === 0) glint(c, x * dist * 1.18, y * dist * 1.18, 6 + 11 * (1 - p), WHITE)
  }
  if (p < 0.59) {
    glint(c, 0, 0, r * (0.72 - p), secondary)
    glint(c, 0, 0, r * (0.57 - p * 0.9), WHITE)
    ring(c, 0, 0, r * (0.6 - p) * 0.34, r * (0.6 - p) * 0.34, WHITE)
  }
  c.restore()
}

function lightning(c: Ctx, x1: number, y1: number, x2: number, y2: number, t: number, color: string, w = 10) {
  const n = max(5, round(Math.hypot(x2 - x1, y2 - y1) / 25))
  const p = [x1, y1]
  for (let i = 1; i < n; i++) {
    const off = (hash((t >> 1) * 19 + i) - 0.5) * 0.18
    p.push(x1 + ((x2 - x1) * i) / n + (y2 - y1) * off, y1 + ((y2 - y1) * i) / n + (x2 - x1) * off)
  }
  p.push(x2, y2)
  line(c, color, w, ...p)
  line(c, WHITE, max(2, w * 0.4), ...p)
}

function trail(c: Ctx, p: number, r: number, color: string, up: boolean) {
  c.save()
  if (up) c.scale(1, -1)
  const a = p * 2 - 1.35
  for (let i = 0; i < 14; i++) {
    const b = a - 1.2 + i * 0.104
    const w = i * 0.8
    ring(c, 0, 0, r, r * 0.87, color, w + 3, b, b + 0.14)
    ring(c, 0, 0, r + 2, r * 0.87 + 2, WHITE, w * 0.6 + 1, b, b + 0.15)
  }
  ring(c, 0, 0, r + 15, r * 0.87 + 15, color, 3, a - 0.64, a + 0.28)
  glint(c, r * cos(a + 0.2), r * 0.87 * sin(a + 0.2), 12, WHITE)
  c.restore()
}

function bodyMotion(c: Ctx, p: Player, scale: number) {
  const { frame: t, look: dir } = p
  const { cel, stroke, dy } = samplePose(p.id, p.pose, t, p.phase, p)
  const tech = p.skill?.technique
  const multi = !!p.skill?.spacing
  // Drive the visual accent from the same limb and clock as the body.
  // In a three-kick sequence, each arc follows its own change of height.
  const pose = multi ? (cel === 6 ? 'lk' : cel === 25 || cel === 7 ? 'hk' : cel === 4 ? 'lp' : 'hp') : p.pose
  const u = stroke < 0 ? 0 : 0.21 + 0.51 * stroke
  const color = tone[p.id]
  c.save()
  const extension = stroke < 0 ? 0 : (p.attack?.extension ?? 0)
  c.translate(pixel(p.x + dir * (extension * scale + strikeWeight(p, scale))), pixel(screenY(p) + dy * scale))
  c.scale(pose === 'dash' ? p.dashDir || dir : dir, 1)
  c.scale(1.07 * scale, 1.15 * scale)
  if (
    (p.id === 0 || p.id === 8) &&
    (pose === 'lp' || pose === 'hp' || pose === 'upper') &&
    u > 0.18 &&
    u < 0.72
  ) {
    // Blue coils and orange flame tails echo the two cover-art silhouettes.
    c.save()
    const f = clamp(min((u - 0.18) * 4, (0.72 - u) * 4))
    c.translate(f * (pose === 'upper' ? 62 : pose === 'lp' ? 116 : 141), pose === 'upper' ? -185 : -136)
    if (pose === 'upper') c.rotate(-1.1)
    c.globalAlpha *= f * 0.7
    if (p.id === 0) {
      for (const sign of [-1, 1]) {
        const y = sign * (22 + sin(t * 0.84) * 9)
        lightning(c, sign > 0 ? -109 : -48, y * 1.9, 0, y, t + sign, '#146dff', 9)
        lightning(c, 0, y, 16, 0, t, CYAN, 6)
      }
    } else {
      for (let i = 0; i < 13; i++) {
        const x = (19 * i + 5 * t) % (i % 2 ? 153 : 60),
          y = (i % 2 ? 1 : -1) * (17 + hash(i) * x * 0.44)
        poly(c, i % 3 ? '#ff620c' : GOLD, -x, y, -x + 8, y + 5, -x + 39, y * 0.76)
      }
      for (const sign of [-1, 1]) {
        c.save()
        c.scale(sign < 0 ? 0.57 : 1, 1)
        poly(
          c,
          '#f83d11',
          15,
          0,
          -6,
          29 * sign,
          -103,
          37 * sign,
          -54,
          17 * sign,
          -93,
          26 * sign,
          -11,
          10 * sign,
        )
        poly(c, '#fff585', 15, 0, -9, 24 * sign, -82, 32 * sign, -16, 17 * sign)
        c.restore()
      }
    }
    c.restore()
  }
  if (pose === 'dash') {
    c.translate(-28, -76)
    streaks(c, t, color, 150, 130, 17)
  } else if (
    (pose === 'cast' && !p.meal && !p.shield && ![26, 27, 11, 14, 25].includes(cel)) ||
    pose === 'upper'
  ) {
    const rise = pose === 'upper'
    const x = rise ? 64 : [82, 69, 68, 78, 79, 86, 83, 88, 88, 80, 82, 86, 82][p.id]
    const y = rise ? -210 : [-143, -137, -141, -139, -138, -138, -142, -136, -138, -138, -139, -142, -138][p.id]
    c.translate(x, y)
    c.globalAlpha *=
      pose === 'upper' ? clamp(1.2 - u) * Number(cel === 27) : clamp(0.92 - p.phase) * clamp(5 * p.phase)
    aura(c, 0, 0, 72, color)
    ring(c, 0, 0, 22 + (t % 9), 22 + (t % 9), color, 4)
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5 + t * 0.24
      glint(c, cos(a) * 33, sin(a) * 33, 6 + i, WHITE)
    }
    if (rise) {
      for (let i = 0; i < 5; i++) {
        const dx = i * 7 - 11
        poly(c, i % 2 ? '#48ffb5c8' : '#fff6', dx, 0, dx + 10, 0, dx - 4, 80 + hash(i + t) * 68)
      }
      c.translate(-52, 69)
      trail(c, u + 0.36, 102, color, true)
    }
  } else if (
    tech !== 'prune' && tech !== 'flipKick' && tech !== 'servo' &&
    ['lp', 'hp', 'lk', 'hk'].includes(pose) && u > 0.18 && u < 0.76
  ) {
    const leg = pose[1] === 'k'
    const big = pose[0] === 'h'
    const unique = !!p.skill
    const rhythmic = tech === 'rhythm' || tech === 'reward' || tech === 'decode'
    const k = (u - 0.18) / 0.58
    c.globalAlpha *= 0.77 * min(1, 0.5 + k * 4, (1 - k) * 3)
    const lowSweep = !big && cel === 25
    const strikeY = p.id === 5 && tech === 'shoulder' ? -100 : p.id === 3 && tech === 'moe' ? -105 : -136
    c.translate(leg ? 42 : 53, leg ? (big ? -115 : lowSweep ? -27 : -47) : strikeY)
    if (lowSweep) {
      ring(c, 23, -7, 103, 26, color, 6, -0.3, 1.85 * k)
      ring(c, 23, -6, 107, 31, WHITE, 3, -0.2, 1.6 * k)
      streaks(c, t, color, 78, 16, 6)
    } else if ((big && [0, 4, 6].includes(p.id)) || leg)
      trail(
        c,
        k + 0.08,
        big ? 92 : 78,
        unique || p.id === 8 ? color : p.id === 0 ? CYAN : big ? GOLD : CYAN,
        leg,
      )
    else {
      c.translate(68, 0)
      streaks(c, t, color, big ? 109 : 63, big ? 42 : 22, big ? 9 : 5)
    }
    if (unique && p.id === 3) {
      // The sparse heavy punch pulls a field of light into a single fist.
      c.translate(76, 0)
      for (let i = 0; i < 11; i++) {
        const a = (i * tau) / 11 + k,
          r = 60 * abs(0.5 - k) * 3 + 21
        rect(c, r * cos(a), r * sin(a), 7, 7, i % 2 ? '#50ffb5' : CYAN)
      }
      aura(c, 0, 0, 68, CYAN)
      glint(c, 0, 0, 35, WHITE)
    }
    if (unique && (p.id === 5 || p.id === 7)) streaks(c, t, CYAN, 196, 138, 18)
    if (rhythmic && p.id === 4) {
      const x = 38 + 16 * (t % 7),
        y = -34 - 6 * (t % 7)
      ring(c, x, y, 9, 6, '#fff1fc')
      line(c, '#eba4ff', 5, x + 6, y, x + 6, y - 26, x + 18, y - 17)
    }
    if (rhythmic && p.id === 8) {
      for (let i = 0; i < 3; i++) {
        const y = (i - 1) * 25
        line(c, i % 2 ? WHITE : GOLD, 5, -22, y, (t * 9 + i * 36) % 72, y)
        glint(c, (t * 9 + i * 36) % 72, y, 13, '#ff9f44')
      }
    }
  }
  c.restore()
}

// The projected barrier and the protective circle use different silhouettes.
function shield(c: Ctx, t: number) {
  c.translate(86, -4)
  c.scale(0.46, 1)
  c.rotate(t * 0.04)
  ring(c, 0, 0, 116, 116, '#ff60193a')
  for (const r of [64, 91, 112]) ring(c, 0, 0, r, r, GOLD, r === 91 ? 6 : 3)
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6)
    rect(c, -5, -55, 10, 35, i % 2 ? '#ff8743' : '#fff5ac')
    poly(c, WHITE, -7, -103, 0, -117, 7, -103, 0, -96)
    line(c, '#ffbd41', 4, -41, -72, 0, -58, 41, -72)
  }
}

function beam(c: Ctx, t: number, length: number, laser: boolean) {
  const color = laser ? '#ff6412' : '#ff9334'
  const h = (laser ? 38 : 13) + sin(t * 1.5) * 4
  for (let k = 4; k > 0; k--) {
    rect(c, 0, -h * k * 0.56, length, h * k * 1.12, [WHITE, WHITE, GOLD, color + 'bc', color + '42'][k])
  }
  for (let i = 0; i < 16; i++) {
    const x = (t * 48 + i * 183) % length
    rect(
      c,
      x,
      (i % 2 ? 1 : -1) * (h + hash(i) * 24),
      min(120, length - x),
      2 + (i % 3) * 2,
      i % 2 ? GOLD : WHITE,
    )
  }
  if (laser) {
    lightning(c, 0, 0, min(length, 500), 0, t, color)
    if (length > 500) lightning(c, 500, 0, length, 0, t + 23, color)
  } else text(c, '200K', 91, -45, GOLD)
  for (let i = 1; i < 4; i++) ring(c, 36 * i, 0, 7, h * (4 - i) + 12, GOLD, 3)
  aura(c, 0, 0, 92, color)
  glint(c, 0, 0, 62, WHITE)
}

function go(c: Ctx, t: number) {
  // A small Go board previews the exact danger zone until the 30th frame.
  if (t < 30) {
    const r = 1.3 + sin(t * 0.5) * 0.2
    poly(c, '#e7a43caa', -97, 12, -65, -17, 65, -17, 97, 12)
    for (let i = -3; i <= 3; i++) line(c, '#702843', 2, i * 32, 12, i * 22, -17)
    for (let i = -1; i <= 1; i++) line(c, '#702843', 2, -80 - i * 10, i * 10, 80 + i * 10, i * 10)
    ring(c, 0, 0, 94 * r, 22 * r, GOLD, 4)
    for (let i = -1; i <= 1; i += 2) {
      const x = i * 26,
        y = -10 - Math.max(0, 12 + i * 4 - t) ** 2 * 1.2
      ring(c, x, y, 32, 17, INK)
      ring(c, x, y - 4, 28, 13, i > 0 ? '#c9d5fe' : '#352844')
      ring(c, x - 6, y - 8, 20, 8, i > 0 ? WHITE : '#595282')
      ring(c, x - 9, y - 10, 7, 3, WHITE)
    }
    if (t > 12) glint(c, 0, -28, t - 10, GOLD)
  } else {
    const height = min(330, (t - 29) * 120)
    poly(c, '#7063ff80', -86, 0, -66, -height, 66, -height, 86, 0)
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 20
      const h = height * (0.8 + hash(i + t) * 0.2)
      poly(c, i % 2 ? '#5793ff' : CYAN, x - 17, 2, x, -h, x + 21, 2)
      rect(c, x, -h * 0.84, 6, h * 0.83, WHITE)
    }
    burst(c, t - 30, 14, 102, CYAN, true)
  }
}

function scroll(c: Ctx, t: number) {
  if (t < 18) {
    ring(c, 0, 0, 120 - 2 * t, 19, '#b884ff', 4)
    line(c, WHITE, 4, -72, 0, 72, 0)
    glint(c, 0, -10, 23, GOLD)
  }
  const h = min(260, t * 18 + 46),
    y = t < 18 ? -420 + 420 * (t / 18) ** 3 : 0
  c.translate(0, y)
  rect(c, -74, -h, 148, h, '#3c2442')
  rect(c, -69, -h, 138, h, '#f8c879')
  rect(c, -60, -h, 120, h, '#fff6cb')
  for (let i = 1; i < 6; i++) {
    for (let j = 0; j < h / 18 - 1; j++) {
      const n = hash(i * 32 + j)
      rect(c, i * 20 - 66, -18 - j * 18, 12, 9, '#735556')
      rect(c, i * 20 - 64, -16 - j * 18, 2 + n * 6, 4, '#fff6cb')
      rect(c, i * 20 - 63, -21 - j * 18, 3, 13, '#735556')
    }
  }
  rect(c, 28, -52, 25, 25, '#da4231')
  text(c, 'K', 41, -39, WHITE, 20, '#da4231')
  for (const dy of [-h, 0]) {
    rect(c, -94, dy - 14, 188, 28, INK)
    rect(c, -90, dy - 10, 180, 20, '#9e4142')
    rect(c, -90, dy - 8, 180, 5, '#f68456')
    for (const x of [-88, 72]) {
      rect(c, x, dy - 12, 16, 24, '#e58519')
      rect(c, x, dy - 9, 16, 10, GOLD)
    }
  }
  if (t >= 18) burst(c, t - 18, 15, 125, '#ffe880')
}

function special(c: Ctx, e: Effect, b: Battle) {
  const { kind, age: t, life } = e
  const p = actor(b, e)
  const k = t / life
  switch (kind) {
    case 'wave': {
      aura(c, 0, 0, 108, '#26ffa9')
      streaks(c, t, '#4bff82', 156, 100, 17)
      for (let i = 0; i < 10; i++) {
        const y = 41 * sin(t * 0.25 + i * 1.75)
        poly(c, i % 2 ? '#178e6b' : '#82ffd5', 18, 0, -80 - hash(t + i) * 52, y, 0, y * 1.2)
      }
      const r = 49 + sin(t * 0.6) * 3
      ring(c, 0, 0, r, r, '#006759')
      ring(c, 0, 0, r - 5, r - 5, '#05df93', 9)
      ring(c, 0, 0, r, r, '#e3ffff', 5)
      text(c, '$7T', 0, 0, '#ebffbd', 40, '#034239')
      glint(c, 38, -34, 19, WHITE)
      break
    }
    case 'shield':
      shield(c, t)
      break
    case 'beam':
      c.translate(70, 0)
      beam(c, t, 570, false)
      break
    case 'go':
      go(c, t)
      break
    case 'fold': {
      const target = captured(b, e)
      c.translate((target.x - e.x) * e.dir, screenY(target) - screenY(e) - 93)
      for (let i = -8; i <= 8; i++) {
        const x = 83 * sin(i * 0.65 + t * 0.4) * cos(k * PI * 0.75),
          y = i * 14
        const back = cos(i * 0.65 + t * 0.4) > 0
        line(c, WHITE, 3, -x, y, x, y)
        ring(c, x, y, 8, 8, back ? '#ccaaff' : CYAN)
        ring(c, -x, y, 7, 7, back ? CYAN : '#ee77ff')
        if (i % 4 === 0) glint(c, x, y, 11, WHITE)
      }
      break
    }
    case 'candles': {
      const fighterH = height(b, p)
      const width = abs(e.vx ?? 290)
      const count = max(4, min(30, round(width / 17)))
      for (let i = 0; i < count; i++) {
        const x = (width * i) / count
        const y = (-i / count) * 82 + sin(i * 1.3) * 26 + k * 27
        const h = hash(i + 7) * 40 + 16
        const col = i % 4 ? '#5dff8d' : '#ff5179'
        rect(c, x, y - h / 2 - 13, 3, h + 26, col)
        rect(c, x - 4, y - h / 2, 11, h, col)
        rect(c, x - 4, y - h / 2, 11, 3, WHITE)
      }
      c.globalAlpha *= 0.45 * (1 - k)
      for (let i = 0; i < 3; i++) {
        const x = (i * width) / 3
        const y = 75 + ((p.z - e.z) * i) / 3
        if (p.model) drawSummon(c, p.id, x, y, fighterH, 1, 'cast', t)
        else drawFighter(c, p.id, x, y, fighterH, 1, 'dash', t)
      }
      break
    }
    case 'scroll':
      scroll(c, t)
      break
    case 'chain': {
      const scale = height(b, p) / 248
      const dx = (p.x - e.x) * e.dir + 38 * scale,
        dy = screenY(p) - 99 * scale - screenY(e)
      const count = max(3, round(Math.hypot(dx, dy) / 34))
      let old = [0, 0]
      for (let i = 0; i <= count; i++) {
        const x = (i * dx) / count,
          y = (i * dy) / count + sin(i * 1.2 + t * 0.24) * 9
        line(c, '#2a6bff', 10, ...old, x, y)
        line(c, WHITE, 3, ...old, x, y)
        ring(c, x, y, 10, 10, '#302878')
        ring(c, x, y, 8, 8, CYAN, 4)
        ring(c, x, y, 4, 4, WHITE)
        old = [x, y]
      }
      aura(c, 0, 0, 50, CYAN)
      glint(c, 0, 0, 38, WHITE)
      break
    }
    case 'sonic':
    case 'sound': {
      const stationary = kind === 'sound'
      aura(c, 0, 0, 92, '#ff6092')
      for (let i = 0; i < 4; i++) {
        const q = (i * 0.25 + t * 0.05) % 1
        const x = stationary ? 0 : -q * 105
        const r = stationary ? 110 * q + 13 : 65 - q * 28
        ring(c, x, 0, stationary ? r : r * 0.42, r, i % 2 ? '#ff758d' : '#ffbe58', 7 * (1 - q) + 2)
        ring(c, x, 0, stationary ? r + 7 : r * 0.42 + 4, r + 6, WHITE, 2)
      }
      for (let i = -7; i <= 7; i++) {
        const h = sin(i * 0.77 + t * 0.31) * 15 + 21
        rect(c, i * 9 - 28, -h * 0.5, 5, h, i % 2 ? '#ffdd58' : WHITE)
      }
      break
    }
    case 'blade': {
      c.rotate(Math.atan2(e.vy ?? 0, abs(e.vx ?? 18)))
      streaks(c, t, CYAN, 97, 35)
      poly(c, '#2675ff', -80, -21, 18, -12, 48, 0, 18, 12, -80, 21, -28, 0)
      poly(c, CYAN, -80, -21, 18, -9, 46, 0, 18, 9, -80, 21, -25, 0)
      poly(c, WHITE, -30, -7, 43, 0, -30, 7, -19, 0)
      glint(c, 18, 0, 15, WHITE)
      break
    }
    case 'car': {
      aura(c, -46, 1, 70, '#008aff')
      streaks(c, t, CYAN, 198, 58)
      poly(c, '#ff862e', -70, 6, -180 - hash(t) * 42, 9, -110, 15, -159, 23, -66, 21)
      poly(c, GOLD, -72, 8, -150, 12, -104, 14, -129, 21, -72, 19)
      drawProp(c, 'car', 0, 4, 1, t)
      break
    }
    default:
      modelSkill(c, e, b)
  }
}

function rain(c: Ctx, e: Effect, b: Battle) {
  const t = e.age
  // Only displace the cloud when the back of the arena would put it behind
  // the HUD. The impact point stays anchored to the targeted lane.
  const inset = max(0, clearTop(b, e.x, 55) + 36 - screenY(e))
  const ground = 590 - e.y - inset
  c.translate(0, inset)
  const q = t % 9
  if (t < 18) {
    const caster = actor(b, e)
    const source = caster.ally?.hp ? caster.ally : caster
    const start = (source.x + source.look * height(b, source) * 0.18 - e.x) * e.dir
    const p = t / 18
    const x = start * (1 - p),
      y =
        (1 - p) * (screenY(source) - height(b, source) * (source.model ? 0.67 : 0.84) - screenY(e) - inset) -
        min(100, ground * 0.23) * sin(p * PI)
    c.translate(x, y)
    c.scale(0.35 + 0.65 * p, 0.35 + 0.65 * p)
    aura(c, 0, 0, 96, CYAN)
    for (let k = 0; k < 7; k++) glint(c, -k * 19, sin(k + t * 0.38) * 31, 12 - k, WHITE)
    drawProp(c, 'cloud', 0, 0, 1, t)
    return
  }
  aura(c, 0, 0, 112, '#749fff')
  for (let i = -4; i <= 4; i++) {
    const y = 36 + ((t * 14 + i * 117 + 902) % (ground - 25))
    const x = i * 22 + sin(t * 0.21 + i) * 6
    // Falling video frames. Each carries a miniature play icon.
    rect(c, x - 13, y - 10, 26, 20, i % 2 ? '#4540c7' : '#1a80db')
    rect(c, x - 11, y - 8, 22, 16, '#75dfff')
    poly(c, WHITE, x - 4, y - 6, x + 6, y, x - 4, y + 6)
    rect(c, x - 9, y - 28, 2, 18, WHITE)
  }
  if (q < 6 && t < 69) {
    const x = sin(t >> 3) * 48
    lightning(c, x, 19, 0, ground, t, '#36acff', 17)
    if (q < 4) lightning(c, -x, 18, 26, ground, t + 5, '#85ffff', 8)
    c.save()
    c.translate(0, ground)
    burst(c, q, 6, 67, CYAN, true)
    c.restore()
  }
  drawProp(c, 'cloud', 0, 0, 1, t)
}

function cage(c: Ctx, t: number) {
  const top = -114 - max(0, 8 - t) ** 2 * 6
  const bottom = top + 222
  rect(c, -102, top, 204, 222, '#ff830b20')
  for (let i = -3; i <= 3; i++) {
    const x = i * 32
    rect(c, x - 5, top, 10, 222, '#f88428ad')
    rect(c, x - 2, top, 4, 222, GOLD)
    poly(c, '#ffdc29', x - 11, top + 1, x, top - 18, x + 11, top + 1, x, top + 13)
    glint(c, x, top + (((i + 4) * 39 + t * 5) % 222), 11, WHITE)
  }
  for (const y of [top, bottom]) {
    rect(c, -116, y - 6, 232, 12, '#ff9a13')
    rect(c, -116, y - 5, 232, 4, '#fffba0')
  }
  rect(c, -71, -23, 142, 46, '#482034')
  rect(c, -68, -20, 136, 40, '#dd4418')
  text(c, '403', 0, 0, WHITE, 29, '#ad350a')
}

function gemini(c: Ctx, t: number, life: number) {
  const p = t / life
  const growth = Math.sin(p * PI) ** 0.5
  c.scale(growth, growth)
  aura(c, 0, 0, 220, '#c454ff')
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16 + p * 0.8
    const x = cos(a),
      y = sin(a)
    const r = 118 + hash(i) * 126
    line(c, prism[i % 7], 4, x * r * 0.54, y * r * 0.54, x * r, y * r)
    glint(c, x * r, y * r, 12 + hash(i) * 22, prism[i % 7])
  }
  for (let j = 0; j < 6; j++) {
    const angle = (1 - p) ** 3 * 1.1
    c.save()
    c.rotate(angle)
    const r = 180 - j * 18
    glint(c, 0, 0, r, j === 5 ? WHITE : prism[(j + 3) % 7])
    c.restore()
  }
  ring(c, 0, 0, 36, 36, '#7581ff')
  glint(c, 0, 0, 42, GOLD)
}

function whale(c: Ctx, e: Effect) {
  const p = e.age / e.life
  c.translate(0, 590 - e.y)
  const grow = clamp(p * 4)
  // Wide, foamy wave with a dark trough below the rising whale's tail.
  for (let band = 0; band < 3; band++) {
    const color = ['#305cdb', '#0c9aef', '#54dfff'][band]
    for (let x = -1300; x < 1300; x += 8) {
      const distance = abs(x)
      if (distance > grow * 1550) continue
      const h =
        (115 - band * 33 + sin(distance * 0.037 + band - e.age * 0.29) * 24 + hash(x + band) * 16) * grow
      rect(c, x, -h, 10, h + 10, color)
      if (band === 0 || band === 2) rect(c, x, -h, 8, 7, '#d9f6ff')
      if (band === 2 && hash(x) > 0.72) {
        const y = -h * 0.67
        rect(c, x, y, 30, 4, '#b2faff')
        rect(c, x + 12, y + 5, 23, 3, '#a5f5ff')
      }
    }
    if (band === 0) {
      c.save()
      c.translate(0, -28 - 84 * grow)
      c.scale(grow, grow)
      c.rotate((p - 0.25) * 0.92)
      drawProp(c, 'whale', 0, 0, 1, e.age)
      c.restore()
    }
  }
  for (let i = 0; i < 40; i++) {
    const q = (hash(i) + p) % 1
    const x = (hash(i + 1) - 0.5) * 830 * q
    const y = 4 * q * (1 - q) * (80 + hash(i + 7) * 220)
    rect(c, x, -y, 6 + (i % 3) * 2, 12 + (i % 4) * 4, i % 2 ? WHITE : CYAN)
  }
}

function rainbow(c: Ctx, t: number) {
  for (let i = 0; i < 7; i++) {
    for (let x = 0; x < 210; x += 6) {
      const y = sin(t * 0.38 + x * 0.046) * 18 + (i - 3) * 11
      rect(c, -x, y, 7, 10, prism[i])
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 41 + t * 3
    const x = -(a % 210),
      y = sin(a * 0.044) * 58
    // Beamed quavers.
    ring(c, x, y, 7, 5, INK)
    ring(c, x + 13, y - 3, 7, 5, INK)
    line(c, WHITE, 4, x + 4, y, x + 4, y - 23, x + 18, y - 26, x + 18, y - 3)
    ring(c, x, y, 5, 4, WHITE)
    ring(c, x + 13, y - 3, 5, 4, WHITE)
  }
  poly(c, '#ffe8fe', -32, -60, 42, 0, -32, 60)
  poly(c, '#7b67ed', -26, -46, 28, 0, -26, 46)
  glint(c, -2, 0, 29, WHITE)
}

function matrix(c: Ctx, e: Effect) {
  const single = e.kind === 'cube'
  const n = single ? 1 : 6
  for (let i = -n; i <= n; i++) {
    for (let j = 0; j < 4; j++) {
      const x = -j * 22 - i * i * 0.92
      const y = i * 19
      if (hash(i * 19 + j + (e.age >> 2)) < 0.27 + j * 0.14) continue
      rect(c, x - 6, y - 6, 16, 16, i % 2 === 0 ? WHITE : CYAN)
      rect(c, x - 4, y - 4, 12, 12, j % 2 ? INK : '#549fc3')
    }
  }
  const s = single ? 20 : 35
  aura(c, 0, 0, s * 2.4, '#9cdbff')
  poly(c, CYAN, -s, -s, s, -s, s, s, -s, s)
  rect(c, -s + 4, -s + 4, s * 2 - 8, s * 2 - 8, INK)
  text(c, 'Z', 0, 0, WHITE, s * 1.5)
}

function camera(c: Ctx, t: number) {
  const w = 162,
    h = 118
  rect(c, -w, -h, w * 2, h * 2, '#ff699b32')
  for (let i = -1; i <= 1; i += 2) {
    for (let j = -1; j <= 1; j += 2) {
      line(c, '#fa5078', 12, i * (w - 48), j * h, i * w, j * h, i * w, j * (h - 40))
      line(c, WHITE, 6, i * (w - 48), j * h, i * w, j * h, i * w, j * (h - 40))
    }
  }
  for (let i = 0; i < 11; i++) rect(c, -153 + i * 29, -h - 4, 14, 8, i % 2 ? '#ffddae' : INK)
  rect(c, -w, -h + ((t * 6) % (2 * h)), 2 * w, 4, '#fff2de88')
  glint(c, 0, 0, 18, WHITE)
  rect(c, -50, -h - 19, 100, 38, INK)
  ring(c, -30, -h, 9, 9, t % 30 > 12 ? '#ff4b68' : '#ffa640')
  text(c, 'REC', 10, -h, WHITE, 26)
  text(
    c,
    '00:00:' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'),
    0,
    h,
    '#ffeaaa',
    20,
  )
}

function project(c: Ctx, e: Effect, b: Battle) {
  const source = actor(b, e).ally
  if (!source || source.hp <= 0) return
  const x = (source.x + 0.31 * companionH * source.dir - e.x) * e.dir
  const y = screenY(source) - screenY(e) - 0.56 * companionH
  const r = clamp(e.age / 9)
  c.globalAlpha *= 0.7 + 0.15 * sin(e.age * 0.29)
  poly(c, '#fc82c026', x, y, 156, -112 * r, 156, 112 * r)
  poly(c, '#ff914017', x, y, -156, -112 * r, -156, 112 * r)
  for (let i = -1; i <= 1; i += 2) {
    line(c, '#ffb58699', 2, x, y, 156, i * 112 * r)
    line(c, '#ffb58699', 2, x, y, -156, i * 112 * r)
  }
  glint(c, x, y, 27, GOLD)
}

function taiji(c: Ctx, t: number) {
  c.rotate(t * 0.034)
  const blue = '#197dff'
  aura(c, 0, 0, 176, blue)
  c.save()
  c.globalAlpha *= 0.73
  ring(c, 0, 0, 108, 108, WHITE)
  ring(c, 0, 0, 108, 108, blue, 0, -PI / 2, PI / 2)
  ring(c, 0, -54, 54, 54, blue)
  ring(c, 0, 54, 54, 54, WHITE)
  ring(c, 0, -54, 14, 14, WHITE)
  ring(c, 0, 54, 14, 14, blue)
  c.restore()
  ring(c, 0, 0, 112, 112, CYAN, 4)
  ring(c, 0, 0, 139, 139, WHITE, 2)
  for (let i = 0; i < 8; i++) {
    c.rotate(PI / 4)
    for (let j = 0; j < 3; j++) {
      const y = -135 + j * 6
      if (i & (1 << j)) {
        rect(c, -20, y, 17, 4, CYAN)
        rect(c, 3, y, 17, 4, CYAN)
      } else rect(c, -20, y, 40, 4, WHITE)
    }
    glint(c, 56, -129, 10, WHITE)
  }
}

function summonMove(c: Ctx, e: Effect, b: Battle) {
  const { kind, age: t, life } = e
  switch (kind) {
    case 'rain':
      rain(c, e, b)
      break
    case 'bars':
      cage(c, t)
      break
    case 'crab':
      streaks(c, t, '#f78839', 95, 40)
      drawProp(c, 'crab', 0, 0, 1, t)
      glint(c, 42, -34, (t % 9) + 7, GOLD)
      break
    case 'text':
      streaks(c, t, '#b489ff', 110, 44)
      aura(c, 0, 0, 82, '#ae79ff')
      text(c, e.text ?? 'Aa', 0, 0, WHITE, 46, '#9638cb')
      glint(c, 22, -25, 24, GOLD)
      break
    case 'clone':
      c.globalAlpha *= 0.58
      aura(c, 0, -88, 142, '#cb75ff')
      drawSummon(c, 2, 0, 0, companionH, 1, 'cast', t)
      c.translate(30, -96)
      trail(c, t / life, 88, '#fa8fff', true)
      break
    case 'star':
      gemini(c, t, life)
      break
    case 'whale':
      whale(c, e)
      break
    case 'prism':
      rainbow(c, t)
      break
    case 'matrix':
    case 'cube':
      matrix(c, e)
      break
    case 'camera':
      camera(c, t)
      break
    case 'taiji':
      taiji(c, t)
      break
    case 'penguin':
      streaks(c, t, CYAN, 168, 135, 16)
      for (let i = 0; i < 8; i++)
        glint(
          c,
          -(t * 3 + i * 16) % 160,
          47 + sin(i * 1.9 + t * 0.44) * 22,
          12 + hash(i) * 14,
          i % 2 ? '#bbfaff' : WHITE,
        )
      drawProp(c, 'penguin', 0, 0, 1, t)
      break
    case 'bomb':
      aura(c, 0, 0, 75, '#ff7126')
      for (let i = 0; i < 3; i++) {
        const a = t * 0.22 + (i * tau) / 3
        ring(c, 0, 0, 50, 50, i % 2 ? GOLD : '#ffba5e', 5, a, a + 1.05)
        glint(c, 50 * cos(a), 50 * sin(a), 12, WHITE)
      }
      c.scale(e.dir, 1)
      drawProp(c, 'bunny', 0, 0, e.dir, t)
      break
    case 'laser': {
      const length = e.dir > 0 ? 1280 - e.x : e.x
      const companion = actor(b, e).ally
      const start = min(companion ? 108 : 194, length * 0.67)
      // Fork the beam above the ears before it converges beyond the face.
      const mx = companion ? (companion.x - e.x) * e.dir : 125
      const my = companion ? screenY(companion) - screenY(e) - companionH + 11 : -156
      lightning(c, mx - 23, my, mx + 53, my - 4, t, '#ff7710', 12)
      lightning(c, mx + 53, my - 4, start, 0, t + 3, '#ff7710', 12)
      lightning(c, mx + 31, my + 13, start, 0, t + 1, '#ff9b0d', 10)
      c.translate(start, 0)
      beam(c, t, length - start, true)
      break
    }
    default:
      special(c, e, b)
  }
}

// The character renderer owns the autonomous companion. Only the entrance
// and its class effects follow the ally, even if the cast left an old anchor.
function assist(c: Ctx, e: Effect, b: Battle) {
  const caster = actor(b, e)
  const ally = caster.ally
  if (!ally || ally.hp <= 0) return
  const id = caster.id
  const t = e.age
  const h = companionH
  const color = tone[id]
  c.translate(pixel((ally.x - e.x) * e.dir), pixel(screenY(ally) - screenY(e)))
  c.scale(e.dir * ally.dir, 1)
  if (t < 42) {
    // Sparks pass from the summoner's hands into a dissolving halo.
    c.save()
    c.globalAlpha *= clamp((42 - t) / 23) * 0.82
    const dx = (caster.x - ally.x) * ally.dir
    const dy = screenY(caster) - screenY(ally) - height(b, caster) * 0.56
    for (let i = 0; i < 6; i++) {
      const f = (t - i * 1.8) / 16
      if (f < 0 || f >= 1) continue
      const x = dx * (1 - f)
      const y = dy * (1 - f) - h * 0.49 * f - sin(f * PI) * 51
      glint(c, x, y, 16 - i * 1.8, i % 2 ? color : WHITE)
    }
    aura(c, 0, -h * 0.51, h * 0.78, color)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12 + t * 0.052
      const y = sin(a) * h * 0.51 - h * 0.52
      glint(c, cos(a) * h * 0.5, y, 6 + hash(i) * 13, i % 3 ? color : WHITE)
    }
    ring(c, 0, -7, 80, 18, color, 4)
    ring(c, 0, -7, 66, 12, WHITE, 2)
    c.restore()
  }
  if (id === 5 && caster.intercept) {
    ring(c, h * 0.36, -h * 0.49, h * 0.17, h * 0.36, CYAN, 3, -PI * 0.47, PI * 0.47)
    const a = sin(t * 0.1)
    glint(c, h * (0.36 + 0.17 * cos(a)), -h * (0.49 + 0.36 * sin(a)), 13, WHITE)
  }
  if (id === 3 && caster.meal) {
    // Charge at ground level so the companion's life gauge remains legible.
    ring(c, 0, -5, 67, 17, INK, 7)
    ring(c, 0, -5, 67, 17, CYAN, 5, -PI / 2, -PI / 2 + tau * clamp(t / e.life))
  }
}

function phantom(c: Ctx, e: Effect, b: Battle) {
  const owner = actor(b, e)
  const fighterH = height(b, owner)
  const id = owner.id
  const q = e.age / e.life
  const moon = id === 4
  const color = moon ? '#adbdff' : '#f472a8'
  const pose = e.pose ?? 'idle'
  const phase = moon ? (e.phase ?? 0) : min(1, 0.35 + q * 0.8)
  const scale = fighterH / 248
  c.save()
  c.globalAlpha *= 0.44
  aura(c, 0, -105 * scale, 145 * scale, color)
  if (owner.model) drawSummon(c, id, 0, 0, fighterH, 1, pose === 'idle' ? 'idle' : 'cast', e.age)
  else drawFighter(c, id, 0, 0, fighterH, 1, pose, e.age, phase)
  c.restore()
  for (let i = 0; i < 8; i++) {
    const y = (i * 30 + e.age * 3) % fighterH
    const x = sin(i + e.age * 0.1) * 54
    rect(c, x - 32, -y, 32, 2, i % 3 ? '#bfdcff9e' : color)
  }
  c.scale(scale, scale)
  if (!moon) {
    c.translate(28, -100)
    trail(c, q, 106, color, pose === 'hk')
  } else {
    if (['hp', 'hk', 'lp', 'lk'].includes(pose) && phase > 0.15 && phase < 0.85) {
      c.save()
      c.translate(38, pose.endsWith('k') ? -75 : -111)
      trail(c, phase, 88, '#c097ff', pose.endsWith('k'))
      c.restore()
    }
    c.save()
    c.rotate(-0.4)
    // A crescent instead of a player tag marks the recorded trajectory.
    c.translate(96, -241)
    c.fillStyle = '#fffbd0'
    c.beginPath()
    c.arc(0, 0, 14, 0.3 * PI, 1.7 * PI)
    c.arc(8, 0, 11, -PI / 2, PI / 2, true)
    c.fill()
    c.restore()
  }
}

function impact(c: Ctx, e: Effect) {
  const t = e.age,
    p = t / e.life
  switch (e.kind) {
    case 'heavy':
    case 'hit':
    case 'blast': {
      const big = e.kind !== 'hit'
      const radius = e.kind === 'blast' ? 184 : big ? 87 : 52
      burst(c, t + 1, e.life + 1, radius, big ? GOLD : '#ffe88f')
      if (big && t > 1) {
        for (let i = 0; i < 10; i++) {
          const a = hash(i + 90) * tau
          const r = radius * p * (0.74 + hash(i))
          rect(c, r * cos(a), r * sin(a) + 95 * p * p, 9, 9, i % 2 ? '#ff6b28' : GOLD)
        }
      }
      break
    }
    case 'breakout': {
      // Keep the centre clear so the first counter-attack is visible.
      const wave = 1 - (1 - p) ** 3
      const rx = 55 + 52 * wave, ry = 86 + 52 * wave
      for (let i = 0; i < 8; i++) {
        const angle = i * PI / 4 + p * 0.3
        const span = 0.33 - p * 0.24
        ring(c, 0, 0, rx, ry, '#fd8528', 7, angle - span, angle + span)
        ring(c, 0, 0, rx, ry, GOLD, 4, angle - span, angle + span)
        glint(c, cos(angle) * rx, sin(angle) * ry, (i % 2 ? 10 : 18) * (1 - p), WHITE)
      }
      break
    }
    case 'perfect':
    case 'block': {
      const perfect = e.kind === 'perfect'
      ring(c, 0, 0, 23 + p * 25, 60 + p * 24, '#14e9ff55')
      ring(c, 0, 0, 23 + p * 25, 60 + p * 24, WHITE, 5)
      burst(c, t + 1, e.life + 1, perfect ? 115 : 62, CYAN, true)
      if (perfect) {
        ring(c, 0, 0, 43 + p * 49, 94 + p * 44, CYAN, 5)
        for (let i = 0; i < 6; i++) {
          const a = ((i + p) * tau) / 6
          glint(c, cos(a) * 64, sin(a) * 92, 18, WHITE)
        }
      }
      break
    }
    case 'dust': {
      for (let i = 0; i < 13; i++) {
        const x = (hash(i) - 0.68) * 196 * p
        const y = -(5 + hash(i + 6) * 51) * p
        const s = max(2, (1 - p) * 32)
        rect(c, x - s, y, s * 2, s * 0.34, '#e5f3ff80')
        rect(c, x - s * 0.24, y - s * 0.34, s, s * 0.38, '#cdeaffb3')
        rect(c, x - s * 0.24, y - s * 0.4, s * 0.6, 4, WHITE)
      }
      break
    }
  }
}

// Passive icons use the owner's palette and the same clock as the reward.
// Draw inside a small side banner, never on the ground's warning layer.
function passiveIcon(c: Ctx, id: number, age: number, color: string) {
  const pulse = sin(age * PI / 14)
  switch (id) {
    case 0: // A funding chart breaks upward.
      for (let i = 0; i < 3; i++) {
        const h = 6 + i * 6 + 4 * clamp((age - i * 3) / 6)
        rect(c, -10 + 8 * i, 10 - h, 6, h, i === 2 ? WHITE : color)
      }
      break
    case 1: // A check lands inside the guard.
      poly(c, color, -10, -8, 0, -12, 10, -8, 8, 4, 0, 12, -8, 4)
      line(c, INK, 3, -5, -2, -1, 2, 6, -5)
      break
    case 2: // Two stones, one exchanged for initiative.
      ring(c, -4, -4, 7, 7, WHITE)
      ring(c, 4, 4, 7, 7, INK)
      ring(c, 4, 4, 7, 7, color, 2)
      rect(c, 0, 0, 4, 2, WHITE)
      break
    case 3: // A breaching whale and its tail.
      ring(c, -3, 0, 9, 7, color)
      rect(c, -8, -2, 2, 2, WHITE)
      poly(c, color, 0, 6, 8, 0, 6, -10 + pulse * 2, 12, -6, 12, 0, 8, 6)
      rect(c, -6, 4, 8, 2, WHITE)
      break
    case 4: // A page of text under a moon.
      ring(c, -2, 0, 10, 10, color)
      ring(c, 2, -4, 8, 8, INK)
      for (let i = 0; i < 3; i++) rect(c, 0, -6 + i * 4, i === 2 ? 6 : 12, 2, WHITE)
      break
    case 5: // Knowledge graph.
      line(c, color, 2, -8, 6, 0, -8, 8, 6, -8, 6)
      rect(c, -12, 2, 8, 8, color)
      rect(c, 4, 2, 8, 8, color)
      rect(c, -4, -12, 8, 8, WHITE)
      break
    case 6: // Five channels of a live mixer.
      for (let i = -2; i <= 2; i++) {
        const h = 3 + 7 * abs(sin(age * 0.19 + i))
        rect(c, 5 * i - 1, -h, 2, 2 * h, i ? color : WHITE)
      }
      break
    case 7: // Retry.
      ring(c, 0, 0, 9, 9, color, 4, -PI, PI * 0.8)
      poly(c, WHITE, -12, -6, 0, -2, -10, 4)
      break
    case 8: // Regenerative braking.
      poly(c, color, -2, -12, 10, -12, 2, -2, 10, -2, -8, 12, -2, 2, -10, 2)
      break
    case 9: // Play through to the end.
      poly(c, color, -8, -10, 8, 0, -8, 10)
      rect(c, 8, -10, 4, 20, WHITE)
      break
    case 10:
      mergeMark(c, color)
      break
    case 11:
      brackets(c, 10, 10, '#ff526c', 7, 3)
      rect(c, -3, -3, 6, 6, WHITE)
      break
    case 12:
      ring(c, 0, 0, 9, 9, color, 2)
      c.save()
      c.rotate(pulse * 0.6)
      ring(c, 0, 0, 12, 4, WHITE, 2)
      c.restore()
      ring(c, 0, 0, 3, 3, '#ff9d33')
      break
  }
}

type CaptionSlot = { x: number; y: number; w: number }
function passiveLabel(c: Ctx, b: Battle, e: Effect, roster: Player[], used: CaptionSlot[]) {
  const p = actor(b, e)
  if (!e.text || !p.hp || p.fallen) return
  const color = tone[p.id]
  const lift = clamp(e.age / 9)
  c.save()
  c.font = '20px Pixel, monospace'
  const w = 24 + Math.ceil(min(168, c.measureText(e.text).width) / 4) * 2
  const y0 = screenY(e) - height(b, p) - 16 - 12 * lift
  // Prefer the trailing shoulder. Keep the space between opponents clear.
  const clear = (a: Player, x: number, y: number) =>
    !a.hp || abs(a.x - x) >= w + height(b, a) * 0.33 ||
    y < screenY(a) - height(b, a) - 18 || y > screenY(a) + 24
  const side = p.dir * (w + 64)
  const edge = max(w + 8, min(1272 - w, e.x))
  for (const anchor of [e.x - side, e.x + side, edge]) {
    const x = pixel(anchor)
    if (x < w + 8 || x > 1272 - w) continue
    const top = clearTop(b, x, w) + 20
    const free = (y: number) =>
      !used.some((s) => abs(s.x - x) < w + s.w && abs(s.y - y) < 38) &&
      roster.every((a) => clear(a, x, y) && (!a.ally || clear(a.ally, x, y)))
    let y = pixel(max(top, y0))
    while (y >= top - 1 && !free(y)) y -= 38
    // A packed corner can leave a single open lane below a teammate's tag.
    if (y < top - 1) {
      y = pixel(max(top, y0)) + 38
      if (y > screenY(p) - 100 || !free(y)) continue
    }
    used.push({ x, y, w })
    c.globalAlpha = fade(e, 11)
    c.translate(x, y)
    poly(c, INK, -w, -16, w, -16, w, 10, w - 6, 16, -w, 16)
    rect(c, -w, -16, 4, 32, color)
    rect(c, -w + 4, -16, (2 * w - 4) * lift, 2, color)
    c.fillStyle = WHITE
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.fillText(e.text, 14, 0, 2 * w - 44)
    c.translate(20 - w, 0)
    passiveIcon(c, p.id, e.age, color)
    glint(c, 10, -10, 8 * sin(PI * clamp(e.age / 16)), color)
    break
  }
  c.restore()
}

const hasCaption = (e: Effect) => e.kind === 'label' || e.kind === 'passive' || (e.kind === 'perfect' && !!e.text)

function labels(c: Ctx, b: Battle, roster: Player[]) {
  // The latest call has priority. Older calls rise to the next free line.
  // If there is no room over a jumping fighter, move the call alongside.
  const used: CaptionSlot[] = []
  for (const p of roster) {
    if (p.fallen || !p.hp) continue
    const tag = screenY(p) - height(b, p) - pilotOffset
    if (p.charging) used.push({ x: p.x, y: tag - 6, w: 53 })
    else if (pilotTags(b) && tag >= 147) used.push({ x: p.x, y: tag, w: 30 })
    if (p.ally?.hp) {
      used.push({ x: p.ally.x, y: max(153, screenY(p.ally) - companionH - gaugeGap - 10), w: gaugeHalf(b) + 2 })
    }
  }
  for (let i = b.effects.length - 1; i >= 0; i--) {
    const e = b.effects[i]
    if (!hasCaption(e) || e.kind === 'passive' || !e.text) continue
    const msg = e.text
    const tint = msg.includes('%') || msg.includes('GUARD') || msg === 'ACT' ? CYAN : GOLD
    const rise = msg === 'THINK' ? 38 : msg === 'ACTION!' ? 46 : msg.length > 19 ? 64 : 0
    const size = msg.length > 14 ? 24 : 28 + (1 - clamp(e.age / 7)) * 5
    const ascii = msg.match(/[ -~]/g)?.length ?? 0
    const w = 10 + ((msg.length - 0.36 * ascii) * size) / 2
    const y0 = screenY(e) - (58 * e.age) / e.life - rise
    const side = e.x < 640 ? 1 : -1
    const margin = w + 12
    for (const d of [0, side, -side]) {
      const x = e.x + d * (w + 95)
      if (x < margin || x > 1280 - margin) continue
      const top = clearTop(b, x, w) + 21
      if (!d && top > screenY(e) + 10) continue
      let y = max(top, y0)
      while (used.some((s) => abs(s.x - x) < w + s.w && abs(s.y - y) < 36)) y -= 37
      if (y < top) continue
      used.push({ x, y, w })
      c.save()
      c.globalAlpha = fade(e, 13)
      text(c, msg, x, y, tint, size)
      c.restore()
      break
    }
  }
  // Resolve ordinary combat callouts first, even when both fire on one frame.
  for (const e of b.effects) if (e.kind === 'passive') passiveLabel(c, b, e, roster, used)
}

function hasStatus(p: Player) {
  return (
    p.resolveBuff ||
    p.controlGuard ||
    p.drain ||
    p.haste ||
    p.pro ||
    p.mark ||
    p.silence ||
    p.banned ||
    p.armor ||
    p.root ||
    p.nextBoost ||
    p.agree ||
    p.laugh ||
    p.caffeine
  )
}

function status(c: Ctx, b: Battle, p: Player) {
  const fighterH = height(b, p)
  const iconHeight =
    fighterH + (p.model ? gaugeGap + 22 : p.charging ? pilotOffset + 31 : pilotTags(b) ? pilotOffset + 20 : 0)
  const auraScale = fighterH / 220
  const t = b.tick
  c.save()
  c.translate(pixel(p.x), pixel(screenY(p)))
  if (p.resolveBuff || p.controlGuard) {
    const guard = p.controlGuard > 0
    const color = guard ? '#ffe579' : '#93ffd3'
    const remaining = p.controlGuard || p.resolveBuff
    c.save()
    c.globalAlpha = min(1, remaining / 15)
    c.scale(auraScale, auraScale)
    // The 3D wall projects gold brackets. The 503 buff pulses in rising pairs.
    for (const sign of [-1, 1]) {
      const x = sign * (80 + 3 * sin(t * 0.19))
      if (guard) {
        line(c, color, 4, sign * 58, -158, x, -139, x, -86, sign * 58, -66)
        poly(c, WHITE, x - 5, -112, x, -124, x + 5, -112, x, -100)
      } else {
        for (let i = 0; i < 3; i++) {
          const y = -38 - ((t * 2 + i * 28) % 84)
          line(c, color, 4, x - 8, y, x, y - 7, x + 8, y)
        }
      }
    }
    c.restore()
  }
  if (p.haste || p.pro || p.armor || p.nextBoost) {
    const color = p.pro ? '#ff9619' : p.haste ? '#d082ff' : CYAN
    ring(c, 0, -7, 78 * auraScale, 18 * auraScale, color, 4)
    for (let i = 0; i < 13; i++) {
      const y = (t * 4 + i * 52) % fighterH
      const x = cos(i * 1.1 + t * 0.05) * 85 * auraScale
      c.globalAlpha = 1 - y / (fighterH + 20)
      if (p.pro) line(c, color, 4, x - 6, -y + 15, x + 4, -y, x - 5, -y, x + 3, -y - 19)
      else glint(c, x, -y, i % 3 ? 8 : 14, color)
    }
    c.globalAlpha = 1
  }
  if (p.drain) {
    const target = (p.drainTarget && b.mates ? b.mates : b.players)[1 - p.index]
    for (let i = 0; i < 8; i++) {
      const u = ((p.drain + i * 7) % 60) / 60
      const x = (target.x - p.x) * u
      const y = (screenY(target) - screenY(p)) * u - 55 - 65 * sin(PI * u) + 18 * sin(t * 0.13 + i)
      glint(c, x, y, 7 + hash(i) * 10, i % 2 ? '#ab9eff' : CYAN)
    }
    ring(c, 0, -15, 88 * auraScale, 26 * auraScale, '#99e0ff', 4)
  }
  const ceiling = clearTop(b, p.x, 83) + 22 - screenY(p)
  const crowding = ceiling > -iconHeight - 27
  c.save()
  if (crowding) c.translate(p.x < 640 ? 105 : -105, ceiling + iconHeight + 30)
  if (p.agree) {
    const y = -iconHeight - 23 + 4 * sin(t * 0.15)
    ring(c, 51, y, 19, 19, INK)
    ring(c, 51, y, 15, 15, '#70ffbb')
    line(c, '#005454', 5, 43, y, 49, y + 6, 59, y - 6)
  }
  if (p.laugh) {
    const y = -iconHeight - 18 + sin(t * 0.22) * 6
    ring(c, -55, y, 19, 19, INK)
    ring(c, -55, y, 15, 15, '#ff91bb')
    rect(c, -63, y - 7, 4, 5, INK)
    rect(c, -51, y - 7, 4, 5, INK)
    ring(c, -55, y + 2, 9, 7, INK, 0, 0, PI)
  }
  c.restore()
  if (p.caffeine) {
    for (let i = 0; i < 9; i++) {
      const y = -(i * 47 + t * 4) % (fighterH - 16)
      const x = cos(i + t * 0.05) * 83 * auraScale
      rect(c, x - 2, y, 5, 17, '#75ff9c')
      rect(c, x - 8, y + 6, 17, 5, '#75ff9c')
    }
  }
  c.save()
  const locked = p.silence || p.banned
  if (crowding || (p.mark && locked && ceiling > -iconHeight - 70))
    c.translate(p.x < 640 ? 100 : -100, ceiling + iconHeight + (p.mark && locked ? 70 : 26))
  if (p.mark) {
    const y = -(iconHeight + 16) + sin(t * 0.12) * 4
    poly(c, INK, -20, y, 0, y - 22, 20, y, 0, y + 22)
    text(c, 'Z', 0, y, CYAN, 25)
  }
  if (locked) {
    const y = -(iconHeight + (p.mark ? 66 : 19)) + sin(t * 0.11) * 6
    const color = p.banned ? '#ffa45a' : GOLD
    ring(c, 0, y - 5, 11, 11, INK, 11, PI, tau)
    ring(c, 0, y - 5, 11, 11, color, 5, PI, tau)
    slab(c, -21, y - 9, 42, 30, INK)
    slab(c, -17, y - 5, 34, 22, color, 4)
    ring(c, 0, y + 3, 5, 5, INK)
    rect(c, -2, y + 5, 5, 8, INK)
  }
  c.restore()
  if (p.root) {
    c.scale(auraScale, auraScale)
    ring(c, 0, -10, 76, 15, CYAN, 5)
    for (let i = -3; i <= 3; i++) {
      const x = i * 20
      poly(c, '#55cfffbb', x - 16, 0, x + 3, -26 - hash(i) * 47, x + 17, 0)
      line(c, WHITE, 3, x - 13, -5, x + 2, -23 - hash(i) * 47)
    }
  }
  c.restore()
}

const backLayer = new Set([
  'servo',
  'reviewGate',
  'delegate',
  'museShield',
  'boostFeed',
  'echo',
  'clone',
  'taiji',
  'candles',
  'dust',
  'rewind',
  'mesh',
  'longtake',
  'decode',
])
const impacts = new Set(['hit', 'heavy', 'block', 'perfect', 'breakout', 'dust', 'blast'])
let surface: Ctx | undefined

function projectileFootprint(c: Ctx, e: Effect, b: Battle) {
  const x = pixel(e.x)
  const y = pixel(floorY(e))
  const r = e.kind === 'cube' || e.kind === 'needle' ? 15 : e.kind === 'car' || e.kind === 'go2' ? 50 : 30
  const color = tone[actor(b, e).id]
  ring(c, x, y, r + 2, 7, '#05092284')
  ring(c, x, y, r, 5, color + '55')
  // Short, luminous inner edge marks the exact lane even on a dark floor.
  ring(c, x, y, r, 5, color, 2, 0, PI)
}

// The rim is the real boundary. Only the thin inner timer moves.
function dangerZone(c: Ctx, e: Effect) {
  const { x, rx, rz } = e
  if (!rx || !rz) return
  const y = floorY(e)
  const t = clamp(e.age / (e.life - 1))
  const color = e.owner ? '#ff6177' : '#54e6ff'
  const light = t > 0.74 ? '#ffe884' : WHITE
  ring(c, x, y, rx, rz, color + (t > 0.74 ? '5a' : '2d'))
  ring(c, x, y, rx, rz, '#150d36', 7)
  ring(c, x, y, rx, rz, color, 3)
  ring(c, x, y, rx - 6, rz - 5, light, 3, -PI / 2, -PI / 2 + tau * t)
  for (const side of [-1, 1]) {
    const edge = x + side * rx
    poly(c, light, edge, y, edge + side * 9, y - 6, edge + side * 9, y + 6)
  }
}

function onLayer(e: Effect, b: Battle, front: boolean) {
  if (e.kind === 'warning') return !front
  if (e.kind === 'partnerCast' || e.kind === 'partnerBlast') return false
  if (e.kind === 'rollbackPatch' || e.kind === 'labelBox') return true
  if (e.kind === 'camera' || e.kind === 'decode' || e.kind === 'seedance' || e.kind === 'doubao') return true
  if (e.kind === 'assist') {
    if (front) return false
    const caster = actor(b, e)
    return !caster.fallen && !!caster.ally?.hp && (e.age < 42 || caster.intercept || !!caster.meal)
  }
  if (e.projectile) {
    const rival = b.opponent(actor(b, e), e.x, e.z)
    let nearest = rival
    // Either enemy's model can intercept, even when its own pilot is far away.
    for (const foe of b.mates ? [b.players[rival.index], b.mates[rival.index]] : [rival]) {
      const ally = foe.ally
      if (foe.fallen || !ally?.hp) continue
      if (abs(ally.x - e.x) < abs(nearest.x - e.x)) nearest = ally
    }
    const behind = e.z < nearest.z - (e.kind === 'matrix' || e.kind === 'prism' ? 50 : 34)
    return front !== behind
  }
  return backLayer.has(e.kind) !== front
}

function hasMotion(p: Player) {
  return !p.fallen && !p.model && !p.directional && ['hp', 'hk', 'lp', 'lk', 'dash', 'cast', 'upper'].includes(p.pose)
}

export function drawEffects(c: Ctx, b: Battle, front: boolean) {
  const roster = b.roster
  const moving = front && roster.some(hasMotion)
  const buffs = !front && roster.some((p) => !p.fallen && (hasStatus(p) || (p.ally?.hp && hasStatus(p.ally))))
  if (!(front ? moving : buffs) && !b.effects.some((e) => (!front && (e.projectile || e.kind === 'partnerCast')) || onLayer(e, b, front)))
    return
  // Keep the complete atlas resolution of the fighters, shadows and assists.
  // Spark geometry is still snapped to a two-pixel grid by the helpers above.
  if (!surface) {
    const sheet = document.createElement('canvas')
    sheet.width = 1280
    sheet.height = 720
    surface = sheet.getContext('2d')!
    surface.imageSmoothingEnabled = false
    surface.lineJoin = 'round'
  }
  const ink = surface
  ink.clearRect(0, 0, 1280, 720)
  if (moving) {
    for (const p of roster) if (hasMotion(p)) bodyMotion(ink, p, height(b, p) / 248)
  }
  if (!front) {
    for (const e of b.effects) {
      if (e.projectile) projectileFootprint(ink, e, b)
      if (e.kind === 'warning' || e.kind === 'partnerCast') dangerZone(ink, e)
    }
  }
  for (const e of b.effects) {
    if (e.kind === 'label' || e.kind === 'passive' || e.kind === 'warning' || !onLayer(e, b, front)) continue
    ink.save()
    ink.translate(pixel(e.x), pixel(screenY(e)))
    ink.scale(e.dir, 1)
    ink.globalAlpha = e.projectile ? 1 : fade(e, 7)
    if (e.kind === 'seedance') storyboard(ink, e, front)
    else if (e.kind === 'doubao') viewfinder(ink, e, front)
    else if (e.kind === 'rollbackPatch') patchCut(ink, e, front)
    else if (e.kind === 'labelBox') annotation(ink, e, front)
    else if (e.kind === 'camera' && !front) project(ink, e, b)
    else if (e.kind === 'decode' && front) predictSlash(ink, e)
    else if (e.kind === 'assist') assist(ink, e, b)
    else if (e.kind === 'echo') phantom(ink, e, b)
    else if (impacts.has(e.kind)) impact(ink, e)
    else summonMove(ink, e, b)
    ink.restore()
  }
  if (front && b.effects.some(hasCaption)) {
    labels(ink, b, roster)
  } else if (buffs) {
    for (const p of roster) {
      if (p.fallen) continue
      if (hasStatus(p)) status(ink, b, p)
      if (p.ally?.hp && hasStatus(p.ally)) status(ink, b, p.ally)
    }
  }
  c.save()
  c.imageSmoothingEnabled = false
  c.drawImage(ink.canvas, 0, 0, 1280, 720)
  c.restore()
}

// Props use a one-pixel ink border baked with each animation frame.
const propFrames = new Map<string, HTMLCanvasElement>()
export function drawProp(c: CanvasRenderingContext2D, kind: string, x: number, y: number, dir: number, t: number) {
  const sizes: Record<string, number[]> = {
    crab: [35, 24, 3],
    car: [186, 68, 1],
    penguin: [48, 49, 3],
    bunny: [28, 32, 3],
    cloud: [49, 29, 3],
    whale: [82, 62, 4],
  }
  if (!sizes[kind]) return
  const [w, h, pixel] = sizes[kind]
  const frame = Math.floor(t / (kind === 'car' ? 2 : kind === 'crab' ? 4 : 6)) & 7
  const flippedBadge = kind === 'bunny' && dir < 0
  const key = kind + frame + (flippedBadge ? 'L' : '')
  let sprite = propFrames.get(key)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = w
    sprite.height = h
    const g = sprite.getContext('2d')!
    const ink = '#10152f',
      white = '#fffeff',
      ice = '#b2dfff',
      gold = '#fff590'
    const bob = [0, 1, 1, 1, 0, -1, -1, -1][frame]
    const box = (col: string, x: number, y: number, a = 1, b = 1) => {
      g.fillStyle = col
      g.fillRect(Math.round(x), Math.round(y), a, b)
    }
    const oval = (col: string, x: number, y: number, rx: number, ry = rx) => {
      for (let j = -ry; j <= ry; j++) {
        const r = Math.floor((rx + 0.35) * Math.sqrt(1 - (j / (ry + 0.35)) ** 2))
        box(col, x - r, y + j, 2 * r + 1)
      }
    }
    const line = (col: string, x1: number, y1: number, x2: number, y2: number, thick = 1) => {
      const n = Math.max(1, Math.abs(x2 - x1), Math.abs(y2 - y1))
      for (let k = 0; k <= n; k++) box(col, x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n, thick, thick)
    }
    // Integer scanlines preserve the hard corners of the small silhouettes.
    const poly = (col: string, ...pts: number[]) => {
      for (let j = 0; j < h; j++) {
        const crosses: number[] = []
        for (let i = 0, l = pts.length - 2; i < pts.length; l = i, i += 2) {
          const a = pts[l + 1],
            b = pts[i + 1]
          if (a > j !== b > j) crosses.push(pts[l] + ((pts[i] - pts[l]) * (j - a)) / (b - a))
        }
        crosses.sort((a, b) => a - b)
        for (let k = 0; k + 1 < crosses.length; k += 2) {
          const start = Math.ceil(crosses[k])
          box(col, start, j, Math.floor(crosses[k + 1]) - start + 1)
        }
      }
      for (let i = 0, l = pts.length - 2; i < pts.length; l = i, i += 2)
        line(col, pts[l], pts[l + 1], pts[i], pts[i + 1])
    }
    const sides = (paint: (n: number) => void) => {
      g.save()
      paint(0)
      g.translate(w, 0)
      g.scale(-1, 1)
      paint(1)
      g.restore()
    }
    switch (kind) {
      case 'crab': {
        // Clawd — little marching feet, independently snapping pincers.
        const body = '#ff822c',
          shade = '#c33627',
          edge = '#722337'
        sides((n) => {
          const stride = (frame + n) & 1 ? 1 : -1
          for (const px of [8, 13]) {
            const dx = px === 8 ? stride : -stride
            box(edge, px, 16, 3, 5)
            box(shade, px + dx, 19, 3, 3)
            box(body, px + dx, 19, 2, 2)
          }
          box(edge, 4, 10, 5, 4)
          box(body, 4, 10, 5, 2)
          g.save()
          g.translate(0, n ? bob : -bob)
          poly(shade, 1, 3, 3, 4, 5, 6, 6, 3, 8, 5, 8, 9, 6, 12, 3, 12, 1, 9)
          poly(body, 1, 3, 3, 4, 5, 6, 6, 3, 8, 5, 7, 9, 4, 10, 2, 9)
          box(gold, 2, 5, 1, 3)
          box(gold, 3, 8, 2)
          box(gold, 6, 4)
          if (stride > 0) box(body, 4, 4, 2, 3)
          g.restore()
        })
        g.translate(0, frame & 1)
        box(edge, 7, 6, 21, 13)
        box(shade, 7, 5, 21, 12)
        box(body, 8, 5, 19, 10)
        box('#ffbb58', 8, 5, 18)
        box(gold, 9, 6, 5)
        sides(() => {
          box('#ffba54', 8, 7, 1, 5)
          box('#ff5133', 9, 13, 3, 1)
          box(ink, 12, 9, 2, 5)
          box(white, 12, 9)
        })
        break
      }
      case 'car':
        paintSU7({ box, line, oval, poly }, frame)
        break
      case 'penguin': {
        const navy = '#273461',
          blue = '#456098',
          red = '#ed2540',
          shade = '#9d1746',
          orange = '#ff902d'
        // Two independently flapping ends behind the head.
        for (let i = 0; i < 2; i++) {
          const k = i ? bob * 2 : -bob * 2,
            dy = i ? 8 : 0
          poly(
            shade,
            16,
            23,
            11,
            20 + dy,
            2,
            17 + dy + k,
            4,
            14 + dy + k,
            1,
            11 + dy + k,
            10,
            14 + dy,
            18,
            18,
          )
          poly(red, 16, 21, 10, 18 + dy, 3, 16 + dy + k, 4, 14 + dy + k, 1, 11 + dy + k, 10, 14 + dy, 18, 18)
          line('#ff805c', 3, 12 + dy + k, 9, 14 + dy)
        }
        oval(ink, 25, 32, 15, 13)
        oval(navy, 25, 31, 14, 12)
        oval(ice, 29, 33, 10, 10)
        oval(white, 30, 32, 9)
        oval(ink, 26, 16, 15, 14)
        oval(navy, 26, 16, 14, 13)
        oval(blue, 24, 9, 8, 4)
        oval('#6689bb', 21, 8, 3, 1)
        poly(navy, 20, 4, 15, 2, 22, 3, 25, 5)
        oval(ice, 30, 19, 11, 9)
        oval(white, 27, 18, 7, 8)
        oval(white, 36, 18, 5, 7)
        oval(ink, 28, 17, 2, 3)
        oval(ink, 37, 17, 1, 3)
        box(white, 28, 15)
        box(white, 37, 15)
        line(ink, 24, 13, 30, 15)
        line(ink, 36, 15, 39, 13)
        oval('#ff8098', 24, 21, 2, 1)
        oval('#ff8098', 39, 21, 1)
        poly('#cb491b', 30, 20, 34, 18, 39, 20, 36, 23, 32, 23)
        poly(orange, 30, 20, 34, 18, 39, 20, 35, 21)
        box(gold, 33, 19, 3)
        poly(shade, 12, 21, 22, 25, 35, 25, 39, 23, 38, 29, 29, 31, 16, 30, 12, 27)
        poly(red, 12, 21, 22, 25, 35, 25, 39, 23, 38, 27, 29, 29, 16, 28, 12, 26)
        line('#ff7856', 15, 23, 24, 26)
        box('#ff7856', 25, 26, 8)
        oval(red, 14, 25, 4)
        box('#ffae6f', 12, 23, 3)
        poly(ink, 15, 28, 20, 33, 11, 37 + bob, 5, 37 + bob, 3, 35 + bob)
        poly(navy, 15, 29, 18, 32, 11, 35 + bob, 5, 35 + bob)
        line(blue, 6, 34 + bob, 14, 30)
        for (const foot of [22, 37]) {
          oval('#bd401d', foot, 43, 6, 4)
          oval(orange, foot + 1, 42, 5, 3)
          box(gold, foot, 40, 4)
          box('#eb6124', foot + 1, 43, 3)
        }
        break
      }
      case 'bunny': {
        const citrus = '#ff751a',
          shade = '#ff3b16',
          fur = '#e9e8ff'
        g.translate(0, bob)
        for (const k of [-1, 1]) {
          g.save()
          if (k > 0) {
            g.translate(w, 0)
            g.scale(-1, 1)
          }
          poly(fur, 11, 16, 5 + bob, 8, 4 + bob, 4, 5 + bob, 2, 8 + bob, 2, 11, 6, 13, 13)
          poly(white, 11, 14, 6 + bob, 8, 5 + bob, 4, 6 + bob, 2, 8 + bob, 2, 11, 6, 12, 13)
          line(citrus, 7 + bob, 4, 10, 11, 2)
          line('#ffbc40', 7 + bob, 4, 9, 9)
          g.restore()
        }
        oval(fur, 13, 24, 6, 5)
        oval(white, 13, 23, 5)
        oval(white, 8, 27, 3, 2)
        oval(white, 19, 27, 3, 2)
        box(ink, 12, 29, 3, 1)
        oval(shade, 13, 22, 7, 2)
        oval(citrus, 13, 21, 7, 2)
        oval(fur, 13, 16, 10, 7)
        oval(white, 13, 15, 10, 6)
        box(ink, 9, 15, 2, 3)
        box(ink, 16, 15, 2, 3)
        box(white, 9, 15)
        box(white, 16, 15)
        box('#ff9e96', 7, 18, 3)
        box('#ff9e96', 20, 18, 2)
        oval(citrus, 22, 20, 4)
        g.save()
        if (flippedBadge) {
          g.translate(45, 0)
          g.scale(-1, 1)
        }
        box(white, 19, 18, 1, 5)
        box(white, 20, 19)
        box(white, 23, 18, 1, 5)
        box(white, 21, 20)
        box(white, 22, 19)
        box(white, 25, 18, 1, 5)
        g.restore()
        oval(fur, 6, 23, 3, 2)
        oval(white, 6, 22, 2, 1)
        break
      }
      case 'cloud': {
        const puff = (shade: string, dy: number) => {
          oval(shade, 23, 11 + dy, 10, 9)
          oval(shade, 35, 13 + dy, 8, 7)
          oval(shade, 40, 18 + dy, 7, 5)
          oval(shade, 12, 15 + dy, 9, 8)
          oval(shade, 8, 19 + dy, 7, 5)
          oval(shade, 23, 19 + dy, 17, 5)
        }
        puff('#4c74cf', 3)
        puff(ice, 1)
        puff('#edf8ff', 0)
        oval(white, 18, 12, 9, 4)
        oval(white, 23, 8, 8, 5)
        oval(white, 13, 13, 8, 5)
        oval(white, 35, 12, 7, 5)
        oval(white, 40, 17, 6, 3)
        box(white, 10, 13, 26, 6)
        for (const x of [21, 31]) {
          if (frame === 6) box('#234cbd', x - 2, 16, 5, 1)
          else {
            oval('#2c59c5', x, 15, 2, 4)
            oval('#629bf2', x, 17, 1)
            box(white, x - 1, 12, 2, 2)
          }
        }
        oval('#85cfff', 15, 19, 3, 1)
        oval('#85cfff', 37, 19, 3, 1)
        break
      }
      case 'whale': {
        // The two lobes meet in a deep V at the top of the flukes.
        const dark = '#163685',
          mid = '#245aca',
          light = '#418af4',
          foam = '#8ffffc'
        sides(() => {
          poly(
            dark,
            1,
            3,
            8,
            7,
            17,
            8,
            28,
            12,
            35,
            17,
            40,
            25,
            40,
            60,
            30,
            60,
            33,
            53,
            34,
            45,
            30,
            38,
            20,
            34,
            12,
            29,
            5,
            19,
            2,
            11,
          )
          poly(
            mid,
            2,
            5,
            9,
            8,
            17,
            9,
            28,
            13,
            35,
            19,
            40,
            26,
            40,
            53,
            36,
            55,
            37,
            46,
            31,
            35,
            21,
            31,
            12,
            24,
            6,
            17,
          )
          poly(light, 3, 7, 8, 8, 17, 9, 28, 13, 35, 19, 40, 26, 40, 38, 34, 29, 23, 23, 13, 19, 8, 15)
          poly('#53c4ff', 3, 6, 9, 8, 18, 9, 28, 13, 35, 19, 40, 26, 32, 20, 24, 17, 15, 15, 9, 12)
          line(foam, 5, 7, 16, 9)
          line(foam, 17, 9, 26, 12)
          line(white, 11, 8, 16, 9)
          line(foam, 27, 13, 32, 16)
          line('#3378e6', 11, 23, 20, 29)
          line('#3378e6', 21, 29, 31, 33)
          line('#89bcff', 15, 18, 20, 20)
          line('#89bcff', 21, 21, 26, 23)
          line('#3b70d8', 35, 40, 36, 47)
          oval('#8cddff', 23, 16 + bob, 2, 1)
          oval('#8cddff', 28, 19 + bob, 1)
          oval(ice, 19, 14 + bob, 1)
          box(white, 24, 15 + bob)
          poly(light, 40, 52, 34, 50, 30, 46, 28, 51, 23, 47, 25, 55, 19, 54, 23, 59, 40, 60)
          poly(foam, 40, 55, 36, 53, 34, 55, 31, 48, 29, 52, 24, 49, 27, 55, 22, 55, 30, 57, 40, 57)
          line(white, 23, 47, 28, 50)
          box(white, 30, 46, 2, 3)
        })
        break
      }
    }
    const outline = document.createElement('canvas')
    outline.width = w
    outline.height = h
    const og = outline.getContext('2d')!
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      og.drawImage(sprite, dx, dy)
    og.globalCompositeOperation = 'source-in'
    og.fillStyle = ink
    og.fillRect(0, 0, w, h)
    og.globalCompositeOperation = 'source-over'
    og.drawImage(sprite, 0, 0)
    sprite = outline
    propFrames.set(key, sprite)
  }
  c.save()
  c.imageSmoothingEnabled = false
  c.translate(Math.round(x), Math.round(y))
  if (dir < 0) c.scale(-1, 1)
  c.drawImage(sprite, -Math.floor((w * pixel) / 2), -Math.floor((h * pixel) / 2), w * pixel, h * pixel)
  c.restore()
}

// Model-specific techniques. Origins match the simulation's contact geometry.
// Borders use stepped corners so the small in-world windows stay readable.
function slab(c: Ctx, x: number, y: number, w: number, h: number, color: string, r = 6) {
  rect(c, x + r, y, w - r * 2, h, color)
  rect(c, x, y + r, w, h - 2 * r, color)
  if (r > 5) rect(c, x + 3, y + 3, w - 6, h - 6, color)
}

function badge(c: Ctx, word: string, x: number, y: number, w: number, col: string, size = 22) {
  slab(c, x - w * 0.5 - 3, y - size * 0.5 - 8, w + 6, size + 18, INK)
  slab(c, x - w * 0.5, y - size * 0.5 - 5, w, size + 10, col)
  slab(c, x - w * 0.5 + 3, y - size * 0.5 - 2, w - 6, size + 4, '#141334', 4)
  text(c, word, x, y, col, size)
}

function memeArt(c: Ctx, e: Effect, scale = 1) {
  c.save()
  c.scale(e.dir * scale, scale)
  drawMemeProp(c, e.kind, 0, 0, e.dir, e.age)
  c.restore()
}

function agree(c: Ctx, t: number) {
  const teal = '#46ffb4',
    forest = '#005454'
  aura(c, 0, 0, 92, '#00efac')
  streaks(c, t, teal, 180, 80, 10)
  c.translate(0, 4 * sin(t * 0.6))
  // A mirrored pair of seals echoes the two strikes of the approval mark.
  if (c.getTransform().a < 0) c.scale(-1, 1)
  for (const x of [-21, 21]) {
    const y = x === 21 ? -4 : 4
    ring(c, x, y, 38, 38, INK)
    ring(c, x, y, 33, 33, teal)
    ring(c, x, y, 27, 27, forest)
    line(c, WHITE, 8, x - 17, y - 1, x - 5, y + 12, x + 17, y - 13)
  }
  glint(c, -56, 14, 8 + (t % 8), WHITE)
  glint(c, 47, -29, 8 + ((t + 3) % 7), GOLD)
}

function research(c: Ctx, e: Effect) {
  const t = e.age
  const bright = '#7bffe8',
    dark = '#065a6e'
  const left = e.x > 1090 ? -1 : e.x < 195 ? 1 : e.dir
  const anchor = left * e.dir
  // Each citation becomes a physical page before the next one is called.
  for (let i = 0; i < citations.hits; i++) {
    const hit = citations.first + citations.repeat * i,
      dt = t - hit
    if (dt > 11 || dt < -21) continue
    const p = clamp((dt + 19) / 19)
    const x = anchor * (1 - p) * (133 + i * 14)
    const y = -184 + 193 * p * p + min(0, -dt * 7)
    c.save()
    c.globalAlpha *= clamp((11 - dt) / 6)
    c.translate(x, y)
    c.rotate((p - 0.7) * 0.55 * anchor + dt * 0.003)
    c.scale(0.67 + p * 0.4, 0.67 + p * 0.4)
    aura(c, 0, 0, 85, '#2ff2c8')
    for (let k = 1; k <= 3; k++) {
      rect(c, -38 + k * 20, -92, 3, k * 32, '#71ffe4')
      rect(c, -44 + k * 27, -123, 5, 41, WHITE)
    }
    poly(c, INK, -42, -57, 22, -57, 43, -34, 43, 57, -42, 57)
    poly(c, '#e9fcff', -38, -53, 20, -53, 39, -32, 39, 52, -38, 52)
    poly(c, bright, 18, -53, 18, -30, 39, -30)
    line(c, dark, 3, 18, -53, 18, -30, 39, -30)
    rect(c, -31, -42, 35, 6, dark)
    for (let j = 0; j < 6; j++) {
      rect(c, -31, -22 + j * 10, 62 - 12 * ((i + j) % 3), 4, j % 2 ? dark : '#2ca9ae')
    }
    badge(c, '[' + (i + 1) + ']', 23, 34, 54, bright, 24)
    c.restore()
    if (dt >= 0) {
      c.save()
      c.scale(1, 0.42)
      burst(c, dt + 1, 13, 141, bright, true)
      c.restore()
    }
  }
  const y = sin(t * 0.25) * 111
  line(c, bright, 3, -95, y, 94, y)
  line(c, '#7bffe85a', 15, -95, y - 9, 94, y - 9)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      line(c, bright, 5, 68 * i, 110 * j, 93 * i, 110 * j, 93 * i, 84 * j)
    }
  const x = anchor * (110 + sin(t * 0.12) * 13)
  aura(c, x, -110, 56, '#32efbf')
  ring(c, x, -110, 27, 27, '#693bda99')
  ring(c, x, -110, 28, 28, INK, 11)
  ring(c, x, -110, 28, 28, bright, 5)
  line(c, INK, 13, x + 22, -88, x + 45, -65)
  line(c, bright, 7, x + 22, -88, x + 45, -65)
  glint(c, x + 8, -118, 12, WHITE)
}

function checkpoint(c: Ctx, e: Effect, b: Battle) {
  const t = e.age,
    k = t / e.life
  const owner = actor(b, e)
  const fighterH = height(b, owner)
  const col = '#ffbf73',
    dark = '#552933'
  const y = 119
  const dx = (owner.x - e.x) * e.dir
  const dy = screenY(owner) - screenY(e) - y
  c.save()
  c.globalAlpha *= 0.27 + 0.12 * sin(t * 0.3)
  if (owner.model) drawSummon(c, owner.id, 0, y, fighterH, 1, 'idle', t)
  else drawFighter(c, owner.id, 0, y, fighterH, 1, 'idle', t, 0.5)
  c.restore()
  if (Math.hypot(dx, dy) > 85) {
    for (let n = 0; n < 7; n++) {
      const q = ((n * 17 + t * 2) % 119) / 119
      rect(c, dx * (1 - q), y + dy * (1 - q) - 22 - 32 * sin(q * PI), 8, 4, col)
    }
  }
  for (let i = 0; i < 3; i++) {
    const r = (t * 0.04 + i / 3) % 1
    ring(c, 0, y - r * 168, 92, 17, '#ffb44c72', 3)
    glint(c, 86 * cos(t * 0.07 + i * 2), y - r * 168, 9, WHITE)
  }
  ring(c, 0, y, 98, 19, dark, 9)
  ring(c, 0, y, 98, 19, col, 4)
  ring(c, 0, y, 98, 19, WHITE, 5, -PI / 2, tau * (1 - k) - PI / 2)
  ring(c, 0, y, 82, 12, '#ffd27054')
  const bx = min(1178, max(102, e.x)) - e.x
  const tx = bx * e.dir
  c.save()
  c.translate(0, max(-265, clearTop(b, e.x, 100) + 48 - screenY(e) - y))
  slab(c, tx - 95, y - 44, 190, 46, INK)
  slab(c, tx - 91, y - 40, 182, 38, dark)
  text(c, '/rewind', tx + 22 * e.dir, y - 22, col, 25, dark)
  rect(c, tx - 87, y - 7, 174 * (1 - k), 5, col)
  for (let i = 0; i < 2; i++) {
    const x = tx - (56 + 14 * i) * e.dir
    poly(c, (t >> 3) % 2 ? WHITE : col, x - 11 * e.dir, y - 23, x + 4 * e.dir, y - 33, x + 4 * e.dir, y - 13)
  }
  c.restore()
  if (k > 0.82) {
    c.save()
    c.translate(0, -6)
    burst(c, t - e.life * 0.82, e.life * 0.18, 144, col)
    c.restore()
  }
}

function compact(c: Ctx, e: Effect) {
  const t = e.age,
    p = clamp(t / 44)
  const r = 164 - 132 * p ** 2
  const col = '#ff9f37'
  const h = 124 - p * 24
  rect(c, -r, -h, 2 * r, 2 * h, '#ed681629')
  for (const d of [-1, 1]) {
    c.save()
    c.scale(d, 1)
    rect(c, r - 8, -h, 16, h * 2, '#40243e')
    rect(c, r - 6, -h, 12, h * 2, col)
    rect(c, r - 5, -h, 4, h * 2, WHITE)
    for (const s of [-1, 1]) {
      rect(c, r - 32, s * h - 4, 41, 9, col)
      rect(c, r - 28, s * h - 2, 35, 3, WHITE)
    }
    for (let i = 0; i < 7; i++) {
      poly(c, GOLD, r, -82 + i * 26, r - 13, -70 + i * 26, r, -58 + i * 26)
      const x = r + 14 + ((((60 + i * 7 - t * 4) % 40) + 40) % 40)
      rect(c, x, -81 + i * 26, 15 + (i % 3) * 7, 5, i % 2 ? WHITE : col)
    }
    for (let i = 0; i < 2; i++) {
      const x = r + 16 + i * 15
      line(c, WHITE, 7, x + 15, -22, x, 0, x + 15, 22)
    }
    c.restore()
  }
  badge(c, '/compact', 0, -144, 148, col, 26)
  badge(c, Math.round(200 - 196 * p * p) + 'K', 0, 113, 88, GOLD)
  if (t >= 44) {
    for (let i = 0; i < 20; i++) {
      const q = t - 44,
        x = (hash(i) - 0.5) * q * 44,
        y = sin(i * 3.7) * q * 26
      rect(c, x, y, 17, 6, i % 2 ? col : GOLD)
    }
    burst(c, t - 43, 12, 140, GOLD)
  }
}

function banana(c: Ctx, e: Effect) {
  const t = e.age
  const r = 1 + 0.09 * sin(t * 0.19)
  ring(c, 0, 17, 65 * r, 12, '#6b392c9f')
  ring(c, 0, 14, 65 * r, 12, GOLD, 3)
  for (let i = 0; i < 4; i++) {
    const a = t * 0.08 + (PI * i) / 2
    glint(c, 65 * cos(a), -15 + sin(a) * 22, 8 + i * 2, ['#58bfff', '#ff6b7d', GOLD, '#91ff64'][i])
  }
  aura(c, 0, -9, 60, '#ffdc25')
  c.translate(0, -5 - abs(sin(t * 0.24)) * 4)
  c.rotate(sin(t * 0.18) * 0.1)
  memeArt(c, e)
}

function videoStrip(c: Ctx, e: Effect, b: Battle) {
  const t = e.age,
    p = clamp(t / veoDelay)
  const opponent = captured(b, e)
  const offset = (opponent.x - e.x) * e.dir
  const fighterH = height(b, opponent)
  const dy = screenY(opponent) - screenY(e) - 119
  const distance = Math.hypot(offset, dy)
  const w = 132,
    h = 136
  const col = prism[3 + ((t >> 3) % 4)]
  // Negative film travels across the two keyframes during the capture.
  c.save()
  c.beginPath()
  c.rect(-w, -h, w * 2, h * 2)
  c.clip()
  rect(c, -w, -h, w * 2, h * 2, '#ad76fc24')
  for (let i = -1; i <= 1; i += 2) {
    rect(c, -w, i * h - 16, w * 2, 32, INK)
    rect(c, -w, i * h - i * 15, w * 2, 4, col)
    for (let j = -1; j < 13; j++) rect(c, -w + j * 23 + ((t * 3) % 23), i * h - i * 10 - 3, 13, 7, WHITE)
  }
  if (distance > 84) {
    c.globalAlpha *= 0.38
    if (opponent.model) drawSummon(c, opponent.id, 0, 114, fighterH, -1, 'idle', t)
    else drawFighter(c, opponent.id, 0, 114, fighterH, -1, 'idle', t)
    c.globalAlpha *= 1.7
  }
  rect(c, -w, -h + ((t * 6) % 265), w * 2, 5, col)
  c.restore()
  for (let i = -1; i <= 1; i += 2) {
    for (let j = -1; j <= 1; j += 2) line(c, col, 6, (w - 32) * i, h * j, w * i, h * j, w * i, (h - 34) * j)
  }
  badge(c, p < 1 ? 'Veo   01' : 'Veo   02', 0, -h, 154, WHITE, 24)
  rect(c, -w, h - 3, 2 * w * p, 5, '#86faff')
  poly(c, WHITE, -w + 2 * w * p - 8, h + 9, -w + 2 * w * p + 8, h + 9, -w + 2 * w * p, h - 7)
  if (t > veoDelay - 10 && t < veoDelay && distance > 20 && inZone(opponent, e.x, e.z, 112, 44)) {
    for (let i = 0; i < 3; i++) line(c, prism[i + 4], 3, offset, dy + 35 * i - 35, 0, 35 * i - 35)
  }
  if (t >= veoDelay) {
    c.save()
    c.globalAlpha *= clamp(1 - (t - veoDelay) / 6)
    rect(c, -w, -h, w * 2, h * 2, WHITE)
    c.restore()
    for (let i = 0; i < 10; i++) glint(c, 128 * cos(i), 135 * sin(i), 14 + hash(i + t) * 27, prism[i % 7])
  }
}

function busy(c: Ctx, t: number) {
  const col = '#7af9ff'
  const r = 120 + sin(t * 0.23) * 4
  ring(c, 0, 0, r, r + 12, '#2460ef32')
  ring(c, 0, 0, r, r + 12, '#2349ab', 7)
  ring(c, 0, 0, r, r + 12, col, 3)
  for (let i = 0; i < 12; i++) {
    const a = t * 0.04 + (i * PI) / 6
    ring(c, 0, 0, r + 7, r + 20, i % 2 ? WHITE : '#78b5ff', 4, a, a + 0.29)
    if (i % 3 === 0) glint(c, r * cos(a), (r + 12) * sin(a), 10, WHITE)
  }
  c.translate(0, 40)
  slab(c, -89, -32, 178, 64, INK)
  slab(c, -85, -28, 170, 56, '#205acc')
  slab(c, -81, -19, 162, 41, '#101448')
  for (let i = 0; i < 3; i++) rect(c, -74 + 10 * i, -26, 6, 5, prism[i])
  text(c, '503 BUSY', -14, 1, WHITE, 24)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8 + ((t >> 2) * PI) / 4
    rect(c, 61 + 11 * cos(a), 10 * sin(a), 5, 5, i < 4 ? col : WHITE)
  }
}

function reasoning(c: Ctx, e: Effect) {
  const t = e.age,
    p = t / e.life
  const depth = Number(e.text) || 0
  c.translate(16, 0)
  const x = 94,
    y = -9
  const col = '#65eaff'
  for (let i = -1; i <= 1; i++) {
    const ax = 66,
      ay = y + i * 74
    for (let j = 0; j < 2; j++) {
      const bx = ax + 56 + j * 20,
        by = ay + 32 * (j - 0.5)
      const lit = depth >= i + 2 || (t >> 3) % 3 === i + 1 || p > 0.7
      line(c, lit ? col : '#58acff9e', lit ? 5 : 3, x, y, ax, ay, bx, by)
      ring(c, bx, by, 10, 10, INK)
      ring(c, bx, by, 8, 8, lit ? WHITE : '#499fff')
    }
    ring(c, ax, ay, 14, 14, depth >= i + 2 ? GOLD : col)
    ring(c, ax, ay, 11, 11, INK)
    text(c, depth >= i + 2 ? '+' : i === 0 ? '?' : i < 0 ? '×' : '!', ax, ay, depth >= i + 2 ? GOLD : col, 21)
  }
  const r = 23 + p * 25 + 4 * sin(t * 0.44) + depth * 5
  aura(c, x, y, 118, '#387dff')
  ring(c, x, y, r, r, '#1b3ce5')
  ring(c, x, y, r, r, col, 5)
  ring(c, x, y, r + 8, r + 8, WHITE, 3, t * 0.14, t * 0.14 + 3)
  text(c, 'R1', x, y, WHITE, 29, '#132f74')
  // The common charge bar owns the countdown above the player.
  badge(c, '<think>', 113, -130, 126, col, 25)
}

function inference(c: Ctx, e: Effect) {
  const t = e.age,
    len = e.dir === 1 ? 1280 - e.x : e.x
  const x0 = min(88, len * 0.6)
  c.translate(x0, 0)
  const n = max(26, len - x0)
  const h = 35 + 4 * cos(t * 0.7)
  rect(c, 0, -h * 1.7, n, h * 3.4, '#2854ff67')
  rect(c, 0, -h * 1.22, n, h * 2.44, '#3577ff')
  rect(c, 0, -h, n, h * 2, CYAN)
  rect(c, 0, -h * 0.6, n, h * 1.2, WHITE)
  for (let i = 0; i < 24; i++) {
    const x = (i * 107 + t * 53) % n
    rect(
      c,
      x,
      (i % 2 ? -1 : 1) * (h + hash(i) * 34),
      min(n - x, 58 + hash(i) * 125),
      i % 4 ? 3 : 6,
      i % 3 ? CYAN : WHITE,
    )
  }
  for (let i = 0; i < n; i += 250) lightning(c, i, 0, min(n, i + 250), 0, t, '#77aeff', 7)
  for (let i = 0; i < 5; i++) {
    const x = (i * 176 + t * 28) % n
    line(c, '#205bc6', 8, x, -26, x + 24, 0, x, 26)
    line(c, CYAN, 3, x, -26, x + 24, 0, x, 26)
  }
  glint(c, 0, 0, 85, WHITE)
  ring(c, 0, 0, 26, 78, WHITE, 6)
  badge(c, '</think>', min(109, n * 0.6), -62, 135, CYAN, 24)
}

function needle(c: Ctx, e: Effect) {
  const t = e.age
  streaks(c, t, '#baacff', 148, 54)
  for (let i = 0; i < 6; i++) {
    const x = -((i * 29 + t * 4) % 138) - 19
    const y = sin(x * 0.072 + t * 0.15) * 18
    glint(c, x, y, 7 + i, prism[i])
  }
  aura(c, 13, 0, 48, GOLD)
  memeArt(c, e, 0.88)
  glint(c, 54, 0, 13, WHITE)
}

function slide(c: Ctx, e: Effect) {
  const number = Number(e.text) || 1,
    t = e.age
  const color = ['#7668ed', '#296ce5', '#ff7045'][number - 1] ?? '#ff8e46'
  aura(c, 0, 0, 85, color)
  streaks(c, t, color, 144, 53, 8)
  c.rotate(0.065 * sin(t * 0.26 + number))
  slab(c, -61, -44, 122, 88, INK)
  slab(c, -57, -40, 114, 80, '#fffafa')
  rect(c, -56, -39, 112, 18, color)
  rect(c, -50, -33, 32, 5, WHITE)
  text(c, number + '/3', 30, -29, WHITE, 18, color)
  if (number === 1) {
    ring(c, -19, 9, 21, 21, color)
    ring(c, -19, 9, 21, 21, '#ff8f37', 0, -PI / 2, PI * 0.15)
    ring(c, -19, 9, 9, 9, WHITE)
    for (let i = 0; i < 3; i++) {
      rect(c, 12, i * 12 - 8, 6, 6, [color, '#ff8f37', '#9c99bf'][i])
      rect(c, 24, i * 12 - 8, 20 - i * 4, 5, '#575398')
    }
  } else if (number === 2) {
    for (let i = 0; i < 6; i++) {
      const h = 10 + i * 6
      rect(c, -42 + i * 15, 29 - h, 11, h, i % 2 ? color : '#41ccfe')
    }
    line(c, INK, 3, -49, -13, -49, 30, 48, 30)
  } else {
    for (let i = 0; i < 4; i++) rect(c, -44, -9 + i * 12, 88, 2, '#bebbe4')
    line(c, color, 6, -45, 26, -14, 7, 1, 16, 38, -11)
    poly(c, color, 20, -9, 43, -15, 40, 6)
    for (const [x, y] of [
      [-45, 26],
      [-14, 7],
      [1, 16],
    ])
      ring(c, x, y, 4, 4, INK)
  }
  glint(c, 55, -34, 14, WHITE)
}

function delivery(c: Ctx, e: Effect) {
  const t = e.age
  if (t < 60) {
    c.save()
    c.rotate(0.13 * sin(t * 0.2))
    for (let i = -3; i <= 3; i += 2) {
      line(c, INK, 5, i * 7, -10, i * 25, -85)
      line(c, WHITE, 2, i * 7, -10, i * 25, -85)
    }
    ring(c, 0, -86, 84, 51, INK, 0, PI, tau)
    ring(c, 0, -86, 79, 46, '#2071df', 0, PI, tau)
    ring(c, 0, -86, 48, 46, '#73e8ff', 0, PI, tau)
    ring(c, 0, -86, 25, 46, '#1554d5', 0, PI, tau)
    for (let i = -2; i <= 2; i++) {
      ring(c, i * 32, -85, 17, 9, INK, 0, 0, PI)
      ring(c, i * 32, -86, 15, 7, i % 2 ? CYAN : '#448df6', 0, 0, PI)
    }
    text(c, 'Z', 0, -108, WHITE, 30, '#1441aa')
    c.restore()
  } else {
    ring(c, 0, 38, 56, 14, '#0a1c4288')
    ring(c, 0, 37, 56, 13, '#91ffb4', 3)
    const y = -64 - ((t * 1.3) % 26)
    rect(c, -3, y, 8, 22, '#65ff93')
    rect(c, -10, y + 7, 22, 8, '#65ff93')
  }
  aura(c, 0, 0, 66, '#46e6ac')
  glint(c, 38, 8, 12 + 4 * sin(t * 0.2), WHITE)
  c.translate(0, t < 60 ? 0 : sin(t * 0.2) * 4)
  memeArt(c, e)
}

function cursor(c: Ctx, e: Effect) {
  const t = e.age,
    end = t >= 48
  if (t < 18) {
    for (let j = 0; j < 2; j++) {
      const r = 112 - ((t * 6 + j * 46) % 97)
      ring(c, 0, 0, r, r, CYAN, 4)
      ring(c, 0, 0, r - 5, r - 5, INK, 2)
    }
  } else if (!end) {
    rect(c, -72, -126, 144, 232, '#56d0ff3d')
    for (let i = 0; i <= 12; i++) {
      for (const sign of [-1, 1]) {
        rect(c, 72 * sign - 2, -126 + i * 19, 4, 12, WHITE)
        rect(c, -72 + i * 12, 116 * sign - 10, 8, 4, WHITE)
      }
    }
    for (const x of [-72, 72])
      for (const y of [-126, 106]) {
        rect(c, x - 7, y - 7, 14, 14, INK)
        rect(c, x - 4, y - 4, 8, 8, CYAN)
      }
    streaks(c, t, '#4db5ff', 200, 175, 17)
    glint(c, 0, 0, 29, CYAN)
  } else {
    // The wastebasket snaps shut after the drag-and-drop.
    c.save()
    c.translate(0, 590 - e.y - 44)
    const gap = max(0, 12 - (t - 48)) * 4
    poly(c, INK, -54, -36, 54, -36, 42, 35, -42, 35)
    poly(c, '#a6e5ff', -48, -31, 48, -31, 37, 30, -37, 30)
    for (let i = -2; i <= 2; i++) rect(c, i * 14 - 3, -22, 6, 44, '#407bd8')
    rect(c, -60, -45 - gap, 120, 18, INK)
    rect(c, -54, -40 - gap, 108, 8, WHITE)
    rect(c, -20, -54 - gap, 40, 10, INK)
    c.restore()
    burst(c, t - 47, 16, 105, CYAN, true)
  }
  c.scale(e.x > 1110 ? -e.dir : e.x < 160 ? e.dir : 1, 1)
  c.translate(t < 18 ? (18 - t) * 4 : 0, t < 18 ? (18 - t) * 2 : 0)
  aura(c, 28, 50, 79, '#48ceff')
  const shape = [0, 0, 80, 67, 50, 67, 69, 107, 43, 119, 24, 78, 0, 104, 0, 0]
  line(c, INK, 10, ...shape)
  poly(c, WHITE, ...shape)
  poly(c, '#8aefff', 11, 25, 59, 60, 36, 60, 55, 105, 47, 108, 25, 62, 11, 79)
  poly(c, '#2779d9', 21, 40, 46, 59, 30, 57, 21, 67)
}

function laugh(c: Ctx, e: Effect) {
  const t = e.age
  const pink = '#ff6497'
  streaks(c, t, pink, 146, 79)
  aura(c, 0, 0, 96, '#ff639a')
  for (let i = 0; i < 2; i++) {
    const r = 32 + ((t * 3 + i * 28) % 58)
    ring(c, 0, 0, r, r * 0.84, i ? pink : GOLD, 5, -1.1, 1.1)
  }
  c.translate(0, sin(t * 0.63) * 7)
  c.rotate(0.18 * sin(t * 0.33))
  ring(c, 0, 0, 49, 47, INK)
  ring(c, 0, 0, 44, 42, pink)
  ring(c, 0, -4, 42, 37, '#ff9a70')
  for (let i = -1; i <= 1; i += 2) {
    line(c, '#4b1638', 6, i * 29, -25, i * 10, -16, i * 26, -9)
    const f = (t * 3) % 24
    ring(c, i * (36 + f), -19 + f * 0.4, 10, 7, INK)
    ring(c, i * (36 + f), -19 + f * 0.4, 8, 5, CYAN)
  }
  ring(c, 0, 1, 29, 29, '#571032', 0, 0, PI)
  rect(c, -23, 2, 46, 7, WHITE)
  ring(c, 0, 23, 14, 6, '#ff4970')
  glint(c, -72, -26, 13 + t % 7, WHITE)
  glint(c, -56, 37, 9 + t % 6, GOLD)
}

function longTake(c: Ctx, e: Effect, b: Battle) {
  const t = e.age
  const who = actor(b, e)
  const fighterH = height(b, who)
  const color = '#ff9063'
  c.save()
  c.globalAlpha *= 0.34
  for (let i = 1; i <= 3; i++) {
    if (who.model) drawSummon(c, who.id, -62 * i, 119, fighterH, 1, 'cast', t)
    else drawFighter(c, who.id, -62 * i, 119, fighterH, 1, who.pose, who.frame, who.phase, 0, who)
    c.globalAlpha *= 0.55
  }
  c.restore()
  streaks(c, t, color, 260, 185, 22)
  rect(c, -180, -129, 360, 257, '#ff7c712b')
  for (let i = -1; i <= 1; i += 2)
    for (let j = -1; j <= 1; j += 2) {
      line(c, INK, 9, i * 118, 130 * j, 180 * i, 130 * j, 180 * i, j * 83)
      line(c, j === 1 ? color : WHITE, 5, i * 118, 130 * j, 180 * i, 130 * j, 180 * i, j * 83)
    }
  badge(c, 'TAKE 01', -68, -151, 130, WHITE)
  ring(c, -148, -151, 10, 10, t % 16 > 3 ? '#ff1e51' : WHITE)
  for (let i = 0; i < 3; i++) {
    const n = clamp((t - i * 10) / 8)
    rect(c, -90 + i * 61, 115, 54, 7, INK)
    rect(c, -90 + i * 61, 115, 54 * n, 7, color)
  }
}

function mesh(c: Ctx, e: Effect) {
  const t = e.age,
    col = e.durability === 1 ? '#ffcc73' : '#5cfbff'
  const grow = clamp((t + 1) / 11)
  c.translate(0, 111 * (1 - grow))
  c.scale(1, grow)
  aura(c, 0, 0, 129, '#00bfea')
  const f = (i: number, j: number) => [
    (i - 2) * 21 + Math.sin(j * 0.65 + t * 0.095) * 7,
    j * 26 - 98 - (i - 2) * 9,
  ]
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 4; i++) {
      const a = f(i, j),
        b = f(i + 1, j),
        v = f(i, j + 1),
        d = f(i + 1, j + 1)
      const light = sin((j + i) * 0.71 + t * 0.17)
      poly(c, light > 0 ? '#25d8ff84' : '#143e99a3', ...a, ...b, ...d)
      poly(c, light > 0 ? '#0f60b989' : '#2ba5fa80', ...a, ...v, ...d)
      line(c, light > 0.94 ? WHITE : '#67f6ffe3', 2, ...a, ...b, ...d, ...v, ...a, ...d)
      if (light > 0.96) glint(c, a[0], a[1], 9, WHITE)
    }
  for (let i of [0, 4]) {
    for (let j = 0; j < 8; j++) {
      line(c, col, 4, ...f(i, j), ...f(i, j + 1))
    }
    for (let j of [0, 8]) {
      const [x, y] = f(i, j)
      line(c, WHITE, 4, x, y, x - 14, y - 13)
      rect(c, x - 4, y - 4, 8, 8, WHITE)
    }
  }
  const scan = 1 - (t % 46) / 46
  line(c, WHITE, 4, ...f(0, 8 * scan), ...f(4, 8 * scan))
  badge(c, '3D', 0, 11, 63, col, 26)
  for (let i = 0; i < 2; i++) {
    rect(c, -27 + i * 29, 33, 26, 9, INK)
    if (i < (e.durability ?? 2)) rect(c, -25 + i * 29, 35, 22, 5, col)
  }
}

function packet(c: Ctx, e: Effect) {
  const t = e.age
  for (let i = 0; i < 10; i++) {
    const x = sin(i * 37.77) * 30,
      y = -(t * 6 + i * 9) % 91
    if (i % 3) rect(c, x, y, 3, 11 + i, i % 2 ? GOLD : '#ff6440')
    else glint(c, x, y, 5 + i, GOLD)
  }
  if (e.text === 'bonus') {
    aura(c, 0, 0, 80, GOLD)
    for (let i = -1; i <= 1; i += 2) glint(c, i * 41, -11, 11, GOLD)
  } else aura(c, 0, 0, 53, '#ffab23')
  c.rotate(sin(t * 0.25 + e.x) * 0.21)
  memeArt(c, e, e.text === 'bonus' ? 0.94 : 0.73)
}

function vacuum(c: Ctx, e: Effect) {
  const t = e.age
  for (let i = 0; i < 17; i++) {
    const p = ((i * 13 + t * 3) % 51) / 51
    const x = 40 + 124 * (1 - p),
      y = 15 - 54 * sin(p * PI) * hash(i)
    if (i % 5 === 0) glint(c, x, y, 10, WHITE)
    else rect(c, x, y, 9, p * 6 + 3, i % 3 ? GOLD : '#ff8837')
  }
  for (let i = 0; i < 3; i++) {
    const x = -53 - ((t * 3 + i * 32) % 96)
    glint(c, x, 10 + i * 4, 9 + i * 3, CYAN)
    rect(c, x, 14 + i * 3, 42, 3, WHITE)
  }
  c.translate(0, -4)
  memeArt(c, e)
}

function decode(c: Ctx, e: Effect, b: Battle) {
  const t = e.age,
    p = t / e.life
  const owner = actor(b, e)
  const fighterH = height(b, owner)
  c.save()
  c.globalAlpha *= 0.63
  const x = -137 + 104 * p
  if (owner.model) drawSummon(c, owner.id, x, 112, fighterH, 1, 'cast', t)
  else drawFighter(c, owner.id, x, 112, fighterH, 1, 'hp', t, min(1, 0.4 + p * 0.56))
  c.restore()
  for (let i = 0; i < 3; i++) {
    const y = -136 + 13 * i
    rect(c, x - 35 - i * 12, y, 43, 5, i % 2 ? GOLD : '#ff7834')
  }
}

function predictSlash(c: Ctx, e: Effect) {
  const t = e.age,
    p = t / e.life
  c.translate(-5, -3)
  c.rotate(-0.5)
  c.globalAlpha *= clamp(1.35 - p * 1.38)
  streaks(c, t, '#ff9931', 238, 65)
  const r = clamp(t / 4)
  const extent = 70 + 162 * r
  poly(c, '#ff4529', -238, 28, -90, -12, extent, -27, -62, 22)
  poly(c, '#ffb142', -221, 26, -73, -8, extent, -27, -59, 14)
  poly(c, WHITE, -195, 21, -54, -4, extent, -27, -22, 7)
  for (let i = 0; i < 16; i++) {
    const x = (hash(i) - 0.5) * 390 * p
    const y = sin(i * 3) * 142 * p
    rect(c, x, y, 4 + (i % 5) * 3, 4, i % 2 ? GOLD : '#ff6f17')
  }
  if (t < 10) glint(c, extent * 0.64, -13, 31, WHITE)
}

// Two offset inks keep the heart legible inside a luminous wave.
function heart(c: Ctx, x: number, y: number, unit: number) {
  c.save()
  c.translate(pixel(x), pixel(y))
  c.scale(unit, unit)
  for (const [dx, dy, color] of [[-1, 0, ice], [1, 1, '#7a1671'], [0, 0, pop]] as const) {
    c.fillStyle = color
    c.fillRect(dx - 5, dy - 4, 4, 1)
    c.fillRect(dx + 1, dy - 4, 4, 1)
    c.fillRect(dx - 6, dy - 3, 12, 3)
    for (let k = 0; k < 5; k++) c.fillRect(dx - 5 + k, dy + k, 10 - k * 2, 1)
  }
  c.fillStyle = '#ff9ebb'
  c.fillRect(-5, -3, 4, 2)
  c.fillRect(2, -3, 2, 1)
  c.fillStyle = WHITE
  c.fillRect(-5, -2, 1, 2)
  c.fillRect(-4, -3, 2, 1)
  c.restore()
}

function raceWave(c: Ctx, e: Effect) {
  const t = e.age, second = e.text === 'B'
  const blue = '#4485ff', primary = second ? blue : ice
  aura(c, 0, 0, 76, primary)
  streaks(c, t, primary, 139, 44, 9)
  // Two crests straddle the hitbox. A and B trade the lead and swap inks.
  for (const side of [-1, 1]) {
    const lead = (side > 0) === second
    const col = lead ? ice : blue
    const h = 29 + sin(t * 0.47 + side) * 4
    c.save()
    c.scale(1, side)
    c.translate(lead ? 0 : -7, 0)
    poly(c, INK, -80, 1, -11, h + 4, 12, h, 40, 4, 8, 0, -36, 15)
    poly(c, col, -128, 4, -56, 9, -11, h, 11, h - 4, 38, 5, 8, 2, -22, 17)
    poly(c, WHITE, -38, h - 3, 3, h - 8, 36, 5, 10, h - 3)
    glint(c, 29, 11, 9 + 3 * sin(t * 0.6 + side), WHITE)
    c.restore()
  }
  heart(c, -3, -2, 3)
  text(c, second ? 'B' : 'A', -47, 0, WHITE, 18)
}

function swipeUp(c: Ctx, t: number) {
  // Sweep upward through the six active frames, then let the tail follow.
  const head = clamp((t + 4) / 10)
  const tail = clamp((t - 3) / 11)
  for (const [dx, col, width] of [[-10, pop, 14], [8, ice, 18], [3, WHITE, 7]] as const) {
    let x = 0, y = 0, w = 0
    for (let i = 0; i <= 14; i++) {
      const f = tail + (head - tail) * i / 14
      const u = 28 + 118 * sin(f * 2.17) + dx, v = -32 - 172 * f
      const size = width * sin(PI * i / 14)
      if (i) poly(c, col, x - w, y, x + w, y, u + size, v, u - size, v)
      x = u
      y = v
      w = size
    }
  }
  const x = 28 + 118 * sin(head * 2.17), y = -32 - 172 * head
  glint(c, x, y, 27, ice)
  glint(c, x, y, 18, WHITE)
  for (let i = 0; i < 8; i++) {
    const dy = (t * 16 + i * 21) % 170
    if (dy < 172 * head) rect(c, 92 + hash(i) * 84, -32 - dy, 3, -8 - hash(i + 5) * 24, i % 2 ? pop : WHITE)
  }
}

function boostFeed(c: Ctx, t: number) {
  ring(c, 0, -6, 77, 16, '#14133e', 6)
  for (const s of [-1, 1]) {
    const color = s < 0 ? ice : pop
    const a = t * 0.08 + s * PI / 2
    ring(c, 0, -6, 77, 16, color, 4, a, a + 2.78)
    glint(c, 77 * cos(a), -6 + 16 * sin(a), 10, WHITE)
    for (let k = 0; k < 4; k++) {
      const f = ((t + k * 11) % 44) / 44
      const x = s * (70 + sin(f * PI) * 8), y = -12 - f * 142
      c.save()
      c.globalAlpha *= sin(f * PI)
      poly(c, color, x - 12, y + 9, x, y - 2, x + 12, y + 9, x + 12, y + 1, x, y - 10, x - 12, y + 1)
      line(c, WHITE, 2, x - 11, y, x, y - 10, x + 11, y)
      c.restore()
    }
  }
}

function storyboard(c: Ctx, e: Effect, front: boolean) {
  const { first, second, third, rx } = seedanceZone
  const t = e.age
  const beat = t >= third ? third : t >= second ? second : first
  const elapsed = t - beat
  const take = beat === first ? 0 : beat === second ? 1 : 2
  const colors = [ice, pop, GOLD]
  const accent = colors[take]
  if (!front) {
    c.scale(e.dir, 1) // The play triangle always points to the right.
    const slide = clamp(t / 9) * clamp((e.life - t) / 10)
    const start = t < first ? 0 : t < second ? first : second
    const end = t < first ? first : t < second ? second : third
    const progress = clamp((t - start) / (end - start))
    c.globalAlpha *= slide
    // The clips stay behind the fighters and above the warning rim.
    for (const side of [-1, 1, 0]) {
      const index = (take + side + 3) % 3
      const col = colors[index]
      const y = -94 - slide * (side ? 12 : 34) - (elapsed >= 0 ? 14 * (1 - clamp(elapsed / 9)) : 0)
      c.save()
      c.translate(pixel(side * (rx - 66) * slide), pixel(y))
      c.rotate(side * 0.16)
      if (side) c.scale(0.8, 0.8)
      slab(c, -65, -97, 130, 194, INK, 10)
      slab(c, -61, -93, 122, 186, col, 8)
      slab(c, -57, -89, 114, 178, '#171942', 6)
      for (let j = 0; j < 11; j++) {
        const h = 14 + 60 * (0.5 + 0.5 * cos(0.31 * t + side + j * 0.87))
        rect(c, -52 + j * 10, 53, 6, -h, col + '55')
      }
      ring(c, 0, -9, 33, 33, '#101233c0')
      ring(c, 0, -9, 33, 33, col, 3)
      poly(c, WHITE, -9, -26, 17, -9, -9, 9)
      for (let j = -3; j <= 3; j++) rect(c, j * 14 - 4, -81, 8, 5, col)
      text(c, '0' + (index + 1), side * 23, -57, WHITE, 18)
      rect(c, -46, 68, 92, 4, '#565785')
      rect(c, -46, 68, 92 * progress, 4, col)
      c.restore()
    }
    return
  }
  if (elapsed < 0 || elapsed > 10) return
  const f = elapsed / 11, lift = beat === third
  c.globalAlpha *= 1 - f * f
  // Cut left to right, reverse the cut, then launch vertically. Keep the
  // opaque core of each flash narrower than the transparent scene behind it.
  for (const x of [-rx, rx]) for (const y of [-195, -22]) {
    const dx = x < 0 ? 1 : -1, dy = y < -100 ? 1 : -1
    rect(c, x, y, dx * 32, dy * 5, accent)
    rect(c, x, y, dx * 5, dy * 24, accent)
  }
  ring(c, 0, -8, rx * (0.5 + f * 0.5), 17 + 24 * f, accent, 6 * (1 - f))
  c.translate(0, lift ? -102 : beat === first ? -132 : -69)
  if (beat === second) c.scale(-1, 1)
  c.rotate(lift ? -PI / 2 : -0.12)
  const w = lift ? 112 : rx, point = w * (2 * f - 1)
  c.globalAlpha *= 1 - f
  const h = (lift ? 26 : 17) * (1 - f)
  poly(c, accent, -w, 0, point, -h, w, 0, point, h)
  poly(c, WHITE, -w, 0, point, -h / 3, w, 0, point, h / 3)
  for (let i = 0; i < 8; i++) {
    const y = (i % 2 ? -1 : 1) * (8 + hash(i) * 42 * f)
    const x = w * ((i + f) / 4 - 1)
    rect(c, x, y, 12 + hash(i + 8) * 19, 3, i % 3 ? WHITE : accent)
  }
  glint(c, point, 0, 28, WHITE)
}

function voiceBubble(c: Ctx, t: number, side: number) {
  c.save()
  c.translate(side * 106, pixel(-28 + 7 * sin(t * 0.19 + side)))
  c.scale(side, 1)
  const col = side > 0 ? ice : '#89abff'
  poly(c, col, -13, 16, -31, 29, -26, 14)
  slab(c, -33, -19, 66, 38, col, 8)
  slab(c, -30, -16, 60, 32, '#16338d', 5)
  for (let i = -3; i <= 3; i++) {
    const h = 3 + (10 - abs(i) * 2) * abs(sin(i * 0.98 + t * 0.35))
    rect(c, i * 7 - 2, -h, 4, h * 2, i % 2 ? col : WHITE)
  }
  c.restore()
}

function lightRain(c: Ctx, t: number, front: boolean) {
  // Start each shower inside the viewfinder. Its first pixel hits the
  // ground on the exact tick that the corresponding damage check runs.
  for (const [index, hit] of doubaoZone.rain.entries()) {
    const elapsed = t - hit
    if (elapsed < -10 || elapsed >= 9) continue
    const col = index % 2 ? '#7c99ff' : ice
    for (let i = 0; i < 8; i++) {
      // Only the outside pair of streaks are drawn in front of the actors.
      if (front !== (i === 0 || i === 7)) continue
      const x = pixel((i - 3.5) * 36 + hash(i + hit) * 14 - 7)
      if (elapsed < 0) {
        const progress = 1 + elapsed / 10
        const y = -88 + 168 * progress ** (1.5 + hash(i + index))
        const length = min(y + 88, 35 + hash(i) * 59)
        rect(c, x - 5, y - length, 10, length, col + '5a')
        rect(c, x - 2, y - length, 4, length, col)
        glint(c, x, y, 10, WHITE)
      } else {
        const f = elapsed / 9
        c.save()
        c.globalAlpha *= 1 - f
        ring(c, x, 80, 7 + 26 * f, 3 + 7 * f, col, 3)
        glint(c, x, 75 - 22 * f, (1 - f) * 22, WHITE)
        rect(c, x - 6, 75, 12, -52 * (1 - f), col + '88')
        c.restore()
      }
    }
  }
}

function viewfinder(c: Ctx, e: Effect, front: boolean) {
  const { first, rx } = doubaoZone
  const t = e.age, elapsed = t - first
  const flash = elapsed < 0 ? 0 : clamp(1 - elapsed / 9)
  const w = rx - 8 * flash, h = 90 - 6 * flash
  c.translate(0, -117)
  if (!front) {
    rect(c, -w, -h, 2 * w, 2 * h, '#198bff30')
    for (const s of [-1, 1]) {
      rect(c, s * w / 3, -h, 2, h * 2, '#ffffff40')
      rect(c, -w, s * h / 3, w * 2, 2, '#ffffff40')
    }
    if (elapsed < 0) {
      const scan = -h * cos(PI * t / first)
      rect(c, -w, scan - 10, w * 2, 10, '#56e4ff44')
      rect(c, -w, scan, w * 2, 3, ice)
    }
    lightRain(c, t, false)
    return
  }
  lightRain(c, t, true)
  for (const side of [-1, 1]) voiceBubble(c, t, side)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const color = sx === sy ? ice : '#779dff'
    const x = w * sx, y = h * sy
    rect(c, x, y, -sx * 37, -sy * 7, color)
    rect(c, x, y, -sx * 7, -sy * 32, color)
    rect(c, x, y, -sx * 37, -sy * 3, WHITE)
    rect(c, x, y, -sx * 3, -sy * 32, WHITE)
    if (elapsed > 0) continue
    const focus = 24 + 46 * (1 - clamp(t / first)) ** 2
    rect(c, focus * sx, focus * sy, -sx * 10, -sy * 3, WHITE)
    rect(c, focus * sx, focus * sy, -sx * 3, -sy * 10, WHITE)
  }
  if (elapsed < 0) {
    rect(c, -w + 16, -h + 16, 10, 10, t % 12 < 8 ? pop : WHITE)
    rect(c, -w + 34, -h + 20, 60 * t / first, 4, WHITE)
  } else if (flash) {
    c.globalAlpha *= flash
    rect(c, -w, -h, 2 * w, 2 * h, '#ffffff66')
    glint(c, 0, 0, 65 * flash, WHITE)
    ring(c, 0, 0, 34 + 103 * (1 - flash), 34 + 46 * (1 - flash), ice, 6)
  }
}

// Lauren's shots carry the same merge glyph as her passive reward.
function mergeMark(c: Ctx, color: string) {
  line(c, color, 4, -6, -8, -6, 8)
  line(c, color, 4, 8, 8, 8, 2, -6, -8)
  for (const [x, y] of [[-6, -8], [-6, 8], [8, 8]]) {
    ring(c, x, y, 5, 5, color)
    rect(c, x - 2, y - 2, 4, 4, INK)
  }
}

function mergeRain(c: Ctx, t: number) {
  const green = tone[10]
  streaks(c, t, green, 98, 38, 7)
  poly(c, '#097663', -96, -8, 7, -24, 42, 0, 7, 24, -96, 8, -32, 0)
  line(c, green, 6, -53, -14, 7, -22, 40, 0, 7, 22, -53, 14)
  poly(c, WHITE, 14, -17, 40, 0, 14, 17, 26, 0)
  slab(c, -26, -19, 45, 38, INK)
  c.translate(-4, 0)
  mergeMark(c, green)
  glint(c, 44, 0, 11 + 3 * sin(t), WHITE)
}

function prune(c: Ctx, t: number) {
  const head = clamp((t + 4) / 9), tail = clamp((t - 4) / 12)
  const x = (u: number) => 6 + 176 * u
  const y = (u: number) => -32 - 184 * u * u
  for (const [dy, color, width] of [[12, '#d91d57', 26], [0, '#ff575c', 23], [-4, WHITE, 9]] as const) {
    const mid = tail + (head - tail) * 0.61
    poly(c, color, x(tail), y(tail), x(mid), y(mid) - width + dy, x(head), y(head), x(mid), y(mid) + width + dy)
  }
  for (let i = 0; i < 7; i++) {
    const p = clamp((t + 2 - i) / 11)
    if (!p) continue
    const u = i / 8 + 0.18, dx = x(u) + 43 * p * hash(i), dy = y(u) + p * (35 + i * 6)
    rect(c, dx, dy, 16, 6, '#ff4f74')
    rect(c, dx, dy, 16, 2, WHITE)
  }
  glint(c, x(head), y(head), (1 - tail) * 24, GOLD)
}

function reviewGate(c: Ctx, t: number) {
  const green = tone[10]
  ring(c, 0, -4, 80, 16, green, 3)
  for (const side of [-1, 1]) {
    const x = side * (67 + 5 * sin(t * 0.14))
    const y = -88 + 13 * cos(t * 0.13) * side
    line(c, green, 4, x * 0.7, -176, x, -153, x, -31, x * 0.7, -8)
    poly(c, '#0c524f', x - 18, y - 15, x, y - 23, x + 18, y - 15, x + 14, y + 6, x, y + 21, x - 14, y + 6)
    line(c, green, 5, x - 11, y - 3, x - 3, y + 5, x + 11, y - 10)
    glint(c, x, -(t * 4 % 112) - 32, 8, WHITE)
  }
}

function aniPulse(c: Ctx, t: number) {
  const lilac = '#d898ff'
  streaks(c, t, lilac, 110, 47, 9)
  aura(c, 0, 0, 68, '#ba44ff')
  for (const sign of [-1, 1]) {
    const y = sign * (32 + 3 * sin(t * 0.55))
    poly(c, lilac, -64, -y, -20, -y, 38, y, 10, y * 0.74)
    poly(c, '#220d48', -64, -y, -17, -y * 0.7, 38, y, 6, y * 0.86)
    glint(c, 32, y * 0.8, 7, WHITE)
  }
  heart(c, 1, 0, 3)
}

// Keep the feet and floor warning legible. The two cuts cross only on impact.
function patchCut(c: Ctx, e: Effect, front: boolean) {
  const { rx, first } = patchZone
  const dt = e.age - first
  c.translate(0, -104)
  if (!front) {
    const r = 110 * clamp((e.age + 1) / first)
    aura(c, 0, 0, r + 6, '#a229ff')
    for (const sign of [-1, 1]) {
      line(c, '#200539', 12, -rx, -sign * 99, rx, sign * 99)
      line(c, '#dc8bff', 3, -rx, -sign * 99, rx, sign * 99)
    }
  } else if (dt < 0) {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const span = -dt / first
      glint(c, sx * rx * span, sy * 99 * span, 17, '#f399fb')
    }
  } else {
    const f = clamp(dt / 14)
    for (const sign of [-1, 1]) {
      const x = rx + 36 * f, y = sign * (99 + 19 * f)
      for (const [color, w] of [['#9e34ff', 46], ['#190733', 34], ['#ff81eb', 18], [WHITE, 7]] as const) {
        const h = w * (1 - f)
        poly(c, color, -x, -y, 0, -h, x, y, 0, h)
      }
    }
    glint(c, 0, 0, 80 * (1 - f) ** 2, WHITE)
    for (let i = 0; i < 12; i++)
      rect(c, (i % 2 ? -1 : 1) * f * (58 + hash(i) * rx), i * 16 - 89, 18 * (1 - f), 5, '#ff9ae7')
  }
}

function brackets(c: Ctx, rx: number, ry: number, color: string, len: number, width: number) {
  for (const x of [-rx, rx]) for (const y of [-ry, ry]) {
    rect(c, x, y, x > 0 ? -len : len, y > 0 ? -width : width, color)
    rect(c, x, y, x > 0 ? -width : width, y > 0 ? -len : len, color)
  }
}

function annotation(c: Ctx, e: Effect, front: boolean) {
  const { first, rx } = labelZone
  const dt = e.age - first
  const red = '#ff3b59', w = rx - 4, h = 96
  c.translate(0, -108)
  if (!front) {
    rect(c, -w, -h, 2 * w, 2 * h, '#ee24412c')
    line(c, red, 2, -w, -h, w, -h, w, h, -w, h, -w, -h)
    if (dt < 0) {
      const y = h * (1 + 2 * dt / first)
      rect(c, -w, y - 14, 2 * w, 16, '#ff3b5949')
      rect(c, -w, y, 2 * w, 3, '#ffeacb')
    }
  } else if (dt < 0) {
    brackets(c, w + 4, h + 4, INK, 35, 12)
    brackets(c, w + 2, h + 2, red, 32, 8)
    brackets(c, w, h, WHITE, 15, 3)
    const readoutX = c.getTransform().a < 0 ? 75 : -75
    slab(c, readoutX - 52, -h - 24, 104, 24, '#b5113c', 4)
    text(c, 'OBJ ' + Math.floor(100 * e.age / first) + '%', readoutX, -h - 11, WHITE, 16, '#b5113c')
  } else {
    const u = clamp(dt / 14)
    brackets(c, w * (1 - u), h * (1 - u), red, 34, 9)
    poly(c, red, -w - 17, 12, -14, -18, w + 16, -24, 22, 18)
    poly(c, WHITE, -w, 12, 0, -5, w + 18, -27, 6, 8)
    glint(c, 0, 0, 64 * (1 - u), '#ffdec4')
    ring(c, 0, 0, rx * u, h * u, red, 6)
  }
}

function poach(c: Ctx, t: number) {
  streaks(c, t, CYAN, 141, 64)
  for (const s of [-1, 1]) {
    const y = s * (31 + sin(t * 0.6) * 4)
    poly(c, s > 0 ? '#4efba5' : '#48b2ff', -95, y, 15, y, 54, 0, -25, y * 0.4)
    poly(c, WHITE, -24, y, 14, y * 0.84, 53, 0, 17, y)
  }
  for (let i = 2; i >= 0; i--) {
    c.save()
    c.translate(-22 * i + 5, i * 2)
    c.rotate(sin(t * 0.34 + i) * 0.22 - i * 0.18)
    slab(c, -28, -17, 56, 34, INK, 4)
    rect(c, -26, -15, 52, 30, '#72ffbd')
    slab(c, -22, -12, 44, 24, '#0b826a', 6)
    if (!i) text(c, '$', 0, 0, WHITE, 21, '#0b826a')
    c.restore()
  }
}

function museOrb(c: Ctx, t: number, big: boolean) {
  const r = big ? 39 : 22, violet = '#9c69ff'
  aura(c, 0, 0, r * 2, violet)
  if (big) {
    for (const side of [-1, 1]) {
      const dy = side * (r - 6 * sin(t * 0.43))
      poly(c, side < 0 ? '#589aff' : '#e881ff', -114, dy * 1.2, -20, dy, 35, 0, -58, dy * 0.5)
      glint(c, -44, dy * 0.89, 9, WHITE)
    }
  } else streaks(c, t, '#e4afff', 65, 34, 5)
  ring(c, 0, 0, r, r, '#6036e2')
  ring(c, 0, -r * 0.12, r * 0.88, r * 0.86, '#489dff')
  ring(c, 0, r * 0.28, r * 0.7, r * 0.55, '#d386ff')
  ring(c, -r * 0.13, -r * 0.24, r * 0.54, r * 0.45, '#5df6ff')
  ring(c, 0, 0, r, r, '#eed5ff', 3)
  for (const s of [-1, 1]) {
    const a = t * 0.16 + s * PI / 2
    ring(c, 0, 0, r + 6, r + 6, s > 0 ? '#ffbaff' : CYAN, 4, a, a + 1.6)
    glint(c, (r + 6) * cos(a), (r + 6) * sin(a), big ? 14 : 8, WHITE)
  }
  glint(c, -0.39 * r, -0.43 * r, r * 0.56, WHITE)
}

function delegate(c: Ctx, t: number) {
  for (let i = 0; i < 4; i++) {
    const a = i * PI * 0.5 + t * 0.043
    const x = 84 * cos(a), y = -85 + 42 * sin(a)
    const ink = i % 2 ? CYAN : '#cea1ff'
    slab(c, x - 21, y - 15, 42, 30, INK)
    rect(c, x - 18, y - 12, 36, 6, ink)
    line(c, WHITE, 3, x - 11, y - 2, x - 4, y + 4, x - 11, y + 9)
    rect(c, x, y + 6, 10, 2, ink)
  }
  ring(c, 0, -84, 84, 42, '#c6adffaa', 2)
}

function museShield(c: Ctx, t: number) {
  const x = 91 + sin(t * 0.17) * 3
  ring(c, 0, -92, x, 98, '#8085ff3a')
  ring(c, 0, -92, x, 98, '#222657', 6)
  ring(c, 0, -92, x, 98, '#af8aff', 3)
  for (let i = 0; i < 4; i++) {
    const a = t * 0.03 + i * PI / 2
    const color = i % 2 ? '#ffacff' : CYAN
    ring(c, 0, -92, x, 98, color, 6, a, a + 0.85)
    glint(c, x * cos(a), 98 * sin(a) - 92, 9, WHITE)
  }
}

// The diagonally opposite feet plant together. Solve the two rigid links
// from hip to toe so the rear legs fold inward as the front legs reach out.
function go2(c: Ctx, t: number) {
  const phase = (t % 14) * tau / 14
  const bob = 2 * cos(phase * 2)
  const shell = '#d6e6f0', steel = '#7288ac'
  function legs(near: boolean) {
    for (const axle of [-1, 1]) {
      const a = phase + (near === (axle > 0) ? 0 : PI)
      const x = axle * 29 + (near ? -2 : 5), y = -12 + bob
      const reach = 24 * cos(a), drop = 42 - 15 * max(0, sin(a)) - bob
      const d = Math.hypot(reach, drop)
      const bend = Math.sqrt(max(0, 25 ** 2 - d * d / 4)) / d
      const kx = x + reach / 2 - axle * bend * drop
      const ky = y + drop / 2 + axle * bend * reach
      const toe = x + reach, floor = y + drop
      line(c, INK, 10, x, y, kx, ky, toe, floor)
      line(c, near ? shell : steel, 6, x, y, kx, ky)
      line(c, near ? steel : '#485471', 4, kx, ky, toe, floor)
      ring(c, kx, ky, 6, 6, INK)
      ring(c, kx, ky, 3, 3, near ? shell : steel)
      rect(c, toe - 5, floor - 4, 13, 7, INK)
      if (near) {
        ring(c, x, y, 12, 12, INK)
        ring(c, x, y, 9, 9, steel)
        ring(c, x, y, 6, 6, INK)
        ring(c, x, y, 4, 4, CYAN, 2, a, a + PI * 1.6)
      }
    }
  }
  streaks(c, t, CYAN, 126, 39, 8)
  legs(false)
  c.save()
  c.translate(0, bob)
  slab(c, -46, -30, 96, 29, INK, 8)
  slab(c, -43, -27, 88, 21, shell, 6)
  rect(c, -36, -27, 69, 4, WHITE)
  rect(c, -18, -13, 36, 6, steel)
  for (let i = 0; i < 4; i++) rect(c, -10 + i * 6, -21, 3, 7, INK)
  slab(c, 35, -26, 20, 22, INK, 6)
  rect(c, 44, -21, 8, 5, CYAN)
  rect(c, 45, -13, 6, 4, '#478cff')
  rect(c, -43, -19, 4, 8, '#ff5369')
  glint(c, 51, -19, 6 + 3 * sin(phase), WHITE)
  c.restore()
  legs(true)
}

function flipKick(c: Ctx, t: number) {
  const a = 0.34 - t * 0.2
  c.translate(24, -108)
  for (let i = 0; i < 2; i++) {
    const r = 108 + i * 14
    const start = a + i * PI
    ring(c, 0, 0, r, r * 0.91, '#2885ff', 13, start, start + 1.36)
    ring(c, 0, 0, r, r * 0.91, CYAN, 8, start, start + 2.26)
    ring(c, 0, 0, r + 3, r * 0.91 + 3, WHITE, 4, start, start + 1.93)
    glint(c, cos(start) * r, sin(start) * r * 0.91, 20, WHITE)
  }
}

function servo(c: Ctx, t: number) {
  c.translate(78, -85)
  streaks(c, t, CYAN, 264, 124, 12)
  for (const sign of [-1, 1]) {
    const color = sign > 0 ? '#ff8927' : CYAN
    poly(c, color, 48, 0, 9, sign * 60, -145, sign * 56, -12, sign * 34)
    line(c, WHITE, 5, -66, sign * 54, 10, sign * 49, 48, 0)
    glint(c, 7, sign * 50, 10, WHITE)
    for (let i = 0; i < 4; i++) {
      const x = -3 - (i * 27 + 16 * t) % 108
      line(c, color, 4, x - 10, sign * 24, x + 12, 0)
    }
  }
  glint(c, 44, 0, 26, GOLD)
}

function g1Drive(c: Ctx, t: number) {
  c.translate(0, 45)
  line(c, INK, 8, -112, -4, 73, -4)
  line(c, CYAN, 5, -116, -6, 73, -6)
  for (let i = 0; i < 7; i++) {
    const f = ((t * 3 + i * 4) % 28) / 28
    const x = 72 - 150 * f, h = 20 + (1 - f) * (67 + 16 * cos(i + t * 0.6))
    poly(c, '#1a47bf', x - 55, -h, x + 5, -4, x - 30, -4)
    poly(c, CYAN, x - 55, -h, x + 5, -4, x - 10, -6)
    line(c, WHITE, 3, x - 55, -h, x + 4, -5)
    rect(c, x - 38, -h * 1.16, 6, 9, GOLD)
  }
  glint(c, 70, -8, 18, WHITE)
}

function spinKick(c: Ctx, t: number) {
  const { first, flip, second } = g1SpinTicks
  c.translate(0, -66)
  // A twisting toe arc follows the second rotation before the flying kick.
  if (t >= flip && t < second) {
    const a = tau * (t - flip) / (second - flip)
    ring(c, 0, 0, 84, 76, '#52ffffb0', 5, -a, 1.67 - a)
    ring(c, 0, 0, 88, 80, WHITE, 2, -a, 2.64 - a)
  }
  for (const hit of [first, second]) {
    const dt = t - hit
    if (dt < -5 || dt >= 12) continue
    // The outer edge reaches the target. Anchor the flare on G1's toe.
    const r = 80 + (hit === first ? 0 : 9)
    const a = -0.60 - 0.084 * dt
    const w = 1 - clamp(dt / 12)
    c.save()
    c.globalAlpha *= w
    c.translate(12, 0)
    for (const [dr, col, size] of [[0, '#1447bd', 20], [0, CYAN, 14], [5, WHITE, 5], [16, '#ffb842', 4]] as const)
      ring(c, 0, 0, r + dr, 71 + dr, col, size, a - 0.42, a + 1.37)
    glint(c, r * cos(a), 71 * sin(a), 36 * w, WHITE)
    c.restore()
  }
}

function modelSkill(c: Ctx, e: Effect, b: Battle) {
  switch (e.kind) {
    case 'mergeRain':
      return mergeRain(c, e.age)
    case 'aniPulse':
      return aniPulse(c, e.age)
    case 'poach':
      return poach(c, e.age)
    case 'jollyOrb':
    case 'vmBurst':
      return museOrb(c, e.age, e.kind === 'vmBurst')
    case 'go2':
      return go2(c, e.age)
    case 'g1Drive':
      return g1Drive(c, e.age)
    case 'g1Spin': {
      const buddy = actor(b, e).ally
      if (!buddy?.hp) return
      c.translate(pixel((buddy.x - e.x) * e.dir), pixel(screenY(buddy) - screenY(e)))
      return spinKick(c, e.age)
    }
    case 'prune':
    case 'flipKick':
    case 'servo':
    case 'reviewGate':
    case 'delegate':
    case 'museShield': {
      const p = actor(b, e)
      c.translate(pixel((p.x - e.x) * e.dir), pixel(screenY(p) - screenY(e)))
      if (e.kind === 'prune') return prune(c, e.age)
      if (e.kind === 'flipKick') return flipKick(c, e.age)
      if (e.kind === 'servo') return servo(c, e.age)
      const scale = height(b, p) / 192
      c.scale(scale, scale)
      if (e.kind === 'reviewGate') return reviewGate(c, e.age)
      if (e.kind === 'delegate') return delegate(c, e.age)
      return museShield(c, e.age)
    }
    case 'swipeUp': {
      const owner = actor(b, e)
      // Follow the lunge through the active frames, including a whiff.
      c.translate(pixel((owner.x - e.x) * e.dir), pixel(screenY(owner) - screenY(e)))
      swipeUp(c, e.age)
      break
    }
    case 'okr':
      raceWave(c, e)
      break
    case 'boostFeed':
      boostFeed(c, e.age)
      break
    case 'agree':
      agree(c, e.age)
      break
    case 'research':
      research(c, e)
      break
    case 'rewind':
      checkpoint(c, e, b)
      break
    case 'compact':
      compact(c, e)
      break
    case 'banana':
      banana(c, e)
      break
    case 'veo':
      videoStrip(c, e, b)
      break
    case 'busy':
      busy(c, e.age)
      break
    case 'reason':
      reasoning(c, e)
      break
    case 'inference':
      inference(c, e)
      break
    case 'needle':
      needle(c, e)
      break
    case 'slides':
      slide(c, e)
      break
    case 'delivery':
      delivery(c, e)
      break
    case 'cursor':
      cursor(c, e)
      break
    case 'laugh':
      laugh(c, e)
      break
    case 'longtake':
      longTake(c, e, b)
      break
    case 'mesh':
      mesh(c, e)
      break
    case 'packet':
      packet(c, e)
      break
    case 'vacuum':
      vacuum(c, e)
      break
    case 'decode':
      decode(c, e, b)
      break
  }
}
// Props use a one-pixel ink border baked with each animation frame.
const memePropFrames = new Map<string, HTMLCanvasElement>()
function drawMemeProp(
  c: CanvasRenderingContext2D,
  kind: string,
  x: number,
  y: number,
  dir: number,
  t: number,
) {
  const sizes: Record<string, number[]> = {
    banana: [51, 32, 2],
    delivery: [36, 52, 2],
    packet: [40, 53, 2],
    vacuum: [65, 36, 2],
    needle: [66, 19, 2],
  }
  if (!sizes[kind]) return
  const [w, h, pixel] = sizes[kind]
  const frame = Math.floor(t / (kind === 'vacuum' || kind === 'needle' ? 2 : 5)) & 7
  const flippedBadge = (kind === 'delivery' || kind === 'packet' || kind === 'vacuum') && dir < 0
  const key = kind + frame + (flippedBadge ? 'L' : '')
  let sprite = memePropFrames.get(key)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = w
    sprite.height = h
    const g = sprite.getContext('2d')!
    const ink = '#10152f',
      white = '#fffeff',
      ice = '#b2dfff',
      gold = '#fff590'
    const bob = [0, 1, 1, 1, 0, -1, -1, -1][frame]
    const box = (col: string, x: number, y: number, a = 1, b = 1) => {
      g.fillStyle = col
      g.fillRect(Math.round(x), Math.round(y), a, b)
    }
    const oval = (col: string, x: number, y: number, rx: number, ry = rx) => {
      for (let j = -ry; j <= ry; j++) {
        const r = Math.floor((rx + 0.35) * Math.sqrt(1 - (j / (ry + 0.35)) ** 2))
        box(col, x - r, y + j, 2 * r + 1)
      }
    }
    const line = (col: string, x1: number, y1: number, x2: number, y2: number, thick = 1) => {
      const n = Math.max(1, Math.abs(x2 - x1), Math.abs(y2 - y1))
      for (let k = 0; k <= n; k++) box(col, x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n, thick, thick)
    }
    // Integer scanlines preserve the hard corners of the small silhouettes.
    const poly = (col: string, ...pts: number[]) => {
      for (let j = 0; j < h; j++) {
        const crosses: number[] = []
        for (let i = 0, l = pts.length - 2; i < pts.length; l = i, i += 2) {
          const a = pts[l + 1],
            b = pts[i + 1]
          if (a > j !== b > j) crosses.push(pts[l] + ((pts[i] - pts[l]) * (j - a)) / (b - a))
        }
        crosses.sort((a, b) => a - b)
        for (let k = 0; k + 1 < crosses.length; k += 2) {
          const start = Math.ceil(crosses[k])
          box(col, start, j, Math.floor(crosses[k + 1]) - start + 1)
        }
      }
      for (let i = 0, l = pts.length - 2; i < pts.length; l = i, i += 2)
        line(col, pts[l], pts[l + 1], pts[i], pts[i + 1])
    }
    const sides = (paint: (n: number) => void) => {
      g.save()
      paint(0)
      g.translate(w, 0)
      g.scale(-1, 1)
      paint(1)
      g.restore()
    }
    const badge = (cx: number, draw: () => void) => {
      g.save()
      if (flippedBadge) {
        g.translate(cx * 2 + 1, 0)
        g.scale(-1, 1)
      }
      draw()
      g.restore()
    }
    const gleam = (x: number, y: number, color: string) => {
      box(color, x - 3, y, 7)
      box(color, x, y - 3, 1, 7)
      box(color, x - 1, y - 1, 3, 3)
      box(white, x - 2, y, 5)
      box(white, x, y - 2, 1, 5)
    }
    switch (kind) {
      case 'banana': {
        const yellow = '#ffda1f',
          fold = '#fd9323',
          burnt = '#b44524'
        // Back curl, then the bent neck and four splayed peel tips.
        poly(burnt, 22, 18, 32, 12, 37, 11, 39, 13, 37, 18, 31, 19)
        poly(gold, 22, 17, 32, 12, 37, 11, 37, 13, 33, 14, 30, 17)
        poly(
          burnt,
          17,
          21,
          21,
          14,
          22,
          9,
          20 + bob,
          6,
          17 + bob,
          5,
          17 + bob,
          2,
          23 + bob,
          3,
          28,
          8,
          29,
          13,
          34,
          21,
        )
        poly(yellow, 18, 19, 22, 14, 23, 9, 21 + bob, 5, 24 + bob, 5, 27, 9, 28, 14, 32, 19)
        line(fold, 25, 7, 27, 16, 2)
        line(gold, 22 + bob, 6, 24, 9)
        line(white, 24, 9, 23, 13)
        box('#7a3820', 17 + bob, 2, 4, 4)
        box('#b9742f', 18 + bob, 2, 3, 1)
        sides((n) => {
          const k = n ? -bob : bob
          poly(
            burnt,
            24,
            14,
            18,
            14,
            12,
            17,
            8,
            21,
            4,
            20 + k,
            2,
            17 + k,
            1,
            20 + k,
            3,
            24 + k,
            8,
            26,
            14,
            25,
            22,
            21,
          )
          poly(fold, 23, 14, 17, 15, 10, 19, 7, 22, 4, 21 + k, 2, 18 + k, 2, 21 + k, 5, 24, 11, 25, 18, 22)
          poly(yellow, 25, 14, 19, 14, 14, 16, 8, 21, 5, 21 + k, 7, 23, 13, 23, 19, 20)
          poly(gold, 23, 14, 17, 15, 12, 18, 8, 21, 14, 19)
          line(white, 11, 19, 15, 16)
          box(white, 16, 16, 3, 1)
          box('#773826', 1, 17 + k, 2, 3)
        })
        poly(burnt, 24, 15, 29, 17, 32, 22, 34, 26, 37, 25, 38, 23, 38, 27, 35, 29, 26, 29, 21, 26, 20, 21)
        poly(fold, 24, 15, 29, 17, 32, 23, 34, 27, 37, 26, 35, 28, 27, 28, 22, 25, 21, 20)
        poly(yellow, 23, 15, 27, 15, 30, 20, 31, 24, 34, 27, 29, 27, 24, 25, 22, 21)
        line(gold, 24, 16, 26, 23, 2)
        line(white, 25, 24, 29, 26)
        box(ink, 19, 15, 2, 3)
        box(ink, 27, 15, 2, 3)
        box('#ff7443', 17, 18, 3)
        box('#ff7443', 28, 18, 3)
        box(burnt, 23, 18, 2, 1)
        if (frame === 1 || frame === 2) gleam(39, 8, gold)
        break
      }
      case 'delivery': {
        const kraft = '#bd6f40',
          cream = '#ffedc7',
          pine = '#014e52',
          jade = '#00ae78'
        for (let i = 0; i < 3; i++) {
          let px = 10 + 7 * i
          for (let j = 11; j > (i === 1 ? 0 : 3); j--) {
            const nx = Math.round(10 + 7 * i + 2 * Math.sin(j * 0.64 + frame * 0.79 + i * 2))
            line(j > 5 ? '#ffe9bf' : white, px, j + 1, nx, j, i === 1 ? 2 : 1)
            px = nx
          }
        }
        poly(kraft, 4, 18, 31, 18, 28, 48, 25, 50, 10, 50, 7, 48)
        poly(cream, 5, 18, 29, 18, 26, 47, 23, 49, 11, 49, 8, 47)
        line(white, 8, 22, 11, 47, 2)
        box('#ffce8e', 11, 48, 12)
        poly(pine, 5, 23, 30, 23, 29, 41, 7, 41)
        poly(jade, 6, 25, 28, 25, 27, 39, 7, 39)
        box('#78f6b1', 7, 25, 2, 13)
        box('#059d6f', 24, 25, 4, 14)
        oval(pine, 18, 32, 8, 8)
        oval(white, 18, 32, 7, 7)
        badge(18, () => {
          box(pine, 14, 28, 9, 2)
          box(pine, 14, 35, 9, 2)
          line(pine, 20, 29, 15, 34, 2)
        })
        poly('#7c4338', 2, 15, 4, 14, 5, 11, 29, 11, 30, 14, 33, 15, 33, 19, 29, 20, 6, 20, 2, 19)
        box('#dfaa78', 5, 12, 24, 4)
        box('#e4af7c', 3, 16, 29, 3)
        box('#ffdfad', 5, 11, 22)
        box(cream, 3, 16, 26)
        box('#976044', 27, 12, 2, 4)
        box('#a06343', 29, 16, 3, 3)
        box('#774737', 8, 11, 5)
        box(white, 5, 17, 4)
        break
      }
      case 'packet': {
        const red = '#f42133',
          wine = '#90142f',
          orange = '#ff941e',
          yellow = '#ffd22f'
        // Slightly tilted stationery and gold filigree.
        poly(wine, 1, 7, 29, 1, 38, 44, 10, 51)
        poly(red, 2, 8, 28, 2, 36, 43, 11, 49)
        poly('#ed1033', 4, 10, 21, 24, 35, 15, 36, 42, 12, 49)
        line('#ff8057', 2, 8, 27, 3)
        line('#ff6941', 3, 9, 10, 44, 2)
        line(orange, 4, 10, 12, 47)
        line(orange, 13, 47, 34, 42)
        line(orange, 34, 41, 27, 5)
        poly(wine, 3, 10, 29, 4, 31, 13, 20, 24, 4, 16)
        poly('#ff5136', 2, 8, 28, 2, 30, 10, 18, 21, 4, 14)
        line(yellow, 3, 8, 28, 3)
        line(gold, 5, 13, 17, 19)
        line(gold, 18, 19, 29, 9)
        line(wine, 11, 49, 16, 36)
        line(wine, 24, 34, 36, 43)
        oval(wine, 20, 25, 12, 13)
        oval(orange, 19, 24, 12, 12)
        oval(yellow, 19, 23, 11, 11)
        oval('#c65517', 19, 23, 10)
        oval('#ffb921', 19, 23, 9)
        line(gold, 11, 18, 16, 13)
        line(white, 12, 17, 15, 14)
        badge(19, () => {
          for (const [dy, color] of [
            [1, wine],
            [0, gold],
          ] as const) {
            box(color, 15, 18 + dy, 9, 2)
            box(color, 13, 22 + dy, 13, 2)
            line(color, 16, 23 + dy, 16, 26 + dy, 2)
            line(color, 16, 26 + dy, 14, 28 + dy, 2)
            box(color, 20, 24 + dy, 2, 5)
            box(color, 21, 28 + dy, 5, 2)
            box(color, 25, 26 + dy, 2, 3)
          }
        })
        line(gold, 13, 44, 18, 43)
        line(gold, 14, 40, 15, 44)
        line(gold, 28, 41, 32, 40)
        line(gold, 31, 36, 32, 40)
        if (frame < 4) gleam(9 + frame, 16 - frame, gold)
        if (frame > 4) gleam(27 + frame - 5, 31 - frame + 5, gold)
        break
      }
      case 'vacuum': {
        const chrome = '#839cc4',
          dark = '#294571',
          pearl = '#e2eeff',
          orange = '#ff6619'
        sides((n) => {
          const cx = 11
          for (let i = 0; i < 3; i++) {
            const a = Math.PI * 2 * (i / 3 + (n ? -frame : frame) / 8)
            const dx = Math.round(9 * Math.cos(a)),
              dy = Math.round(5 * Math.sin(a))
            line(chrome, cx, 28, cx + dx, 28 + dy, 2)
            line('#56fbee', cx, 28, cx + dx, 28 + dy)
          }
        })
        oval(ink, 32, 22, 28, 10)
        box(ink, 4, 13, 57, 10)
        oval(dark, 32, 20, 28, 10)
        box(dark, 4, 11, 57, 10)
        oval(orange, 32, 18, 28, 10)
        oval(gold, 32, 17, 28, 9)
        box(chrome, 4, 11, 57, 5)
        oval(chrome, 32, 15, 28, 10)
        oval(pearl, 32, 14, 28, 10)
        oval(white, 32, 12, 27, 9)
        oval(chrome, 32, 12, 24, 8)
        oval(pearl, 32, 12, 23, 7)
        oval(white, 31, 11, 21, 6)
        box(white, 6, 13, 2, 6)
        box('#adc4e4', 9, 15, 2, 5)
        oval(dark, 20, 11, 7, 4)
        box(dark, 13, 7, 15, 4)
        oval(orange, 20, 9, 7, 3)
        oval(pearl, 20, 7, 7, 3)
        oval(white, 20, 6, 6, 3)
        oval(chrome, 20, 6, 4, 2)
        box('#61f4ff', 17, 5, 5, 2)
        oval(orange, 38, 11, 8, 5)
        badge(38, () => {
          box(white, 33, 9, 2, 5)
          box(white, 34, 9, 4, 1)
          box(white, 38, 10, 2, 4)
          box(white, 36, 11, 1, 3)
          box(white, 41, 9, 2, 5)
        })
        oval(ink, 45, 24, 11, 5)
        box(ink, 34, 22, 22, 5)
        for (const x of [41, 49]) {
          box('#00b4ff', x - 1, 22, 4, 5)
          box('#4dffff', x, 22, 2, 5)
          box(white, x, 22, 2)
        }
        box('#ff9834', 36, 26, 3)
        box('#ff9834', 52, 26, 3)
        for (let k = 0; k < 4; k++) box(dark, 14 + k * 3, 21 + k, 1, 3)
        if (frame === 4 || frame === 5) gleam(53, 10, ice)
        break
      }
      case 'needle': {
        const orange = '#db691c',
          yellow = '#ffca2a'
        const wave = (i: number) =>
          Math.round(9 + Math.sin(i * 0.23 + (frame * Math.PI) / 4) * (1 - i / 30) * 5)
        for (let i = 1; i <= 29; i++) {
          const cy = wave(i),
            st = 18 - cy
          box('#7430ea', i, st - 2, 1, 5)
          box('#c68cff', i, st, 1, 2)
          box('#2d49d6', i, cy - 2, 1, 5)
          box('#42daff', i, cy - 1, 1, 3)
          box(white, i, cy)
        }
        poly(orange, 24, 9, 28, 6, 37, 6, 64, 9, 37, 12, 28, 12)
        poly(yellow, 25, 9, 28, 6, 37, 6, 64, 9, 37, 11, 28, 11)
        line(gold, 30, 6, 38, 6)
        line(white, 38, 7, 58, 9)
        box('#661f5e', 27, 8, 9, 3)
        box('#26275d', 28, 8, 7, 2)
        box('#5ceeff', 24, 9, 8)
        box(white, 26, 9, 4)
        gleam(37 + frame * 3, 8, gold)
        break
      }
    }
    const outline = document.createElement('canvas')
    outline.width = w
    outline.height = h
    const og = outline.getContext('2d')!
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      og.drawImage(sprite, dx, dy)
    og.globalCompositeOperation = 'source-in'
    og.fillStyle = ink
    og.fillRect(0, 0, w, h)
    og.globalCompositeOperation = 'source-over'
    og.drawImage(sprite, 0, 0)
    sprite = outline
    memePropFrames.set(key, sprite)
  }
  c.save()
  c.imageSmoothingEnabled = false
  c.translate(Math.round(x), Math.round(y))
  if (dir < 0) c.scale(-1, 1)
  c.drawImage(sprite, -Math.floor((w * pixel) / 2), -Math.floor((h * pixel) / 2), w * pixel, h * pixel)
  c.restore()
}
