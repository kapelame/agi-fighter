import type { Duel } from '../net/duel'
import {
  c,
  sky,
  rect,
  panel,
  grad,
  cut,
  box,
  ink,
  key,
  keySpan,
  touchLayout,
  skillHint,
  previewInput,
  txt,
  en,
  para,
  ice,
  yellow,
  rose,
  white,
  star,
  shadow,
  lines,
  bevel,
  arrow,
} from './draw'
import { drawStage } from '../art/stages'
import { drawFighter, drawFace } from '../art/fighters'
import { drawSummon, drawSummonFace } from '../art/summons'
import { fighters } from '../data/fighters'
import { summons } from '../data/summons'
import { fighterBios } from '../data/lore'
import { partnerHP, skillCooldowns } from '../engine/battle'
import { passiveHint, statusHint } from './movelist'
import { chargeHint } from './charge'
import { partnerSkills } from '../engine/partner-skills'
import { labelFor } from '../engine/bindings'
export const previewTicks = 52
// Shared with the keyboard-accessible and touch targets in main.ts.
export const galleryButtons = [
  { id: 'demo', x: 530, w: 164, name: '演示出招' },
  { id: 'finish-demo', x: 708, w: 164, name: '预览斩杀' },
  { id: 'victory-demo', x: 886, w: 164, name: '预览胜利' },
  { id: 'try', x: 1064, w: 177, name: '进入训练场' },
] as const
export const stages = ['硅谷算力中心', '北京五道口深夜实验室', '全球 AGI 峰会竞技场']
export const levels = ['简单', '普通', '地狱']
export const modes = ['人机对战', '', '训练场', '角色图鉴', '联机对战']
export const rivals = ['CPU', '', '陪练', '', '2P']
// Keep the final row centered in the same area sampled by the portrait compositor.
export const gridColumns = 5
const rows = Math.ceil(fighters.length / gridColumns)
const countIn = (row: number) => Math.min(gridColumns, fighters.length - row * gridColumns)
const inset = (row: number) => (gridColumns - countIn(row)) / 2
const column = (i: number) => (i % gridColumns) + inset(Math.floor(i / gridColumns))
export const pickRect = (i: number) =>
  [38 + column(i) * 94, 104 + Math.floor(i / gridColumns) * 147, 86, 135] as const
export function nextPick(i: number, dx: number, dy: number) {
  if (!dy) return (i + fighters.length + dx) % fighters.length
  const row = (Math.floor(i / gridColumns) + dy + rows) % rows
  // From an outside column land on the nearest actual card, never in the margin.
  const offset = Math.round(column(i) - inset(row))
  return row * gridColumns + Math.max(0, Math.min(countIn(row) - 1, offset))
}
export const stageX = (i: number) => 38 + i * 218
export type Selection = {
  mode: number
  id: number
  step: number
  first: number
  stage: number
  level: number
  perform: number
  skill: number
}
function preview(s: Selection, t: number) {
  const { id, perform, skill } = s,
    f = fighters[id],
    a = summons[id]
  const col = f.color
  panel(529, 104, 712, 431, '#758bcd', grad(104, 431, '#253269', '#121439', '#080e28'))
  c.save()
  cut(532, 107, 706, 425, 5)
  c.clip()
  let haze = c.createRadialGradient(695, 313, 0, 695, 313, 243)
  haze.addColorStop(0, col + '92')
  haze.addColorStop(1, col + '00')
  rect(532, 107, 383, 424, haze)
  for (let i = 0; i < 18; i++) {
    const r = (i * 785) % 286
    star(558 + r, 415 - ((i * 37 + t * 0.38) % 211), Math.round(2 + Math.sin(i + t * 0.08)), col + 'aa')
  }
  rect(869, 108, 370, 427, '#080e29cf')
  rect(869, 107, 2, 423, '#6178bb')
  rect(869, 144, 3, 65, col)
  lines(534, 110, 332, 8, '#a6e4ff2b')
  txt(f.name, 701, 139, 33, white, 'center', 307, false, 1, 3)
  txt(f.org + '  /  ' + f.role, 701, 170, 21, col, 'center', 297)
  shadow(777, 360, 74)
  const stanceX = id === 5 ? 634 : 620
  shadow(stanceX + 3, 368, 76)
  drawSummon(
    c,
    id,
    774,
    361 + Math.round(Math.sin(t / 14) * 4),
    169,
    -1,
    perform > 0 && skill === 4 ? 'cast' : 'idle',
    t,
  )
  const move = perform > 0 ? f.specials[skill] : undefined
  const age = move ? (move.startup + move.active + move.recovery) * (1 - perform / previewTicks) : 0
  drawFighter(
    c,
    id,
    stanceX,
    370,
    181,
    1,
    move?.pose ?? (perform > 0 ? 'cast' : 'idle'),
    t,
    0.45,
    0,
    move ? { attack: move, skill: move, moveAge: age } : undefined,
  )

  box(542, 379, 317, 53, ink + 'dd', 4)
  const cap = touchLayout.matches ? 80 : Math.max(...[0, 1, 2, 3, 4].map((i) => keySpan(skillHint(i), 54)))
  key(skillHint(4), 554, 405, cap, yellow)
  txt('满槽召唤 ' + a.name, 565 + cap, 393, 21, a.color, 'left', 279 - cap, false, 1)
  const auto = partnerSkills[id]
  txt('生命 ' + partnerHP[id] + ' · ' + auto.name, 565 + cap, 417, 19, white, 'left', 279 - cap)
  passiveHint(id, 542, 438, 317)
  // Show both the entry effect and the companion's recurring skill.
  for (let i = 0; i < 5; i++) {
    const on = skill === i,
      y = 134 + i * 47
    const m = f.specials[i]
    const color = i === 4 ? yellow : i >= 2 ? '#c9abff' : ice
    if (on) {
      rect(872, y - 22, 365, 44, '#313969')
      rect(872, y - 22, 4, 44, color)
    } else if (i < 4) rect(888, y + 22, 331, 1, '#334273')
    key(skillHint(i), 884, y, cap, color)
    txt(m?.name ?? a.name + '助战', 894 + cap, y, 23, on ? color : white, 'left', 255 - cap, false, on ? 1 : 0)
    en((m?.cost ?? 100) + '%', 1217, y + 1, 14, color, 'right', 58)
  }
  const selected = f.specials[skill]
  const col2 = skill === 4 ? yellow : skill >= 2 ? '#c9abff' : ice
  rect(884, 349, 339, 2, col2)
  if (selected) {
    const m = selected
    txt(m.name, 889, 380, 24, col2, 'left', 330, false, 1)
    para(m.desc, 890, 415, 330, 24, 20, '#e5eeff', 2)
    statusHint(m, skill, 890, 472, 330)
    const timing = m.charge
      ? chargeHint(m) + ' · 可打断'
      : '起手 ' + m.startup + ' 帧   收招 ' + m.recovery + ' 帧'
    txt(timing, 890, 506, 19, m.charge ? yellow : '#b0caf2', 'left', 200)
    txt('冷却 ' + (m.cooldown ?? skillCooldowns[skill]) / 60 + ' 秒', 1217, 506, 19, col2, 'right', 124)
    if (m.charge && move && age < move.startup) {
      rect(889, 398, 328, 4, '#393a60')
      rect(889, 398, 328 * age / move.startup, 4, yellow)
    }
  } else {
    txt('登场 · ' + a.title, 889, 368, 20, yellow, 'left', 330, false, 1)
    para(a.desc, 889, 393, 330, 20, 17, '#e5eeff', 3)
    rect(884, 448, 339, 1, '#455a91')
    txt('自动 · ' + auto.name, 889, 465, 20, a.color, 'left', 221, false, 1)
    txt('冷却 ' + auto.cooldown / 60 + ' 秒', 1217, 465, 17, a.color, 'right', 103)
    para(auto.desc, 889, 490, 330, 21, 18, '#e5eeff', 2)
  }
  c.restore()
}
function showStats(id: number) {
  const f = fighters[id]
  const items = [
    ['生命', String(f.hp), '#ff9b9d'],
    ['移速', f.speed.toFixed(1), ice],
    ['算力获取', '×' + f.gain, yellow],
    ['普攻加成', f.power + '%', '#ffad88'],
    ['普攻减伤', f.defense + '%', ice],
    ['韧性', f.tenacity + '%', '#d7afff'],
  ]
  box(38, 540, 1203, 27, '#060b27eb', 4)
  items.forEach(([label, value, color], i) => {
    const x = 38 + 201 * i
    if (i) rect(x, 545, 2, 16, '#455a91')
    txt(label, x + 26, 553, 20, '#dce4ff')
    txt(value, x + 175, 553, 20, color, 'right', 67, false, 1)
  })
}
const thumbs: HTMLCanvasElement[] = []
const badges: HTMLCanvasElement[] = []
// Face the GPU cards, drumsticks, envelopes, phone, snack and watch away from the lower-right badge.
const propOnRight = new Set([0, 4, 7, 9, 10, 12])
// A direct nearest-neighbour crop loses most of the partner's face at 26 px.
// Average the pixels once, then stamp the cached badge at its native resolution.
function partnerBadge(id: number) {
  if (badges[id]) return badges[id]
  const face = document.createElement('canvas')
  face.width = face.height = 224
  drawSummonFace(face.getContext('2d')!, id, 0, 0, face.width)
  const badge = document.createElement('canvas')
  badge.width = badge.height = 26
  const ctx = badge.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(face, 0, 0, badge.width, badge.height)
  badges[id] = badge
  return badge
}
export function drawSelect(s: Selection, t: number, hover: string, net?: Duel) {
  const { mode, id, step, first, level, stage } = s
  const archive = mode === 3
  const player = step ? rivals[mode] : '1P',
    col = archive ? yellow : step ? rose : ice
  sky(t)
  rect(0, 0, 1280, 79, '#05071fe8')
  rect(0, 79, 1280, 3, '#5b6aba')
  txt(modes[mode], 103, 42, 34, white, 'left', 165, false, 1)
  if (net) txt('房间  ' + net.link.code, 279, 43, 24, ice, 'left', 249)
  else en(archive ? 'GALLERY' : 'FIGHTER SELECT', 265, 45, 17, '#879eda', 'left', 236)
  if (!archive) {
    let msg = net ? (net.me.ready ? '已准备' : '选择角色') : step ? '选择对手' : '选择格斗家'
    box(548, 18, 223, 47, col, 4)
    txt(player + '  ' + msg, 660, 42, 26, ink, 'center', 205, false, 1)
    if (net)
      txt(
        net.other?.ready ? '对手已准备' : '对手选人中',
        789,
        42,
        23,
        net.other?.ready ? yellow : white,
        'left',
        180,
      )
    else if (step) txt('1P   ' + fighters[first].short, 790, 43, 24, ice, 'left', 179)
  }
  for (const [i, f] of fighters.entries()) {
    const [x, y, w, h] = pickRect(i)
    const partner = summons[i]
    const active = id === i,
      locked = net ? net.other?.pick === i : step === 1 && first === i
    const rivalTint = net && !step ? rose : ice
    const rim = active ? col : locked ? rivalTint : '#586aaa'
    if (active) {
      c.save()
      c.shadowColor = col
      c.shadowBlur = 16
      box(x - 3, y - 3, w + 6, h + 6, col, 7)
      c.restore()
    }
    panel(x, y, w, h, rim, grad(y, 88, f.color + 'aa', '#0e163a'), 6, active ? 4 : 3)
    c.save()
    cut(x + 4, y + 4, w - 8, h - 8, 4)
    c.clip()
    lines(x + 4, y + 4, w - 8, 76, '#ffffff11')
    // Luo holds the SU7 across the center, so shift her slightly to the left.
    drawFace(c, i, x + (i === 8 ? -5 : 2), y + 5, 79, propOnRight.has(i) ? -1 : 1)
    const badgeX = x + 51
    box(badgeX, y + 54, 32, 32, ink, 4)
    box(badgeX + 2, y + 56, 28, 28, partner.color, 3)
    c.drawImage(partnerBadge(i), badgeX + 3, y + 57)
    rect(x + 4, y + 84, w - 8, 25, active ? rim : ink)
    txt(f.short, x + w / 2, y + 96, 21, active ? ink : white, 'center', w - 12, false, active ? 1 : 0)
    rect(x + 4, y + 109, w - 8, 22, ink)
    txt(partner.model, x + w / 2, y + 120, 18, partner.color, 'center', w - 12)
    c.restore()
    if (locked || (active && !archive)) {
      const badge = locked ? (net && !step ? '2P' : '1P') : player
      box(x - 3, y - 3, 42, 22, locked ? rivalTint : col, 4)
      txt(badge, x + 18, y + 8, 18, ink, 'center', 38, false, 1)
      if (active && locked) {
        box(x + w - 39, y - 3, 42, 22, col, 4)
        txt(player, x + w - 18, y + 8, 18, ink, 'center', 38, false, 1)
      }
    }
  }
  preview(s, t)
  showStats(id)
  if (!archive) {
    for (let i = 0; i < 3; i++) {
      const x = stageX(i),
        y = 570,
        on = i === stage
      if (!thumbs[i]) {
        const layer = document.createElement('canvas')
        layer.width = 416
        layer.height = 224
        const p = layer.getContext('2d')!
        p.imageSmoothingEnabled = false
        p.scale(416 / 1280, 224 / 720)
        drawStage(p, i, 0)
        thumbs[i] = layer
      }
      panel(x, y, 205, 100, on ? yellow : hover === 's' + i ? white : '#6574ad', '#0f1337', 6)
      c.drawImage(thumbs[i], x + 4, y + 4, 197, 80)
      rect(x + 4, y + 65, 197, 31, on ? yellow : '#080d2deb')
      txt(stages[i], x + 102, y + 81, 21, on ? ink : white, 'center', 189, false, on ? 1 : 0)
      box(x + 4, y + 4, 34, 23, on ? yellow : ink, 3)
      en('0' + (i + 1), x + 21, y + 16, 12, on ? ink : white, 'center')
    }
    if (net) {
      panel(696, 574, 228, 92, '#5768ae', '#0a102d')
      en('1V1', 810, 604, 22, ice, 'center')
      txt('三局两胜', 810, 642, 22, white, 'center')
    } else {
      bevel(706, 574, 204, 92, false, hover === 'level')
      txt(mode === 2 ? '陪练 AI 难度' : 'AI 难度', 808, 598, 21, '#b8c9f4', 'center')
      arrow(747, 634, -1, 3)
      arrow(864, 634, 1, 3)
      txt(levels[level], 807, 634, 28, yellow, 'center', 115, false, 1)
    }
    bevel(936, 574, 305, 92, true)
    txt(
      net
        ? net.me.ready
          ? '等待对手…'
          : '确认出战'
        : step
          ? mode === 2
            ? '开始训练'
            : '开始对战'
          : '确认 1P',
      1089,
      610,
      30,
      ink,
      'center',
      239,
      false,
      1,
    )
    if (net?.me.ready) en('READY', 1089, 643, 12, '#723008', 'center')
    else if (touchLayout.matches) en('ENTER', 1089, 643, 12, '#723008', 'center')
    else txt('Enter / 空格', 1089, 642, 21, '#723008', 'center', 239, false, 1)
    if (touchLayout.matches) {
      txt('按住防御，摇杆向下可蹲防', 39, 698, 21, ice)
      txt('点彩色图标直接出招', 340, 698, 21, yellow)
    } else {
      key(labelFor('guard'), 39, 698, 60, ice)
      txt('防御', 109, 698, 21, white)
      key(labelFor('up'), 173, 698, 59, ice)
      txt('跳跃', 242, 698, 21, white)
      key(labelFor('run'), 304, 698, 71, ice)
      txt('快跑', 385, 698, 21, white)
      key(labelFor('summon'), 448, 698, 63, yellow)
      txt('召唤', 520, 698, 21, yellow)
    }
    if (net) {
      const { ping, route } = net.link
      const hint = net.me.ready ? '阵容已锁定' : step ? '房主选择舞台' : touchLayout.matches ? '点选舞台' : 'Q / E  切换舞台'
      txt((route === 'direct' ? '直连' : '中继') + '  ' + ping + ' ms', 601, 698, 20, ice, 'left', 146)
      const previewTip = touchLayout.matches || net.me.ready ? '' : previewInput() + ' 预览    '
      txt(previewTip + hint + (touchLayout.matches ? '' : '    ESC  离开房间'), 1241, 698, 20, '#b2beec', 'right', 474)
    } else {
      const summary = touchLayout.matches
        ? '点选角色、舞台和难度，轻触招式查看效果'
        : previewInput() + ' 预览    方向键选人    Q / E 舞台    R 难度    ESC 返回'
      txt(summary, 1241, 698, 20, '#b2beec', 'right', 645)
    }
  } else {
    const f = fighters[id]
    txt(f.en, 40, 588, 28, white, 'left', 468, false, 1)
    para(fighterBios[id], 40, 622, 354, 24, 19, ice, 2)
    for (const { id, x, w, name } of galleryButtons) {
      const label = id === 'demo' && s.skill === 4 ? '演示召唤' : name
      bevel(x, 575, w, 73, id === 'try', hover === id)
      const color = id === 'try' ? ink : id === 'victory-demo' ? ice : id === 'finish-demo' ? yellow : white
      txt(label, x + w / 2, 611, 27, color, 'center', w - 16, false, 1)
    }
    txt(
      touchLayout.matches
        ? '轻触头像切换角色，点选招式查看效果'
        : '方向键  切换角色     ' + previewInput() + ' 预览技能     单按 ' + labelFor('summon') + ' 预览召唤     ESC  返回',
      640,
      691,
      21,
      '#b2beec',
      'center',
      1200,
    )
  }
}
