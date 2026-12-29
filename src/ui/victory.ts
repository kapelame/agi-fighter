import { fighters } from '../data/fighters'
import { sprite } from '../art/atlas'
import { drawStage } from '../art/stages'
import { c, en, grad, ink, poly, rect, star, txt, white, yellow } from './draw'
import type { RoundVictory, Victory } from './victory-data'

const portraits = document.getElementById('victory-atlas') as HTMLImageElement
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const ramp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => 1 - (1 - ramp(x)) ** 3

// The last three entries locate the prop highlight on a 336 px tile and
// shift the crop in a duet so the face and the prop fit the narrower cut.
const lights: [string, string, number, number, number][] = [
  ['#55ffdf', '#006983', 251, 204, -35],
  ['#ffbd5f', '#ad3018', 121, 157, -1],
  ['#9ad5ff', '#4433c1', 153, 233, 3],
  ['#54eaff', '#1643d4', 199, 98, 8],
  ['#d5a0ff', '#6529b1', 228, 119, -14],
  ['#a7faff', '#165fb5', 85, 183, 24],
  ['#ffabc6', '#ba1b66', 143, 208, 12],
  ['#ffe277', '#da3a13', 245, 211, -15],
  ['#ffc253', '#c23915', 126, 263, -7],
  ['#56e4ff', '#1747af', 216, 94, -20],
  ['#69ff9b', '#213d69', 237, 105, -18],
  ['#b6a9ff', '#4630a3', 272, 95, -33],
  ['#4de6ff', '#1158a8', 206, 266, -7],
]

function slash(x: number, y: number, w: number, h: number, slant: number, color: string) {
  poly([x, y, x + w, y, x + w - slant, y + h, x - slant, y + h], color)
}

function glint(x: number, y: number, size: number, light: string) {
  if (size < 1) return
  const r = Math.round(size)
  rect(x - r * 2, y - 1, r * 4, 2, light)
  rect(x - 1, y - r, 2, r * 2, white)
  star(x, y, Math.ceil(r * 0.48), white)
}

// Speed lines fan out behind the portrait. The sound meter in Liang's
// press-conference backdrop collapses into silence at the lens flare.
function backdrop(id: number, x: number, width: number, t: number) {
  const [light, deep] = lights[id]
  const beam = c.createRadialGradient(x, 320, 36, x, 320, 526)
  beam.addColorStop(0, light)
  beam.addColorStop(0.63, deep)
  beam.addColorStop(1, '#090635')
  rect(0, 0, 740, 720, beam)
  c.save()
  c.translate(x, 345)
  for (let i = 0; i < 46; i++) {
    c.rotate(2 * Math.PI / 46)
    const r = 44 + (i * 53 + t * 4) % 222
    poly([r, 0, 740, 12, 740, 27 + (i * 29) % 42], i % 2 ? '#ffffff22' : '#08073536')
  }
  c.restore()

  // Coarse printing dots disappear toward the face.
  for (let j = 0; j < 16; j++) {
    const r = j < 6 ? 6 : j < 11 ? 4 : 2
    for (let i = 0; i < 37; i++) {
      rect(20 * i + (j % 2) * 10, 17 * j, r, r, '#0b072a62')
    }
  }
  if (id === 1) {
    const spread = 125 * (1 - ease((t - 5) / 25))
    for (const dir of [-1, 1]) {
      const y = 338 + (57 + spread) * dir
      slash(0, y, 760, 19, 12, '#ffbf696b')
      slash(0, y + 5, 760, 3, 3, '#ffefaf')
    }
  } else if (id === 2) {
    for (let i = 0; i <= 16; i++) {
      const n = 48 * i
      rect(n, 0, 2, 720, '#dad7ff44')
      rect(0, n, 720, 2, '#dad7ff44')
    }
  } else if (id === 3) {
    const volume = 1 - ease((t - 20) / 21)
    const axis = 326
    rect(0, axis - 2, 720, 4, light)
    for (let i = 0; i < 64; i++) {
      const h = Math.round((12 + 94 * Math.abs(Math.sin(13 * i + t * 0.27))) * volume)
      rect(i * 12, axis - h, 6, h * 2, '#cdffff')
    }
  }
  // Streaks at the outside edges drift continuously after the cut-in.
  for (let i = 0; i < 33; i++) {
    const k = (i * 139 + t * (i % 3 + 1)) % 240
    const dx = (i % 2 ? -1 : 1) * (0.27 + k / 680) * width
    const y = (123 * i + 671 - k + 240) % 720
    const r = 2 + (i % 3) * 2
    rect(x + dx, y, r, r, i % 4 ? light : white)
  }
}

// These short accents live in local atlas coordinates. The light, ice
// and notes follow the same crop in solo, team and gallery presentations.
function accent(id: number, age: number) {
  const [light, , x, y] = lights[id]
  const beat = (age - 22) % 172
  if (beat < 0) return
  const hit = (at: number) => Math.max(0, 1 - Math.abs(beat - at) / 12)
  const peak = hit(18)
  switch (id) {
    case 0: // Three GPU cores power up in sequence.
    case 7: {
      const cards = id === 0 ? [[217, 221], [251, 204], [286, 213]] : [[209, 222], [245, 211], [277, 220]]
      cards.forEach(([a, b], i) => glint(a, b, 12 * hit(9 + i * 10), light))
      return
    }
    case 1: // The two lenses catch the light in succession.
    case 3:
      glint(id === 1 ? 229 : 106, id === 1 ? 148 : 116, hit(31) * 9, light)
      break
    case 2: // The final stone sends a ring across the board.
      if (beat < 42) {
        c.globalAlpha = (1 - beat / 42) * 0.78
        c.strokeStyle = white
        c.lineWidth = 2
        c.beginPath()
        c.arc(157, 238, 16 + beat * 1.3, 0, Math.PI * 2)
        c.stroke()
        c.globalAlpha = 1
      }
      break
    case 4: // A syncopated drum pickup.
      for (let i = 0; i < 3; i++) {
        const f = beat - i * 10
        if (f < 0 || f >= 54) continue
        const a = 296 - i * 15 + Math.round(6 * Math.sin(f / 9))
        const b = 163 - i * 8 - f * 2
        c.globalAlpha = Math.min(1, (54 - f) / 12)
        rect(a, b, 8, 5, white)
        rect(a + 6, b - 12, 2, 13, white)
        rect(a + 7, b - 12, 6, 3, white)
        c.globalAlpha = 1
      }
      break
    case 5: // Little ice crystals rising from the takeaway lid.
      for (let i = 0; i < 4; i++) {
        const f = beat - 6 * i
        if (f >= 0 && f < 56) glint(76 + (i % 2 ? -1 : 1) * (f / 3 + 3), 177 - f, 5 * Math.sin(f / 18), light)
      }
      break
    case 6: // Film registration marks close in on the clapper.
      if (beat < 45) {
        const frame = 7 * (1 - ease(beat / 17))
        c.globalAlpha = ramp((45 - beat) / 17)
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          const a = 125 + (61 + frame) * dx, b = 274 + (29 + frame) * dy
          rect(a, b, -dx * 12, 2, white)
          rect(a, b, 2, -dy * 9, white)
        }
        c.globalAlpha = 1
      }
      break
    case 9: // A double tap sends a pair of likes up from the phone screen.
      for (const delay of [12, 25]) {
        const t = (beat - delay) / 40
        if (t < 0 || t > 1) continue
        const cx = 281 + Math.round(8 * Math.sin(7 * t + delay))
        const cy = 178 - Math.round(95 * t)
        const r = 2 + Math.round(2 * Math.sin(t * Math.PI))
        c.globalAlpha = Math.min(1, (1 - t) * 4)
        rect(cx - 3 * r, cy - 3 * r, 2 * r, r, '#ff3862')
        rect(cx + r, cy - 3 * r, 2 * r, r, '#ff3862')
        for (let i = 0; i < 4; i++) rect(cx - (3.5 - i) * r, cy + (i - 2) * r, (7 - 2 * i) * r, r, '#ff3862')
        rect(cx - 2 * r, cy - 2 * r, r, r, white)
        c.globalAlpha = 1
      }
      break
    case 8: // A single headlamp sweep on the die-cast SU7.
      if (peak) {
        c.globalAlpha = peak
        poly([124, 262, 125, 264, 0, 278, 0, 245], '#afffff80')
        rect(7, 262, 121, 1, white)
        c.globalAlpha = 1
      }
      break
    case 10: // Steam curls up from the split potato.
      for (let j = 0; j < 3; j++) {
        const u = (beat - j * 11) / 46
        if (u < 0 || u > 1) continue
        for (let i = 0; i < 6; i++) {
          c.globalAlpha = (1 - u) * (1 - i / 7)
          const a = Math.round(4 * Math.sin(u * 9 + j * 3 - i / 2))
          rect(243 + j * 12 + a, 195 - 71 * u + 4 * i, 4, 4, '#fff2cc')
        }
      }
      c.globalAlpha = 1
      break
    case 11: // Scan the hovering annotation once, then confirm it.
      if (beat < 40) {
        const scanY = y - 24 + Math.round(48 * beat / 40)
        rect(x - 24, scanY - 2, 48, 5, '#ff34598a')
        rect(x - 25, scanY, 50, 1, white)
      }
      break
    case 12: // The watch emits a second pulse as G1 acknowledges the tap.
      for (const delay of [12, 24]) {
        const u = (beat - delay) / 32
        if (u < 0 || u > 1) continue
        c.globalAlpha = 1 - u
        c.beginPath()
        c.arc(x, y, 8 + 39 * u, 0, 2 * Math.PI)
        c.strokeStyle = light
        c.lineWidth = 2
        c.stroke()
      }
      c.globalAlpha = 1
      break
  }
  glint(x, y, peak * 15, light)
}

// A diagonal mask uncovers a fixed portrait. Snap everything to game pixels,
// including the light on the prop. No texture deformation or per-frame readback.
function portrait(id: number, x: number, team: boolean, age: number, still: boolean) {
  const [light] = lights[id]
  const size = team ? 524 : 672
  const left = Math.round(x - size / 2)
  const top = (team ? 634 : 720) - size
  const cell = portraits.naturalWidth / 3
  const edge = left + Math.round(ease(age / 24) * (size + 232)) - 80
  c.save()
  if (age < 24) {
    c.beginPath()
    c.moveTo(-200, 0)
    c.lineTo(edge, 0)
    c.lineTo(edge - 148, 720)
    c.lineTo(-200, 720)
    c.clip()
  }
  if (id >= 9) c.drawImage(sprite('pair' + id, 0), left, top, size, size)
  else c.drawImage(portraits, (id % 3) * cell, Math.floor(id / 3) * cell, cell, cell, left, top, size, size)
  c.restore()
  if (age < 24) {
    slash(edge - 36, 0, 54, 720, 148, light)
    slash(edge - 24, 0, 27, 720, 148, white)
  }
  if (!still) {
    c.save()
    c.translate(left, top)
    c.scale(size / cell, size / cell)
    accent(id, age)
    c.restore()
  }
}

function heroes(result: Victory, age: number, still: boolean) {
  const { lead, mate } = result
  // Team members have separate cuts so neither face can hide behind the other.
  const ids = mate === undefined ? [lead] : [lead, mate]
  ids.forEach((id, i) => {
    const [light] = lights[id]
    const team = ids.length === 2
    const x = team ? 156 + i * 310 : 322
    const t = Math.max(0, age - i * 8)
    const limit = team && !i ? 351 : 697
    const bottom = team && !i ? 280 : 571
    const start = i ? 351 : 0
    const end = i ? 280 : 0
    c.save()
    c.beginPath()
    c.moveTo(start, 0)
    c.lineTo(limit, 0)
    c.lineTo(bottom, 720)
    c.lineTo(end, 720)
    c.closePath()
    c.clip()
    backdrop(id, x, team ? 320 : 640, t)
    portrait(id, team ? x + lights[id][4] : x, team, t, still)
    rect(0, 578, 713, 142, grad(578, 142, '#05032700', '#06022cdb'))
    const org = fighters[id].org
    const y = 659
    c.font = '32px Pixel, sans-serif'
    const w = team ? 320 : Math.ceil(c.measureText(org).width) + 65
    const dx = Math.round((team ? 50 : w + 38) * (1 - ease((t - 5) / 23)))
    if (team) rect(0, 630, 700, 90, ink)
    const left = (team && i ? 284 : 0) - dx
    slash(left, y - 30, w, 55, 13, ink)
    slash(left, y - 30, w, 4, 1, light)
    if (!team) {
      for (let n = 0; n < 3; n++) slash(left + w + 7 + n * 11, y - 30, 6, 55, 13, n ? light : white)
    }
    c.save()
    c.translate(left + (team ? 144 : 25), y + (team ? 13 : 0))
    c.transform(1, 0, -0.16, 1, 0, 0)
    txt(org, 0, 0, team ? 26 : 32, white, team ? 'center' : 'left', team ? 260 : w - 45, false, 1, 2)
    c.restore()
    c.restore()
    slash(limit - 3, 0, 12, 720, limit - bottom, ink)
    slash(limit - 3, 0, 5, 720, limit - bottom, light)
    if (!team || i) slash(limit + 13, 0, 3, 720, limit - bottom, light + '77')
  })
}

function title(age: number, still: boolean) {
  c.save()
  c.translate(945, 141 - Math.round((1 - ease((age - 7) / 18)) * 22))
  c.transform(1, -0.038, -0.17, 1, 0, 0)
  c.font = '67px Arcade'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.strokeStyle = ink
  c.lineJoin = 'bevel'
  c.lineWidth = 15
  c.strokeText('VICTORY', 0, 10, 485)
  c.strokeText('VICTORY', 0, 0, 485)
  for (let j = 9; j > 0; j -= 2) en('VICTORY', 0, j, 67, j > 4 ? '#a62629' : '#eb570c', 'center')
  en('VICTORY', 0, 0, 67, grad(-33, 65, '#ffffff', '#fff984', '#ffd321', '#ff8015'), 'center')
  if (!still) {
    const t = (age - 27) % 260
    if (t > 0 && t < 27) {
      const x = -277 + t * 21
      c.beginPath()
      c.rect(x, -50, 35, 100)
      c.clip()
      en('VICTORY', 0, 0, 67, '#fffff9ce', 'center')
    }
  }
  c.restore()
}

function details(win: Victory, age: number) {
  const primary = fighters[win.lead]
  const color = lights[win.lead][0]
  const name = win.mate === undefined ? primary.name : primary.short + ' & ' + fighters[win.mate].short
  const label = win.preview ? win.practice ?? '图鉴' : win.side
  const badge = !win.preview && (label === '红队' || label === '2P') ? '#ff8177' : color
  slash(694, 213, 81, 48, 10, badge)
  txt(label, 730, 237, 25, ink, 'center', 64, false, 1)
  txt(name, 790, 235, 42, white, 'left', 412, false, 2, 4)
  rect(685, 275, 520, 2, '#8297da77')
  if (win.preview) {
    txt(win.practice ? '训练场' : '胜利预览', 687, 300, 22, color)
    txt('对阵  ' + fighters[win.rival].short, 948, 300, 22, '#c8d8ff', 'center')
    if (!win.practice) {
      const index = String(win.lead + 1).padStart(2, '0')
      en(index + ' / ' + fighters.length, 1204, 300, 15, white, 'right')
    }
  } else {
    en(win.score, 688, 301, 21, yellow)
    rect(815, 294, 156, 12, '#394674')
    const w = Math.round((156 * win.hp / win.maxHp) * ease(age / 32))
    rect(815, 294, w, 12, color)
    rect(815, 294, w, 3, '#ffffff9e')
    txt('剩余生命  ' + win.hp + ' / ' + win.maxHp, 1205, 300, 20, '#e4efff', 'right', 222)
  }
  slash(683, 335, 536, 62, 13, '#030624ef')
  slash(683, 335, 7, 62, 13, color)
  slash(1212, 335, 7, 62, 13, color)
  txt(win.quote, 944, 366, 23, '#fff7ce', 'center', 503, false, 0, 2)
}

export function victory(result: Victory, stage: number, age: number) {
  const still = motion.matches
  const t = still ? 96 : age
  drawStage(c, stage, t, 0, 0, 0, result.mate !== undefined)
  rect(0, 0, 1280, 720, '#040421dc')
  const [color, dark] = lights[result.lead]
  const g = c.createLinearGradient(574, 0, 1175, 92)
  g.addColorStop(0, dark + 'ac')
  g.addColorStop(1, dark + '00')
  rect(510, 0, 770, 720, g)
  const sweep = still ? 1 : ease(t / 35)
  slash(662, 191, 580 * sweep, 3, 1, color)
  heroes(result, t, still)
  title(t, still)
  details(result, t)
}

// Round wins never offer the end-of-match voting buttons.
export function intermission(cut: RoundVictory, stage: number, preview: boolean, waiting: boolean) {
  const { win, age, round, duration } = cut
  victory(win, stage, age)
  const color = lights[win.lead][0]
  const label = preview ? '胜利预览' : win.preview ? '对练获胜' : '第 ' + round + ' 局获胜'
  const next = waiting ? '等待玩家同步…' : win.preview ? '继续训练' : '下一局'
  slash(783, 464, 336, 62, 16, color)
  txt(label, 943, 494, 34, ink, 'center', 302, false, 1)
  txt(next, 943, 583, 23, white, 'center')
  rect(776, 615, 334, 6, '#323965')
  rect(776, 615, 334 * (1 - age / duration), 6, color)
}
