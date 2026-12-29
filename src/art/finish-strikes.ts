// One-shot stage effects, in screen pixels relative to the point of impact.
// Sample the round's KO age directly. A delayed peer may start halfway through.
import { c, box, en, grad, ice, ink, poly, rect, star, txt, white, yellow } from '../ui/draw'
import { drawProp } from './effects'

const tau = 2 * Math.PI
export const unit = (x: number) => Math.max(0, Math.min(1, x))
const out = (x: number) => 1 - (1 - unit(x)) ** 3
const spectrum = ['#ff5f89', '#ffab55', '#ffe960', '#56ffcc', '#59dfff', '#8580ff', '#e271ff']

export function glow(x: number, y: number, r: number, col: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, col + 'bb')
  light.addColorStop(1, col + '00')
  rect(x - r, y - r, 2 * r, 2 * r, light)
}

function ring(r: number, width: number, color: string, a = 0, span = tau) {
  c.beginPath()
  c.arc(0, 0, r, a, a + span)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

function funding(t: number, _runway: number, dir: number) {
  const charge = out((t - 4) / 22)
  const fire = unit((t - 31) / 10)
  // Charge at the forward hand, then send the coin down the beam.
  c.translate(-dir * 281 * (1 - fire ** 2), -34 * Math.sin(charge * Math.PI))
  c.rotate(-0.11)
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4 - t * 0.04
    const r = (200 + (i % 5) * 83) * (1 - unit((t - (i % 5) * 3) / 29))
    c.save()
    c.translate(Math.cos(a) * r, Math.sin(a) * r * 0.65)
    c.scale(0.18 + Math.abs(Math.sin(a + 0.2 * t)), 1)
    ring(15, 28, '#ff921e')
    ring(15, 21, yellow)
    en('$', 0, 0, 21, ink, 'center')
    c.restore()
  }
  if (fire) {
    const h = 8 + 90 * fire ** 3
    for (const [i, col] of ['#08709a', '#07ffc0', '#ceffb7', white].entries()) {
      rect(-1640, -(h * (4 - i)) / 4, 3280, (h * (4 - i)) / 2, col)
    }
  }
  glow(0, 0, 300, '#05efa3')
  c.scale(charge, charge)
  ring(84 + 18 * fire, 6, '#2bffc4')
  ring(67, 130, '#082849')
  ring(75, 88, '#07ac87')
  ring(121, 8, white)
  ring(109, 5, '#80ffcc')
  for (let i = 0; i < 16; i++) ring(144, 9, i % 4 ? '#5bffb7' : yellow, i * tau / 16 + t * 0.054, 0.28)
  en('$100B', 0, 4, 39, white, 'center', 190, 5)
  star(84, -86, 14, white)
}

function ban(t: number) {
  c.save()
  c.rotate(-t * 0.04)
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8)
    rect(111, -3, 700, 6, '#ff70175c')
    const r = 105 + 128 * (1 - out((t - 4) / 23))
    ring(r, 8, '#ff7822', 0, 0.74)
    ring(r + 18, 3, yellow, 0, 0.32)
    rect(r - 12, -6, 45, 12, '#ffdbae')
  }
  c.restore()
  if (t < 13) return
  const stamp = unit((t - 32) / 9)
  const scale = 0.68 + 0.32 * stamp
  c.translate(0, -168 * (1 - stamp ** 2))
  c.rotate(-0.24)
  c.scale(scale, scale)
  c.globalAlpha *= unit((t - 13) / 9)
  glow(0, 0, 250, '#ff4718')
  box(-180, -93, 360, 186, '#520728', 12)
  box(-175, -88, 350, 176, '#ffede4', 10)
  box(-168, -81, 336, 162, '#e01d26')
  rect(-160, -73, 320, 146, '#4d0018')
  txt('永久封号', 0, -19, 69, '#fff1c5', 'center', 300, false, 3)
  en('403 FORBIDDEN', 0, 43, 19, '#ff875d', 'center', 295)
  for (let i = 0; i < 49; i++) rect((i * 139) % 337 - 166, (i * 71) % 167 - 83, 4 + i % 7, 3, '#5f092479')
}

function twinStars(t: number) {
  const p = unit((t - 3) / 37)
  for (const sign of [-1, 1]) {
    c.save()
    c.rotate(p * 4.1 + (sign < 0 ? Math.PI : 0))
    const radius = 205 * (1 - p ** 5)
    for (let i = 0; i < 7; i++) {
      ring(radius + 7 * i + 7, 8, spectrum[i], -2.4 * p, 2.4 * p)
      ring(90 + 6 * i, 4, spectrum[i], Math.PI - 1.7 * p, 1.7 * p)
    }
    c.translate(radius + 22, 0)
    const tone = sign < 0 ? '#ff66d2' : '#37d9ff'
    glow(0, 0, 162, tone)
    c.rotate(-p * 5)
    star(0, 0, 59, tone)
    star(0, 0, 45, white)
    star(0, 0, 21, sign < 0 ? '#ffe195' : '#a59fff')
    c.restore()
  }
}

function breach(t: number) {
  const p = out((t - 4) / 27)
  const y = Math.round(422 - p * 300)
  for (let j = 0; j < 3; j++) {
    for (let x = -1440; x < 1440; x += 12) {
      const top = y + j * 39 + Math.round(Math.sin(x * 0.022 + j - t * 0.21) * 3) * 9
      rect(x, top, 13, 610, ['#1757c6', '#008eec', '#12d3ff'][j])
      rect(x, top, 13, 10, j === 1 ? ice : white)
    }
    if (j === 0) {
      c.save()
      c.translate(0, y - 112 + 81 * unit((t - 33) / 8) ** 2)
      c.rotate(-0.65 + p * 0.91)
      c.scale(1.56, 1.56)
      drawProp(c, 'whale', 0, 0, 1, t)
      c.restore()
    }
  }
  for (let i = 0; i < 65; i++) {
    const d = ((t + (i * 7) % 33) % 33) / 33
    const h = 4 * d * (1 - d) * (85 + (i * 39) % 206)
    rect((i % 2 ? -1 : 1) * (110 + d * (i * 631 % 355)), y + 18 - h, 5 + i % 11, 13 + i % 18, i % 3 ? white : ice)
  }
}

function eclipse(t: number) {
  c.save()
  c.rotate(-0.72)
  glow(0, 0, 275, '#8956ff')
  // A crescent with an open centre, so the last hit stays visible.
  c.beginPath()
  c.arc(0, 0, 143, -Math.PI / 2, Math.PI / 2)
  c.quadraticCurveTo(57, 0, 0, -143)
  c.fillStyle = grad(-140, 280, '#ffea97', white, '#9d8cff')
  c.fill()
  c.restore()
  for (let i = 0; i < 4; i++) {
    const p = unit((t - [4, 15, 25, 33][i]) / 10)
    if (!p) continue
    c.save()
    c.rotate([-0.64, 0.53, -1.22, -0.16][i])
    const reach = -438 + out(p) * 1040
    const h = (i === 3 ? 63 : 37) * (1.1 - p)
    poly([-770, 16, reach - 138, -h, reach, 0, reach - 120, h], '#9960ff')
    poly([-770, 16, reach - 92, -h * 0.46, reach, 0, reach - 104, h * 0.44], white)
    star(reach, 0, 13, '#ffe672')
    c.restore()
  }
}

function recycle(t: number) {
  const drag = unit((t - 15) / 24)
  c.save()
  c.scale(out(t / 10), out(t / 10))
  rect(-131, -138, 262, 276, '#44bfff40')
  c.strokeStyle = '#90faff'
  c.lineWidth = 4
  c.setLineDash([12, 6])
  c.lineDashOffset = -t * 2
  c.strokeRect(-131, -138, 262, 276)
  for (const x of [-131, 131])
    for (const y of [-138, 138]) rect(x - 7, y - 7, 14, 14, white)
  c.restore()
  const bin = 385 - 385 * drag ** 2
  c.save()
  c.translate(0, bin)
  poly([-80, -48, 80, -48, 63, 87, -63, 87], '#035ba2')
  poly([-73, -48, 73, -48, 58, 79, -58, 79], ice)
  for (const i of [-1, 0, 1]) rect(33 * i - 6, -30, 12, 92, '#1674cc')
  c.translate(-91, -64)
  c.rotate(-0.56 * Math.sin(drag * Math.PI))
  box(0, -17, 182, 26, white)
  box(59, -34, 64, 22, white)
  c.restore()
  for (let i = 0; i < 40; i++) {
    const u = unit(drag * 1.5 - (i % 11) / 20)
    rect(((i * 337) % 260 - 130) * (1 - u), ((i * 211) % 250 - 125) * (1 - u) + u * (bin - 40),
      7, 9, i % 3 ? ice : white)
  }
  c.translate(89 - 62 * drag, -122 + 135 * drag)
  const pointer = [0, 0, 81, 67, 45, 67, 67, 113, 44, 123, 22, 78, 0, 105]
  poly(pointer, ink)
  c.translate(6, 12)
  c.scale(0.76, 0.76)
  poly(pointer, white)
}

function slate(t: number) {
  const y = 190 - 133 * unit((t - 27) / 14) ** 2
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(sign, sign)
    rect(-1500, y, 3000, 71, ink)
    rect(-1500, y, 3000, 5, '#ff5997')
    for (let i = -10; i < 11; i++) {
      const x = i * 160 + (t * 16) % 160
      rect(x, y + 12, 102, 46, '#802252')
      for (let j = 0; j < 4; j++) rect(x + j * 26, y + 15, 17, 9, white)
      poly([x + 82, y + 9, x + 125, y + 9, x + 86, y + 61, x + 43, y + 61], '#ff72a2')
    }
    rect(129, -y + 22, 68, 9, white)
    rect(189, -y + 22, 8, 52, white)
    c.restore()
  }
  rect(-153, -3, 306, 6, '#ff709b')
  rect(-3, -114, 6, 228, '#ff709b')
  box(-89, -y - 56, 178, 47, '#ff245f')
  en(t < 41 ? 'REC' : 'CUT!', 0, -y - 32, 26, white, 'center')
}

function glacier(t: number) {
  c.save()
  c.rotate(t * 0.09)
  for (let j = 0; j < 6; j++) {
    c.rotate(tau / 6)
    rect(0, -4, 195, 8, ice)
    poly([120,0,143,-46,151,-46,132,0,151,46,143,46], white)
  }
  c.restore()
  for (let i = -4; i <= 4; i++) {
    const h = (320 - Math.abs(i) * 36) * out((t - 9 - (4 - Math.abs(i)) * 4) / 14)
    const burst = unit((t - 41) / 9) ** 2
    c.save()
    c.translate(i * (39 + 49 * burst), 137 - 260 * burst)
    c.rotate((i * 0.11) * (1 + burst))
    poly([-38, -h * 0.73, 0, -h, 38, -h * 0.73, 24, 0, -27, 0], '#34aeffad')
    poly([-38, -h * 0.73, 0, -h, -12, -h * 0.66, 13, 0, -27, 0], '#b5ffffdb')
    poly([-38, -h * 0.73, 0, -h, 38, -h * 0.73, 0, -h + 28], white)
    c.restore()
  }
}

function overdrive(t: number, runway: number) {
  const p = (t - 7) / 34
  const x = Math.min(730, runway + 65) * (p ** 2 - 1)
  c.translate(x, 26)
  c.rotate(-0.11 + Math.sin(t * 0.44) * 0.008)
  for (let i = 0; i < 12; i++) {
    const a = (i * 17 + t * 48) % 230
    rect(-970 + a, i * 10 - 38, 840, 3 + i % 5, i % 3 ? '#fe7c27' : white)
  }
  glow(211, 4, 96, '#ffe067')
  c.save()
  c.scale(2.05, 2.05)
  drawProp(c, 'car', 0, 0, 1, t)
  c.restore()
  poly([180, 1, 888, -23, 790, 24, 180, 7], '#fff6bfa8')
  star(186, 4, 9, white)
  for (let i = 0; i < 25; i++) {
    const k = (i * 11 + t * 4) % 32
    rect(-152 - 13 * k, 72 - (i % 5) * 0.09 * k * (32 - k), 7 + k, 5, i % 3 ? yellow : white)
  }
}

// Slide the defeated fighter and the clip together, leaving the stage and
// partner in place. Derive the offset from KO age so skipped frames are safe.
const clipStep = 560
export function feedLift(after: number) {
  const u = unit((after - 2) / 19)
  return clipStep * u * u * (3 - 2 * u)
}

function swipeClip(t: number, _runway: number, dir: number, after: number) {
  const cyan = '#56e4ff', pink = '#ff458c'
  const open = out(t / 10)
  const slide = feedLift(after)
  // The first clip has a transparent centre around the actual KO pose.
  c.save()
  c.scale(1.4 - 0.4 * open, 1.25 - 0.25 * open)
  for (const next of [false, true]) {
    if (next && !slide) break
    c.save()
    if (next) {
      c.translate(0, clipStep)
      box(-159, -220, 318, 440, grad(-220, 440, '#18124a', '#3f27a6', '#111546'), 14)
      glow(0, -10, 146, '#704cff')
      for (const x of [-26, 26])
        poly([x - 27, -66, x + 47, -10, x - 27, 46], x > 0 ? cyan : white)
      en('NEXT', 0, 91, 27, white, 'center')
    }
    for (const s of [-1, 1]) {
      const color = s === 1 ? pink : cyan
      rect(s * 158 - 3, -207, 6, 414, color)
      rect(-146, s * 218 - 3, 292, 6, color)
      for (const y of [-1, 1]) {
        rect(s * 151 - 6, y * 211 - 6, 12, 12, white)
        rect(s * 157 - 4, y * 184 - 22, 8, 44, white)
      }
    }
    box(-146, -208, 292, 42, '#100f32ef')
    box(-146, 157, 292, 51, '#100f32ef')
    txt('推荐', -126, -188, 24, white, 'left', 64, false, 1)
    rect(-122, -171, 41, 4, pink)
    for (let i = 0; i < 13; i++) {
      const h = 6 + Math.round(4 + 4 * Math.sin(t * 0.44 + i * 1.5)) * 3
      rect(35 + 8 * i, -187 - h / 2, 5, h, i % 3 ? cyan : white)
    }
    if (!next) {
      txt('完播率', -127, 176, 22, white)
      en('0%', 119, 176, 19, pink, 'right')
      rect(-126, 193, 252, 5, '#615281')
      rect(-126, 190, 10, 11, cyan)
    } else txt('猜你喜欢', 0, 183, 22, cyan, 'center')
    c.restore()
  }
  c.restore()
  if (t < 11 || after >= 19) return
  // Touch ring and velocity streaks run on the outside edge in either seat.
  c.translate(218 * dir, 0)
  const push = unit((t - 29) / 12)
  const y = 149 - 241 * push ** 2
  for (let i = 0; i < 16; i++) {
    const offset = (i * 115 + t * 14) % 435
    rect((i % 6) * 12 - 30, y - 155 + offset, 4, 12 + push * 64, i % 3 ? '#64eaff66' : '#ff458caa')
  }
  c.translate(0, y)
  glow(0, 0, 81, '#6048ff')
  ring(25, 6, white)
  ring(33 + (t % 9), 3, cyan)
  for (let i = 0; i < 3; i++) {
    c.translate(0, i === 0 ? -56 : -29)
    poly([-34, 11, 0, -13, 34, 11, 34, 23, 0, 0, -34, 23], [white, cyan, pink][i])
  }
}

// The newer effects run on the same 60 Hz clock as the partner's action.
// Mirror the flight paths, never the text inside the moving displays.
function merge(_t: number, _runway: number, dir: number, after: number, frame: number) {
  const green = '#69ff9b'
  const violet = '#d16bff'
  for (let i = 0; i < 3; i++) {
    const p = (frame - 23 - i * 13) / 17
    if (p < 0 || p > 1) continue
    const x = -dir * (1 - p) * (370 - i * 40)
    const y = (1 - p) * (36 - 14 * i) + (i - 1) * p * 84
    c.save()
    c.translate(x, y)
    // A green merge card leaves a staggered diff trail.
    for (let k = 0; k < 5; k++) rect(0, k * 11 - 24, -dir * (124 + (k * 97) % 77), 5, '#4dffa096')
    box(-69, -31, 138, 62, green)
    box(-65, -27, 130, 54, ink)
    en('PR', -23, 0, 24, white, 'center')
    poly([9, 0, 16, -7, 26, 3, 45, -16, 52, -9, 26, 17], green)
    c.restore()
  }
  const charge = out((frame - 65) / 21)
  if (!charge) return
  glow(0, 0, 230 * charge, violet)
  const spread = out(after / 18)
  for (const side of [-1, 1]) {
    c.save()
    c.rotate(dir * side * 0.79)
    const x = -432 + 860 * unit((frame - (side > 0 ? 68 : 75)) / (side > 0 ? 19 : 12))
    const h = 5 + 35 * (1 - spread)
    poly([-582, 0, x - 200, -h, x, 0, x - 220, h], violet)
    poly([-543, 0, x - 177, -h * 0.37, x, 0, x - 181, h * 0.37], white)
    star(x - 15, 0, 12, white)
    c.restore()
  }
  if (after >= 0) {
    const badge = 88 * dir
    box(badge - 107, -167, 214, 48, '#301555')
    en('MERGED', badge, -143, 23, green, 'center')
  }
}

function label(_t: number, _runway: number, dir: number, after: number, frame: number) {
  const red = '#ff4f67'
  const snap = out((frame - 10) / 10)
  if (!snap) return
  const size = Math.round(50 * (1 - snap) + 54 * out(after / 19))
  const w = 170 + size, h = 151 + size
  c.globalAlpha *= snap
  c.strokeStyle = red
  c.lineWidth = 4
  c.strokeRect(-w, -h, w * 2, h * 2)
  for (const x of [-w, w]) for (const y of [-h, h]) {
    rect(x - 9, y - 9, 18, 18, red)
    rect(x - 5, y - 5, 10, 10, white)
  }
  const left = dir > 0 ? w - 199 : -w
  rect(left, -h - 45, 199, 45, red)
  const confidence = Math.round(100 * unit((frame - 10) / 77))
  en('KO ' + confidence + '%', left + 99, -h - 22, 22, ink, 'center')
  const charge = out((frame - 24) / 36)
  if (!charge) return
  // Follow a ballistic arc from Jolly's paws to the centre of the box.
  const p = unit((frame - 64) / 23)
  const lift = out((frame - 49) / 15)
  c.translate(-dir * (311 - 22 * lift) * (1 - p), (63 - 86 * lift) * (1 - p) - 580 * p * (1 - p))
  c.scale(charge, charge)
  glow(0, 0, 158, '#6f47ff')
  for (let i = 0; i < 3; i++) {
    const angle = frame * 0.09 + i * tau / 3
    ring(82, 6, i === 1 ? white : '#8ceaff', angle, 1.88)
    star(Math.cos(angle) * 82, Math.sin(angle) * 82, 10, white)
  }
  const orb = c.createRadialGradient(-20, -22, 0, 0, 0, 73)
  orb.addColorStop(0, white)
  orb.addColorStop(0.32, '#a1faff')
  orb.addColorStop(0.75, '#754aff')
  orb.addColorStop(1, '#f0abff')
  c.fillStyle = orb
  c.beginPath()
  c.arc(0, 0, 70, 0, tau)
  c.fill()
  star(-24, -29, 18, white)
}

function torque(_t: number, _runway: number, dir: number, after: number, frame: number) {
  const cyan = '#4de6ff'
  // Dial winds up on the short kick; the outer teeth blow off on contact.
  const charge = unit((frame - 14) / 65)
  if (!charge) return
  const release = out(after / 20)
  const r = 149 + 115 * release
  c.scale(dir, 1)
  c.save()
  c.rotate(frame * 0.048)
  for (let i = 0; i < 36; i++) {
    c.rotate(tau / 36)
    rect(r - 4, -4, i % 3 ? 12 : 27, 7, i < 36 * charge ? cyan : '#6084be66')
  }
  ring(r - 12, 3, white, 0, tau * charge)
  c.restore()
  for (const impact of [29, 87]) {
    const u = (frame - impact + 9) / 17
    if (u < 0 || u > 1) continue
    const sweep = Math.PI * (1.06 + out(u) * 1.03)
    c.save()
    c.translate(impact === 29 ? -224 : -173, 93)
    for (let j = 0; j < 10; j++) {
      const width = 3 + 34 * (1 - j / 10)
      ring(195, width, j === 0 ? white : cyan, sweep - 0.19 * j, 0.19)
    }
    c.restore()
  }
  if (after >= 0) {
    for (let i = 0; i < 22; i++) {
      const x = release * (220 + (i * 83) % 300)
      const y = (i % 2 ? -1 : 1) * release * ((i * 51) % 170)
      rect(x - 145, y, 143, 3 + i % 6, i % 4 ? cyan : white)
    }
  }
}

export const strikes = [
  { name: '千亿清算', color: '#27ffb3', shade: '#006d6e', draw: funding },
  { name: '永久封号', color: '#ff8744', shade: '#a50923', draw: ban },
  { name: '双星坍缩', color: '#f195ff', shade: '#6731cb', draw: twinStars },
  { name: '鲸落深海', color: '#51ebff', shade: '#1546ba', draw: breach },
  { name: '暗月回斩', color: '#cbb8ff', shade: '#5835b5', draw: eclipse },
  { name: '一键清空', color: '#7bdcff', shade: '#1759ad', draw: recycle },
  { name: '定格杀青', color: '#ff80a5', shade: '#b90958', draw: slate },
  { name: '极寒封盘', color: '#7bf7ff', shade: '#12739d', draw: glacier },
  { name: '超频电驱', color: '#ffae41', shade: '#db3915', draw: overdrive },
  { name: '划走，下一条', color: '#56e4ff', shade: '#603be2', draw: swipeClip },
  { name: '合并并关闭', color: '#69ff9b', shade: '#622499', draw: merge },
  { name: '标注为出局', color: '#b6a9ff', shade: '#4731ae', draw: label },
  { name: '满扭矩侧踢', color: '#4de6ff', shade: '#13569c', draw: torque },
]
