import { c, rect, grad, en, txt, para, box, key, panel, arrow, lines, white, ice, yellow, ink } from './draw'
import { tool } from './menus'
import { drawFace } from '../art/fighters'
import { drawSummonFace } from '../art/summons'
import { summons } from '../data/summons'
import type { Special } from '../data/fighters'
import { partnerHP, skillCooldowns, type Battle } from '../engine/battle'

const binds = [
  ['U', 'I', 'Y', 'L', 'O'],
  ['4', '5', '3', '9', '6'],
]
const modelTint = '#cfafff'
const labels = ['专属必杀', '模型技能', '召唤伙伴']
const tints = [ice, modelTint, yellow]

// The third skill has its own effect. Movement-only skills cannot inflict a status.
const statuses = [
  { label: '破甲', effect: '对手受到的伤害 +12%', seconds: 1.5, color: '#ffa181' },
  { label: '减速', effect: '对手移速 -25%', seconds: 1.25, color: ice },
  undefined,
  { label: '封能', effect: '自然和受击回能减半', seconds: 1.5, color: modelTint },
]
export function statusHint(move: Special | undefined, i: number, x: number, y: number, width: number) {
  const status = move?.damage ? statuses[i] : undefined
  if (!status) return
  const { color, label, effect, seconds } = status
  box(x, y - 10, 48, 21, color, 3)
  txt(label, x + 24, y, 17, ink, 'center', 42, false, 1)
  txt(effect + '  ·  ' + seconds + ' 秒', x + 59, y, 18, color, 'left', width - 59)
}

// Hit areas share the same game-space geometry as the visible rows.
const moveHeights = [84, 84, 64, 84, 96]
export const moveRect = (i: number): [number, number, number, number] => [
  76,
  184 + moveHeights.slice(0, i).reduce((sum, h) => sum + h + 5, 0),
  548,
  moveHeights[i],
]

export function moveList(b: Battle, hover: string, seat?: number) {
  const training = b.mode === 'training'
  rect(0, 0, 1280, 720, '#000117d9')
  panel(48, 25, 1184, 670, '#9fbdff', grad(25, 670, '#1b2053', '#0c1135', '#070b24'), 11, 4)
  txt('出招表', 79, 68, 36, white, 'left', 140, false, 1, 3)
  en('MOVE LIST', 211, 70, 18, ice)
  labels.forEach((label, i) => {
    const x = 696 + i * 145
    rect(x, 58, 8, 20, tints[i])
    txt(label, x + 17, 68, 21, tints[i])
  })
  tool('close', 1160, 46, hover === 'close')
  rect(638, 105, 3, 511, '#454d85')

  // Follow active inputs after a knockout, including the second local co-op seat.
  const pair =
    b.teamMode === 'coop' && b.mates
      ? [b.players[0], b.mates[0]]
      : b.players.map((p, i) => (p.fallen && b.mates ? b.mates[i] : p))
  pair.forEach((p, side) => {
    const x = 76 + 580 * side,
      accent = side ? '#ffa48c' : ice
    const f = p.data,
      a = summons[p.id],
      interactive = training && side === 0
    const who = training && side ? '陪练' : p.pilot !== undefined ? p.pilot + 1 + 'P' : 'CPU'
    box(x, 105, 548, 70, grad(105, 70, side ? '#753b5c' : '#215781', '#181f48'))
    lines(x + 355, 106, 190, 67, '#cedfff16')
    rect(x + 5, 104, 538, 3, accent)
    c.save()
    c.beginPath()
    c.rect(x + 4, 107, 540, 68)
    c.clip()
    drawFace(c, p.id, x + 4, 105, 72, 1)
    drawSummonFace(c, p.id, x + 465, 103, 80, -1)
    c.restore()
    box(x + 88, 115, 62, 25, accent, 3)
    txt(who, x + 119, 128, 21, ink, 'center', 58, false, 1)
    txt(f.name, x + 164, 127, 26, white, 'left', 295, false, 1, 2)
    const health = p.ally?.hp ?? 0
    const detail =
      health > 0
        ? '作战中  ' + Math.ceil(health) + '/' + partnerHP[p.id]
        : '独立生命 ' + partnerHP[p.id] + ' · 自动作战'
    txt(a.name + ' · ' + detail, x + 88, 157, 20, health > 0 ? yellow : '#deebff', 'left', 370)
    for (let i = 0; i < 5; i++) {
      const [, y, w, h] = moveRect(i)
      const m = f.specials[i]
      const lit = interactive && hover === 'move' + i
      const tint = tints[i >> 1]
      if (lit) box(x - 2, y - 2, w + 4, h + 4, tint, 6)
      const bg = lit ? '#273e6c' : i === 4 ? '#33263e' : i % 2 ? '#141933' : '#1e264b'
      box(x, y, w, h, bg)
      rect(x, y + 5, 4, h - 10, tint)
      key(binds[seat !== undefined ? 0 : side][i], x + 17, y + 19, 35, tint)
      txt(m?.name ?? a.title, x + 65, y + 18, 23, i === 4 ? yellow : white, 'left', m ? 243 : 360, false, 1)
      if (m) {
        const remaining = p.cooldowns[i]
        const cooling = remaining > 0
        const seconds = cooling ? Math.ceil(remaining / 6) / 10 : skillCooldowns[i] / 60
        txt(
          (cooling ? '剩余 ' : training && (side === 0 || b.dummy !== 2) ? '实战 ' : '冷却 ') + seconds + ' 秒',
          x + 414,
          y + 19,
          18,
          cooling ? yellow : '#b9ccec',
          'right',
          100,
        )
      }
      en((m?.cost ?? 100) + '%', x + (interactive ? 500 : 528), y + 19, 15, tint, 'right', 70)
      if (interactive) arrow(x + 517, y + 19, 1, 3, lit ? white : tint)
      if (m) {
        txt(m.desc, x + 18, y + 44, 20, '#dae6ff', 'left', 514)
        statusHint(m, i, x + 18, y + 68, 514)
      } else para(a.desc, x + 18, y + 48, 514, 25, 20, '#e8e7ff', 2)
    }
  })
  rect(76, 630, 1128, 2, '#464f87')
  if (training) {
    arrow(83, 661, 1, 3, yellow)
    txt(
      '点左栏试招，1P 技能无需冷却。命中并造成伤害才会附加状态。',
      111,
      661,
      22,
      yellow,
      'left',
      806,
      false,
      1,
    )
  } else {
    txt(
      seat !== undefined
        ? '联机对局继续。技能造成伤害才会附加状态，韧性可缩短持续时间。'
        : '技能造成伤害才会附加状态。对手韧性越高，状态持续时间越短。',
      79,
      661,
      22,
      '#c6d5fd',
      'left',
      840,
    )
  }
  key('C', 960, 662, 33)
  txt('或', 1005, 661, 20, '#a6b5e7')
  key('ESC', 1037, 662, 58)
  txt('关闭', 1110, 661, 22)
}
