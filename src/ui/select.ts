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
export const previewTicks = 52
export const stages = ['硅谷算力中心', '北京五道口深夜实验室', '全球 AGI 峰会竞技场']
export const levels = ['简单', '普通', '地狱']
export const modes = ['人机对战', '双人对战', '训练场', '角色图鉴', '联机对战']
export const rivals = ['CPU', '2P', '陪练', '', '2P']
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
  const alt = s.step === 1 && s.mode === 1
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
  key(alt ? '6' : 'O', 561, 494, 37, yellow)
  txt('满槽召唤 ' + a.name, 610, 482, 22, a.color, 'left', 233, false, 1)
  txt('独立生命 ' + partnerHP[id] + ' · 自动作战', 610, 508, 19, white, 'left', 233)
  // Choose a move to inspect its cost, effect and character-specific quip.
  const binds = alt ? ['4', '5', '3', '9', '6'] : ['U', 'I', 'Y', 'L', 'O']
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
  txt(selected ? '“' + selected.meme + '”' : a.title, 889, 380, 24, col2, 'left', 330, false, 1)
  para(selected?.desc ?? a.desc, 890, 415, 330, 24, 20, '#e5eeff', selected ? 2 : 3)
  if (selected) {
    const m = selected
    statusHint(m, skill, 890, 472, 330)
    txt('起手 ' + m.startup + ' 帧   收招 ' + m.recovery + ' 帧', 890, 506, 19, '#b0caf2', 'left', 188)
    txt('冷却 ' + skillCooldowns[skill] / 60 + ' 秒', 1217, 506, 19, col2, 'right', 124)
  } else txt('每人同时只能召唤一名伙伴。', 890, 503, 19, '#b0caf2', 'left', 327)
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
function teammate(p: Duel['me']) {
  return p.mate >= 0 && p.mate !== p.pick ? p.mate : (p.pick + 1) % fighters.length
}
function teamControls(net: Duel, team: boolean, hover: string) {
  const host = net.link.side === 0
  const editable = !net.me.ready
  const toggle = host && editable
  const tint = host ? ice : '#ffa18b'
  const neutral = '#9faed8'
  if (toggle) {
    bevel(696, 570, 228, 46, false, hover === 'team')
    box(team ? 814 : 703, 577, 103, 31, tint, 4)
    en('1V1', 754, 593, 16, !team ? ink : neutral, 'center')
    en('2V2', 865, 593, 16, team ? ink : neutral, 'center')
  } else {
    box(696, 570, 228, 46, '#0a102d')
    txt(host ? '模式锁定' : '房主设定', 716, 593, 20, neutral)
    en(team ? '2V2' : '1V1', 868, 593, 17, white, 'center')
  }
  if (!team) {
    txt(toggle ? '切换 2v2 可带电脑队友' : '单人对决', 810, 646, 20, '#cad7ff', 'center', 227)
    return
  }
  if (editable) bevel(696, 624, 228, 46, false, hover === 'mate')
  else box(696, 624, 228, 46, '#0a102d')
  const id = teammate(net.me)
  drawFace(c, id, 705, 628, 36, 1)
  txt('CPU', 750, 647, 19, tint, 'left', 43, false, 1)
  txt(fighters[id].short, 796, 647, 22, white, 'left', 94, false, 1)
  if (editable) arrow(897, 647, 1, 3, hover === 'mate' ? white : tint)
}
const thumbs: HTMLCanvasElement[] = []
export function drawSelect(s: Selection, t: number, hover: string, net?: Duel) {
  const { mode, id, step, first, level, stage } = s
  const archive = mode === 3
  const team = !!(net?.link.side ? net.other?.team : net?.me.team)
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
    if (net && team) {
      const seat = net.link.side
      for (const side of [0, 1]) {
        const owner = side === seat ? net.me : net.other
        if (!owner || teammate(owner) !== i) continue
        const left = x + (side ? 78 : -2)
        box(left, y + 74, 69, 24, side ? rose : ice, 3)
        txt((side ? '2P' : '1P') + ' CPU', left + 34, y + 86, 17, ink, 'center', 63, false, 1)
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
      teamControls(net, team, hover)
    } else if (mode !== 1) {
      bevel(706, 574, 204, 92, false, hover === 'level')
      txt(mode === 2 ? '陪练 AI 难度' : 'AI 难度', 808, 598, 21, '#b8c9f4', 'center')
      arrow(747, 634, -1, 3)
      arrow(864, 634, 1, 3)
      txt(levels[level], 807, 634, 28, yellow, 'center', 115, false, 1)
    } else {
      txt('本地双人', 804, 606, 26, white, 'center')
      txt('三局两胜', 804, 636, 20, ice, 'center')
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
    const localP2 = step === 1 && mode === 1
    key(localP2 ? '↑←↓→' : 'WASD', 39, 698, 84, ice)
    txt('八向走位', 135, 698, 21, white)
    key(localP2 ? '0' : '空格', 253, 698, 62, ice)
    txt('跳跃', 327, 698, 21, white)
    key(localP2 ? '.' : '左Shift', 396, 698, 84, ice)
    txt('下蹲', 492, 698, 21, white)
    if (net) {
      const { ping, route } = net.link
      const hint = net.me.ready ? '阵容已锁定' : step ? '房主选择舞台' : 'Q / E  切换舞台'
      txt((route === 'direct' ? '直连' : '中继') + '  ' + ping + ' ms', 582, 698, 20, ice, 'left', 146)
      txt(
        hint + (team && !net.me.ready ? '    点 CPU 换队友' : '    双方可用字母键') + '    ESC  离开房间',
        1241,
        698,
        20,
        '#b2beec',
        'right',
        499,
      )
    } else {
      const summary =
        'Q / E  切换舞台' + (mode === 1 ? '' : '     R  调整难度') + '     方向键  选人     ESC  返回'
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
