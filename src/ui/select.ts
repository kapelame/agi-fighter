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
import { drawSummon } from '../art/summons'
import { fighters } from '../data/fighters'
import { summons } from '../data/summons'
import { partnerHP, skillCooldowns } from '../engine/battle'
import { statusHint } from './movelist'
import { chargeHint } from './charge'
import { partnerSkills } from '../engine/partner-skills'
export const previewTicks = 52
export const stages = ['硅谷算力中心', '北京五道口深夜实验室', '全球 AGI 峰会竞技场']
export const levels = ['简单', '普通', '地狱']
export const modes = ['人机对战', '', '训练场', '角色图鉴', '联机对战']
export const rivals = ['CPU', '', '陪练', '', '2P']
export const gridX = (i: number) => 38 + (i % 3) * 158
export const gridY = (i: number) => 104 + Math.floor(i / 3) * 148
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
  lines(534, 110, 332, 12, '#a6e4ff2b')
  txt(f.name, 701, 146, 34, white, 'center', 307, false, 1, 3)
  txt(f.org + '  /  ' + f.role, 701, 181, 22, col, 'center', 297)
  shadow(777, 438, 81)
  const stanceX = id === 5 ? 634 : 620
  shadow(stanceX + 3, 452, 84)
  drawSummon(
    c,
    id,
    774,
    435 + Math.round(Math.sin(t / 14) * 4),
    236,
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
    455,
    224,
    1,
    move?.pose ?? (perform > 0 ? 'cast' : 'idle'),
    t,
    0.45,
    0,
    move ? { attack: move, skill: move, moveAge: age } : undefined,
  )

  box(545, 465, 311, 58, ink + 'dd', 4)
  key('O', 561, 494, 37, yellow)
  txt('满槽召唤 ' + a.name, 610, 482, 22, a.color, 'left', 233, false, 1)
  const auto = partnerSkills[id]
  txt('生命 ' + partnerHP[id] + ' · ' + auto.name, 610, 508, 19, white, 'left', 233)
  // Show both the entry effect and the companion's recurring skill.
  const binds = ['U', 'I', 'Y', 'L', 'O']
  for (let i = 0; i < 5; i++) {
    const on = skill === i,
      y = 134 + i * 47
    const m = f.specials[i]
    const color = i === 4 ? yellow : i >= 2 ? '#c9abff' : ice
    if (on) {
      rect(872, y - 22, 365, 44, '#313969')
      rect(872, y - 22, 4, 44, color)
    } else if (i < 4) rect(888, y + 22, 331, 1, '#334273')
    key(binds[i], 890, y, 31, color)
    txt(m?.name ?? a.name + '助战', 933, y, 23, on ? color : white, 'left', 216, false, on ? 1 : 0)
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
  for (let i = 0; i < 9; i++) {
    const f = fighters[i],
      x = gridX(i),
      y = gridY(i)
    const active = id === i,
      locked = net ? net.other?.pick === i : step === 1 && first === i
    const rivalTint = net && !step ? rose : ice
    const rim = active ? col : locked ? rivalTint : '#586aaa'
    if (active) {
      c.save()
      c.shadowColor = col
      c.shadowBlur = 16
      box(x - 3, y - 3, 151, 140, col, 7)
      c.restore()
    }
    panel(x, y, 145, 134, rim, grad(y, 111, f.color + 'aa', '#0e163a'), 6, active ? 4 : 3)
    c.save()
    cut(x + 4, y + 4, 137, 127, 5)
    c.clip()
    lines(x + 4, y + 4, 137, 100, '#ffffff11')
    drawFace(c, i, x + 18, y + 1, 109, 1)
    rect(x + 4, y + 101, 137, 30, active ? rim : '#070c27ee')
    txt(f.short, x + 72, y + 116, 22, active ? ink : white, 'center', 132, false, active ? 1 : 0)
    c.restore()
    if (locked || (active && !archive)) {
      let badge = locked ? (net && !step ? '2P' : '1P') : player
      box(x - 4, y - 3, 46, 25, locked ? rivalTint : col, 4)
      txt(badge, x + 19, y + 9, 20, ink, 'center', 42, false, 1)
      if (active && locked) {
        box(x + 102, y - 3, 46, 25, col, 4)
        txt(player, x + 125, y + 9, 20, ink, 'center', 42, false, 1)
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
    en(net && net.me.ready ? 'READY' : 'ENTER', 1089, 643, 12, '#723008', 'center')
    key('Shift', 39, 698, 76, ice)
    txt('快跑', 125, 698, 21, white)
    key('空格', 185, 698, 60, ice)
    txt('跳跃', 255, 698, 21, white)
    key('Q', 315, 698, 38, ice)
    txt('站防', 363, 698, 21, white)
    key('E', 424, 698, 38, ice)
    txt('蹲防', 472, 698, 21, white)
    if (net) {
      const { ping, route } = net.link
      const hint = net.me.ready ? '阵容已锁定' : step ? '房主选择舞台' : 'Q / E  切换舞台'
      txt((route === 'direct' ? '直连' : '中继') + '  ' + ping + ' ms', 582, 698, 20, ice, 'left', 146)
      txt(
        hint + '    双方可用字母键' + '    ESC  离开房间',
        1241,
        698,
        20,
        '#b2beec',
        'right',
        499,
      )
    } else {
      const summary =
        'Q / E  切换舞台' + '     R  调整难度' + '     方向键  选人     ESC  返回'
      txt(summary, 1241, 698, 20, '#b2beec', 'right', 645)
    }
  } else {
    const f = fighters[id]
    txt(f.en, 40, 594, 31, white, 'left', 470, false, 1)
    txt('韧性可缩短破甲、减速和封能的持续时间。', 40, 642, 21, ice, 'left', 465)
    bevel(530, 575, 337, 73, false, hover === 'demo')
    txt(s.skill === 4 ? '演示召唤动作' : '演示出招动作', 699, 611, 26, white, 'center')
    bevel(892, 575, 349, 73, true)
    txt('进入训练场', 1066, 611, 28, ink, 'center', 300, false, 1)
    txt(
      '方向键  切换角色       U / I / Y / L / O  查看招式       ESC  返回',
      640,
      691,
      21,
      '#b2beec',
      'center',
    )
  }
}
