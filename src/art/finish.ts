import { c, en, grad, ink, poly, rect, star, txt, white, yellow } from '../ui/draw'
import { summons } from '../data/summons'
import type { Battle, Player } from '../engine/battle'
import { drawSummonFace } from './summons'
import { glow, strikes, unit } from './finish-strikes'

const impact = 41
const cardStart = 49
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export const showFinishCard = (b: Battle) =>
  reduced.matches || b.state === 'end' || b.age >= cardStart
const ease = (x: number) => 1 - (1 - unit(x)) ** 3
const jitter = (i: number) => ((i * 347 + i * i * 53) % 997) / 997

// Radial ink strokes with open space in the middle for the contact point.
function rays(t: number, color: string, inner: number, count: number) {
  c.save()
  for (let i = 0; i < count; i++) {
    c.rotate(2.4)
    const r = inner + ((jitter(i) * 600 + 17 * t) % 600 + 600) % 600
    const h = 3 + (i % 8) * 5
    poly([r, 0, r + 800, -h, r + 920, h], i % 5 ? color + '40' : '#fff8')
  }
  c.restore()
}

function title(s: string, size: number, width: number, color: string, shade: string, big = false) {
  const lift = big ? 15 : 8
  c.font = size + 'px ' + (big ? 'Arcade' : 'Pixel') + ', sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'bevel'
  c.strokeStyle = ink
  c.lineWidth = big ? 22 : 15
  c.strokeText(s, 3, lift + 4, width)
  c.strokeText(s, 0, 0, width)
  c.fillStyle = shade
  c.fillText(s, 0, lift, width)
  c.fillStyle = grad(-size * 0.4, size * 0.8, white, '#fffada', color, color)
  c.fillText(s, 0, 0, width)
  if (!big) c.fillText(s, 3, 0, width)
}

// Follow the loser through the existing zoom and knockback. Keep the effect
// inside the frame even when an airborne KO happens at a corner.
export function drawStrike(p: Player, t: number, x: number, y: number, direction: number) {
  const fx = strikes[p.id]
  const margin = p.id === 1 ? 231 : 190
  x = Math.round(Math.max(margin, Math.min(1280 - margin, x)))
  y = Math.round(Math.max(238, Math.min(482, y)))
  c.save()
  c.translate(x, y)
  if (!reduced.matches) {
    c.save()
    c.globalAlpha = 0.62
    rays(-t, fx.color, 230 - 3 * Math.min(t, 36), 90)
    glow(0, 0, 164 + t * 3, fx.shade)
    c.restore()
    c.save()
    c.globalAlpha = unit(t / 6)
    // Directional props need to face the target. Leave text upright.
    if (p.id === 8 || p.id === 4 || p.id === 3) c.scale(direction, 1)
    fx.draw(t, direction === 1 ? x : 1280 - x)
    c.restore()
    if (t >= impact) {
      const u = (t - impact) / (cardStart - impact)
      for (let j = 0; j < 21; j++) {
        c.rotate(2.4)
        const len = (110 + jitter(j) * 500) * (0.5 + u)
        poly([0, -39, len, 0, 0, 28], j % 2 ? white : fx.color)
      }
      glow(0, 0, 180 + u * 470, white)
    }
  }
  c.restore()
  const bars = Math.round(65 * ease(t / 10))
  rect(0, 0, 1280, bars, ink)
  rect(0, 720 - bars, 1280, bars, ink)
  c.save()
  c.globalAlpha = unit((t - 4) / 8)
  en('FINAL HIT', 640, 35, 24, fx.color, 'center')
  txt(p.data.name + '   /   ' + fx.name, 640, 684, 32, white, 'center', 1050, false, 1)
  c.restore()
  if (!reduced.matches && t > impact) {
    const u = (t - impact) / (cardStart - impact)
    const sweep = 1640 * u * u
    c.save()
    if (p.index) {
      c.translate(1280, 0)
      c.scale(-1, 1)
    }
    poly([0, 0, sweep + 188, 0, sweep - 184, 720, 0, 720], fx.color)
    poly([0, 0, sweep + 116, 0, sweep - 250, 720, 0, 720], white)
    c.restore()
  }
}

// The model's cut-in occupies the winner's side; type is never mirrored.
// The scoreboard always keeps 1P on the left, including a 2P or CPU victory.
export function drawFinishCard(b: Battle, p: Player, age: number) {
  const t = reduced.matches ? 101 : age
  const { color, name, shade } = strikes[p.id]
  const right = p.index === 1
  const side = right ? (b.mode === 'ai' ? 'CPU' : '2P') : '1P'
  const match = b.wins[p.index] === 2
  const enter = ease((t - cardStart) / 10)
  const zoom = unit((t - 59) / 65)
  const base = right ? 368 : 912
  c.save()
  rect(0, 0, 1280, 720, grad(0, 720, ink, shade, '#070320'))
  c.save()
  c.translate(base, 320)
  rays(t, color, 128, 114)
  glow(0, 0, 425, shade)
  c.restore()
  // Halftone corners laid out on the same grid as the portrait's pixels.
  for (let i = 0; i < 7; i++) {
    const n = 9 - i
    for (let x = 8 + 8 * (i % 2); x < 1280; x += 19) {
      rect(x, 38 + i * 16, n, n, color + '57')
      rect(x, 672 - i * 16, n, n, color + '57')
    }
  }
  c.save()
  if (right) {
    c.translate(1280, 0)
    c.scale(-1, 1)
  }
  c.translate(-Math.round(230 * (1 - enter)), 0)
  poly([-20, 0, 765, 0, 457, 720, -20, 720], ink)
  poly([-20, 0, 744, 0, 436, 720, -20, 720], color)
  poly([-20, 0, 732, 0, 424, 720, -20, 720], white)
  poly([536, 0, 724, 0, 624, 232], shade)
  poly([672, 0, 705, 0, 624, 232], color)
  c.beginPath()
  c.moveTo(-10, 0)
  c.lineTo(576, 0)
  c.lineTo(624, 232)
  c.lineTo(416, 720)
  c.lineTo(-10, 720)
  c.clip()
  drawSummonFace(c, p.id, -136 - zoom * 16, -32 - zoom * 14, 770 + zoom * 33)
  rect(0, 477, 720, 243, grad(477, 243, '#07062500', '#070625cc', ink))
  c.restore()
  for (let i = 0; i < 24; i++) {
    const x = ((i * 211 + (right ? -1 : 1) * (t - 50) * (i % 4 + 1)) + 1280) % 1280
    const y = 59 + ((i * 157 + 30) % 606)
    if (y < 146 || y > 567) star(x, y, 3 + i % 6, i % 3 ? white : color)
  }
  // Separate arrival beats for the KO stamp, technique lettering and score.
  c.save()
  c.translate(base, 269)
  c.transform(1, -0.076, -0.17, 1, 0, 0)
  const slam = 1 + (1 - enter) * 0.76 - 0.059 * Math.sin(enter * Math.PI)
  c.scale(slam, slam)
  title('K.O.', 154, 601, match ? '#ffcb22' : color, match ? '#de3c10' : shade, true)
  c.restore()
  const reveal = ease((t - 55) / 12)
  c.save()
  c.globalAlpha = reveal
  c.translate(base - (right ? 70 : -70) * (1 - reveal), 438)
  c.transform(1, -0.076, -0.17, 1, 0, 0)
  poly([-300, 37, 284, 17, 321, 44, -244, 66], color)
  poly([-276, 54, 264, 37, 231, 57, -270, 62], white)
  title(name, 99, 556, color, shade)
  c.restore()
  c.save()
  c.globalAlpha = unit((t - 57) / 7)
  c.translate(right ? 1011 : 269, 600)
  c.transform(1, -0.045, -0.14, 1, 0, 0)
  poly([-235,-36,240,-36,215,36,-235,36], ink)
  rect(-235, -35, 97, 70, color)
  en(side, -186, 0, 25, ink, 'center', 84)
  txt(p.data.name, 28, -2, 40, white, 'center', 320, false, 2)
  c.restore()
  const score = b.wins[0] + ' - ' + b.wins[1]
  c.globalAlpha = unit((t - 61) / 9)
  const info = (match ? '决胜' : '第 ' + b.round + ' 局') + '   /   ' + summons[p.id].model
  txt(info, base - 95, 572, 30, white, 'center', 310, false, 1, 3)
  rect(base + 78, 556, 4, 34, color)
  en(score, base + 178, 574, 23, yellow, 'center', 144, 3)
  c.globalAlpha = 1
  rect(0, 0, 1280, 34, ink)
  rect(0, 34, 1280, 5, color)
  rect(0, 681, 1280, 5, color)
  rect(0, 686, 1280, 34, ink)
  if (t < 55) {
    c.globalAlpha = (55 - t) / 7
    rect(0, 0, 1280, 720, white)
  }
  c.restore()
}
