import { c, en, grad, ink, poly, rect, star, txt, white, yellow } from '../ui/draw'
import { summons } from '../data/summons'
import type { Battle, Player } from '../engine/battle'
import { drawSummonFace } from './summons'
import { feedLift, glow, strikes, unit } from './finish-strikes'
import { finishAction, finishImpact, finishReply, finishStamp } from '../engine/finish'
import { dialogue } from '../data/finishers'
import { followUp } from './finish-actions'

const cardStart = finishStamp - 7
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

// The hit can happen in a corner, off the ground, or across the entire stage.
// Pan the foreground to make space on the attacker's side, then let the target
// drop out of the freeze on the second impact.
export function frameStrike(age: number, x: number, y: number, dir: number, id: number) {
  const view = c.getTransform()
  const at = view.transformPoint({ x, y })
  const pan = unit((age - finishAction + 24) / 38)
  const travel = pan * pan * (3 - 2 * pan)
  const fall = id === 9 ? 0 : ease((age - finishImpact) / 30)
  const aimX = 640 + dir * (235 + 102 * fall)
  const rise = id === 9 ? feedLift(age - finishImpact)
    : id === 10 ? 203 * Math.sin(unit((age - finishImpact) / 27) * Math.PI) : 0
  const aimY = 336 + 136 * fall - rise
  const high = Math.max(0, 218 - at.y)
  c.translate(
    Math.round((aimX - at.x) * travel / view.a),
    Math.round(((aimY - at.y) * travel + high * (1 - travel)) / view.d),
  )
  return c.getTransform().transformPoint({ x, y })
}

function subtitle(p: Player, opponent: number, age: number) {
  const { color } = strikes[p.id]
  const { call, reply } = dialogue(p.id, opponent)
  const second = age >= finishReply
  const speaker = second ? (p.id >= 10 ? summons[p.id].name : summons[p.id].model) : p.data.name
  const line = second ? reply : call
  const width = Math.min(820, line.length * 42)
  const start = Math.round((1280 - width - 237) / 2)
  c.save()
  rect(0, 630, 1280, 90, ink)
  rect(0, 630, 1280, 4, color)
  c.translate(start, 677)
  poly([-14, -25, 208, -25, 189, 25, -33, 25], color)
  poly([-40, -25, -26, -25, -45, 25, -59, 25], color)
  txt(speaker, 88, -1, 31, ink, 'center', 188, false, 1)
  txt(line, 234, -2, 41, white, 'left', width, false, 1)
  c.restore()
}

function burst(t: number, color: string) {
  const u = unit(t / 24)
  c.save()
  c.globalAlpha = (1 - u) ** 2
  for (let j = 0; j < 21; j++) {
    c.rotate(2.4)
    const len = (110 + jitter(j) * 480) * (0.6 + ease(u))
    poly([0, -27, len, 0, 0, 25], j % 2 ? white : color)
  }
  glow(0, 0, 180 + u * 380, white)
  c.restore()
}

export function drawStrike(p: Player, opponent: number, age: number, x: number, y: number, dir: number) {
  const fx = strikes[p.id]
  const slow = age < finishAction
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.save()
  c.globalAlpha = slow ? 0.31 : 0.56
  rays(-age * (slow ? 0.23 : 0.86), fx.color, slow ? 330 : 199, 82)
  glow(0, 0, slow ? 187 : 288, fx.shade)
  c.restore()
  if (!slow) {
    const elapsed = age - finishAction
    const after = age - finishImpact
    // The original prop drawings use a local clock with contact on frame 41.
    const t = after < 0 ? 41 * elapsed / (finishImpact - finishAction) : 41 + after * 0.4
    c.save()
    c.globalAlpha = unit(elapsed / 12) * (p.id === 9 ? 1 : unit((24 - after) / 14))
    if (p.id === 8 || p.id === 4 || p.id === 3) c.scale(dir, 1)
    fx.draw(t, dir === 1 ? x : 1280 - x, dir, after, elapsed)
    c.restore()
    c.save()
    c.scale(dir, 1)
    // Keep the actor's feet on the same plane when the opponent drops.
    followUp(p.id, age, 536 - y)
    c.restore()
    if (after >= 0) {
      // Keep the rising fist, KO confidence display and G1's kicking foot visible.
      if (p.id >= 10) c.scale(0.59, 0.59)
      burst(after, fx.color)
    }
  }
  c.restore()

  c.save()
  rect(0, 0, 1280, 62, ink)
  rect(0, 62, 1280, 4, fx.color + '6b')
  rect(0, 62, 1280 * unit(age / finishImpact), 4, fx.color)
  poly([0, 0, 277, 0, 251, 62, 0, 62], fx.color)
  en(slow ? 'FINAL HIT' : 'FINISH', 132, 32, 21, ink, 'center')
  if (slow) {
    en('0.2X', 345, 31, 23, white, 'center')
    for (let i = 0; i < 5; i++) {
      rect(416 + i * 14, 21, 7, 21, i <= (age / finishAction) * 5 ? fx.color : '#474463')
    }
  } else {
    txt(summons[p.id].model, 291, 29, 33, white, 'left', 270, false, 1)
  }
  txt(fx.name, 1218, 29, 39, fx.color, 'right', 354, false, 2)
  subtitle(p, opponent, age)
  c.restore()
}

// The model's cut-in occupies the winner's side; type is never mirrored.
// The scoreboard always keeps 1P on the left, including a 2P or CPU victory.
export function drawFinishCard(b: Battle, p: Player, age: number) {
  const t = reduced.matches ? 78 : age - cardStart
  const { color, name, shade } = strikes[p.id]
  const right = p.index === 1
  const side = right ? (b.mode === 'ai' ? 'CPU' : '2P') : '1P'
  const match = b.wins[p.index] === 2
  const enter = ease(t / 10)
  const zoom = unit((t - 10) / 89)
  const base = right ? 368 : 912
  c.save()
  rect(0, 0, 1280, 720, grad(0, 720, ink, shade, '#070320'))
  c.save()
  c.translate(base, 320)
  rays(t * 0.42, color, 128, 114)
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
    const x = ((i * 211 + (right ? -1 : 1) * (t - 1) * (i % 4 + 1)) + 1280) % 1280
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
  const reveal = ease((t - 6) / 12)
  c.save()
  c.globalAlpha = reveal
  c.translate(base - (right ? 70 : -70) * (1 - reveal), 438)
  c.transform(1, -0.076, -0.17, 1, 0, 0)
  poly([-300, 37, 284, 17, 321, 44, -244, 66], color)
  poly([-276, 54, 264, 37, 231, 57, -270, 62], white)
  title(name, 99, 556, color, shade)
  c.restore()
  c.save()
  c.globalAlpha = unit((t - 8) / 7)
  c.translate(right ? 1011 : 269, 571)
  c.transform(1, -0.045, -0.14, 1, 0, 0)
  poly([-235,-36,240,-36,215,36,-235,36], ink)
  rect(-235, -35, 97, 70, color)
  en(side, -186, 0, 25, ink, 'center', 84)
  txt(p.data.name, 28, -2, 40, white, 'center', 320, false, 2)
  c.restore()
  const score = b.wins[0] + ' - ' + b.wins[1]
  c.globalAlpha = unit((t - 12) / 9)
  const info = (match ? '决胜' : '第 ' + b.round + ' 局') + '   /   ' + summons[p.id].model
  txt(info, base - 95, 572, 30, white, 'center', 310, false, 1, 3)
  rect(base + 78, 556, 4, 34, color)
  en(score, base + 178, 574, 23, yellow, 'center', 144, 3)
  c.globalAlpha = 1
  rect(0, 0, 1280, 34, ink)
  rect(0, 34, 1280, 5, color)
  if (t < 7) {
    c.globalAlpha = (7 - t) / 10
    rect(0, 0, 1280, 630, shade)
  }
  c.restore()
  subtitle(p, b.players[1 - p.index].id, age)
}
