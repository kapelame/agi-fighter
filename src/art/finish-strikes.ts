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
  glow(150, 15, 152, '#ffe067')
  c.save()
  c.scale(2.05, 2.05)
  drawProp(c, 'car', 0, 0, 1, t)
  c.restore()
  poly([140, 6, 888, -29, 790, 21, 140, 14], '#fff6bfa8')
  star(144, 9, 22, white)
  for (let i = 0; i < 25; i++) {
    const k = (i * 11 + t * 4) % 32
    rect(-152 - 13 * k, 72 - (i % 5) * 0.09 * k * (32 - k), 7 + k, 5, i % 3 ? yellow : white)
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
]
