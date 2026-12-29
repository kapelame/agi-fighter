import {
  c,
  bevel,
  rect,
  grad,
  en,
  txt,
  para,
  box,
  key,
  keySpan,
  keyFace,
  directionHint,
  actionKeys,
  actionNames,
  skillHint,
  skillInput,
  previewInput,
  motionExample,
  touchLayout,
  panel,
  arrow,
  lines,
  white,
  ice,
  yellow,
  ink,
} from './draw'
import { tool } from './menus'
import { drawFace } from '../art/fighters'
import { drawSummonFace } from '../art/summons'
import { summons } from '../data/summons'
import { passives } from '../data/passives'
import type { Special } from '../data/fighters'
import { partnerHP, skillCooldowns, type Battle, type Player } from '../engine/battle'
import { activePair } from './active-pair'
import { chargeHint } from './charge'
import { partnerCharge, partnerSkills } from '../engine/partner-skills'
import { directions, directionKeys, directionMoves } from '../engine/directions'
import { activeMode, labelFor, moveLabels } from '../engine/bindings'

const modelTint = '#cfafff'
const labels = ['专属必杀', '模型技能', '召唤伙伴']
const tints = [ice, modelTint, yellow]

// The same non-interactive card stays visible while previewing any skill.
export function passiveHint(id: number, x: number, y: number, width: number, owner?: Player) {
  const { name, desc, cooldown } = passives[id]
  const narrow = width < 400
  const tint = '#79f6bd'
  const remaining = owner?.passiveCooldown ?? 0
  let timer = cooldown ? '冷却 ' + cooldown / 60 + ' 秒' : '每局一次'
  if (owner?.passiveSpent) timer = '本局已用'
  else if (remaining) timer = '冷却剩余 ' + Math.ceil(remaining / 6) / 10 + ' 秒'
  const line = y + (narrow ? 19 : 15)
  box(x, y, width, narrow ? 88 : 54, grad(y, 54, '#163e4c', '#112339'), 4)
  box(x + 10, line - 11, 53, 23, tint, 3)
  txt('被动', x + 36, line, 19, ink, 'center', 49, false, 1)
  txt(name, x + 74, line, 21, tint, 'left', 132, false, 1)
  if (owner?.passiveActive)
    txt('生效中 ' + Math.ceil(owner.passiveActive / 6) / 10 + ' 秒', x + 375, line, 18, tint, 'right', 150)
  txt(timer, x + width - 12, line, 18, remaining || owner?.passiveSpent ? yellow : tint, 'right', narrow ? 99 : 145)
  if (narrow) {
    const split = desc.indexOf('，')
    if (split < 0) para(desc, x + 12, y + 46, width - 24, 23, 19, '#ecfff8', 2)
    else {
      txt(desc.slice(0, split), x + 12, y + 46, 20, '#ecfff8', 'left', width - 24)
      txt(desc.slice(split + 1), x + 12, y + 69, 20, '#ecfff8', 'left', width - 24)
    }
  } else txt(desc, x + 12, y + 40, 20, '#ecfff8', 'left', width - 24)
}

// The third skill has its own effect. Movement-only skills cannot inflict a status.
const statuses = [
  { label: '破甲', effect: '对手受到的伤害 +12%', seconds: 1.5, color: '#ffa181' },
  { label: '减速', effect: '对手移速 -25%', seconds: 1.25, color: ice },
  undefined,
  { label: '封能', effect: '对手获得的算力减半', seconds: 1.5, color: modelTint },
]
export function statusHint(move: Special | undefined, i: number, x: number, y: number, width: number) {
  if (!move?.damage || ['okr', 'mergeRain', 'poach', 'go2'].includes(move.technique)) return
  const status = statuses[move.technique === 'prune' ? 0 : i]
  if (!status) return
  const { color, label, effect, seconds } = status
  box(x, y - 10, 48, 21, color, 3)
  txt(label, x + 24, y, 17, ink, 'center', 42, false, 1)
  txt(effect + '  ·  ' + seconds + ' 秒', x + 59, y, 18, color, 'left', width - 59)
}

// Hit areas share the same game-space geometry as the visible rows.
const moveHeights = [72, 72, 52, 72, 112]
export const moveRect = (i: number): [number, number, number, number] => [
  76,
  223 + moveHeights.slice(0, i).reduce((sum, h) => sum + h + 4, 0),
  548,
  moveHeights[i],
]

type Area = [number, number, number, number]
export const moveTabRect = (i: number): Area => [338 + i * 208, 42, 196, 49]

// Keep two self-contained halves for the portrait compositor, which stacks
// the kick columns below the punch columns, including their touch targets.
const directionNames = ['前', '后', '上', '下']
const rowColors = [ice, '#ffac8a', '#dfbaff', '#a7f9a3']
const combo = (i: number) => directionMoves[directions[i >> 2]][directionKeys[i % 4]]
export const comboLabel = (i: number) =>
  directionNames[i >> 2] + ' + ' + (touchLayout.matches ? actionNames : actionKeys)[i % 4] + ' · ' + combo(i).name
export const comboRect = (i: number): Area => [
  76 + (i % 4 >= 2 ? 580 : 0) + (i % 2) * 278,
  176 + (i >> 2) * 112,
  270,
  104,
]

function comboList(b: Battle, hover: string, seat?: number) {
  const training = b.mode === 'training'
  const right = activePair(b, seat)[(seat ?? 0) % 2].dir > 0
  const arrows = right ? ['→', '←', '↑', '↓'] : ['←', '→', '↑', '↓']
  for (let i = 0; i < 4; i++) {
    const [x, , w] = comboRect(i)
    const color = i < 2 ? ice : '#ffb595'
    box(x, 105, w, 63, grad(105, 63, i < 2 ? '#215781' : '#793857', '#181f48'))
    lines(x + w - 70, 111, 63, 50, '#cedfff17')
    rect(x + 5, 104, w - 10, 3, color)
    if (!touchLayout.matches) {
      panel(x + 40, 116, 77, 40, color, '#131739', 4, 2)
      keyFace(actionKeys[i], x + 79, 136, 67, color, 16)
    }
    txt(actionNames[i], x + (touchLayout.matches ? 135 : 155), 137, 28, white, 'center', 112, false, 1, 2)
  }
  for (let i = 0; i < 16; i++) {
    const [x, y, w, h] = comboRect(i)
    const action = combo(i)
    const row = i >> 2
    const hot = training && hover === 'combo' + i
    const color = hot ? yellow : rowColors[row]
    if (hot) box(x - 2, y - 2, w + 4, h + 4, color, 6)
    box(x, y, w, h, hot ? '#344679' : row % 2 ? '#161e40' : '#1e2b53')
    rect(x, y + 5, 4, h - 10, color)
    box(x + 13, y + 12, 81, 37, color, 4)
    const chord = touchLayout.matches
      ? arrows[row] + actionNames[i % 4]
      : directionHint(action.direction, i % 4, right)
    txt(chord, x + 53, y + 30, 24, ink, 'center', 74, false, 1)
    txt(action.name, x + 107, y + 31, 25, white, 'left', 136, false, 1, 2)
    if (training) arrow(x + 246, y + 31, 1, 3, color)
    const dx = touchLayout.matches ? 0 : 50
    if (dx) txt(arrows[row] + directionNames[row], x + 15, y + 75, 20, color)
    txt(action.desc, x + 15 + dx, y + 75, 21, '#dce6ff', 'left', w - 28 - dx)
  }
}

export function moveList(b: Battle, hover: string, seat?: number, directional = false) {
  const training = b.mode === 'training'
  rect(0, 0, 1280, 720, '#000117d9')
  panel(48, 25, 1184, 670, '#9fbdff', grad(25, 670, '#1b2053', '#0c1135', '#070b24'), 11, 4)
  txt('出招表', 79, 68, 36, white, 'left', 140, false, 1, 3)
  if (!touchLayout.matches) {
    key('Q', 210, 68, 32)
    key('E', 248, 68, 32)
    txt('切换', 287, 67, 18, '#b5c7f1')
  }
  const titles = ['角色技能', '方向组合']
  titles.forEach((title, i) => {
    const [x, y, w, h] = moveTabRect(i)
    const on = i === Number(directional)
    bevel(x, y, w, h, on, hover === 'list' + i)
    txt(title, x + w / 2, y + 24, 26, on ? ink : ice, 'center', w - 25, false, 1)
  })
  if (directional) {
    txt(touchLayout.matches ? '摇杆方向 + 拳脚' : moveLabels() + ' + 拳脚', 949, 68, 23, ice, 'center', 366, false, 1)
    comboList(b, hover, seat)
  } else {
    labels.forEach((label, i) => {
      const x = 773 + i * 124
      rect(x, 58, 7, 20, tints[i])
      txt(label, x + 15, 68, 21, tints[i])
    })
    skills(b, hover, seat)
  }
  tool('close', 1160, 46, hover === 'close')
  rect(638, 105, 3, 511, '#454d85')
  rect(76, 630, 1128, 2, '#464f87')
  if (!directional && !touchLayout.matches && activeMode === 'arcade') {
    const facing = activePair(b, seat)[(seat ?? 0) % 2].dir
    const side = facing > 0 ? '右' : '左'
    const tip = training ? '本页可点招式或' + previewInput() + ' 试招。'
      : (seat !== undefined ? '联机对局继续。' : '') + '蓄力可打断，稀疏拳可长按。'
    txt('对手在' + side + '侧，必杀一按 ' + motionExample(facing) + '。换边后左右对调。', 80, 649, 20, ice, 'left', 784)
    txt(tip + '满槽单按 ' + labelFor('summon') + ' 召唤。', 80, 673, 20, training ? yellow : '#c6d5fd', 'left', 784)
  } else {
    const note = directional
      ? (training ? '点任意一格试招。' : seat !== undefined ? '联机对战继续。' : '') +
        '朝对手为前，远离为后。按住方向再按拳脚。'
      : (training ? '点我方招式试招。' : seat !== undefined ? '联机继续。' : '') +
        (touchLayout.matches ? '点彩色图标出招，满槽点金色头像召唤。' : skillInput() + '，满槽单按 ' + labelFor('summon') + ' 召唤。') +
        '蓄力可打断，稀疏拳可长按。'
    txt(note, 80, 661, 22, training ? yellow : '#c6d5fd', 'left', 768, false, training ? 1 : 0)
  }
  if (touchLayout.matches) return
  key(labelFor('moves'), 916, 662, 77)
  txt('或', 1005, 661, 20, '#a6b5e7')
  key('ESC', 1037, 662, 58)
  txt('关闭', 1110, 661, 22)
}

function partnerTimer(p: Player) {
  const ally = p.ally
  if (!ally || ally.hp <= 0) return '冷却 ' + partnerSkills[p.id].cooldown / 60 + ' 秒'
  if (ally.cast) return '蓄力中'
  const remaining = ally.cooldowns[0] || partnerCharge(p.id) - ally.partnerAge
  return remaining > 0 ? '剩 ' + Math.ceil(remaining / 6) / 10 + ' 秒' : '已就绪'
}

function skills(b: Battle, hover: string, seat?: number) {
  const training = b.mode === 'training'
  // Follow active inputs after a knockout.
  const pair = activePair(b, seat)
  pair.forEach((p, side) => {
    const x = 76 + 580 * side,
      accent = side ? '#ffa48c' : ice
    const f = p.data,
      a = summons[p.id],
      interactive = training && side === 0
    const who =
      training && side ? '陪练' : p.fallen ? 'KO' : p.pilot !== undefined ? p.pilot + 1 + 'P' : 'CPU'
    box(x, 105, 548, 56, grad(105, 56, side ? '#753b5c' : '#215781', '#181f48'))
    lines(x + 355, 106, 190, 53, '#cedfff16')
    rect(x + 5, 104, 538, 3, accent)
    c.save()
    c.beginPath()
    c.rect(x + 4, 107, 540, 54)
    c.clip()
    drawFace(c, p.id, x + 8, 105, 61, 1)
    drawSummonFace(c, p.id, x + 478, 103, 65, -1)
    c.restore()
    box(x + 80, 110, 61, 23, accent, 3)
    txt(who, x + 110, 122, 20, ink, 'center', 58, false, 1)
    txt(f.name, x + 154, 122, 24, white, 'left', 315, false, 1, 2)
    const health = p.ally?.hp ?? 0
    const detail =
      health > 0
        ? '作战中  ' + Math.ceil(health) + '/' + partnerHP[p.id]
        : '独立生命 ' + partnerHP[p.id] + ' · 自动作战'
    txt(a.name + ' · ' + detail, x + 80, 147, 19, health > 0 ? yellow : '#deebff', 'left', 388)
    passiveHint(p.id, x, 165, 548, p)
    for (let i = 0; i < 5; i++) {
      const [, y, w, h] = moveRect(i)
      const m = f.specials[i]
      const lit = interactive && hover === 'move' + i
      const tint = tints[i >> 1]
      if (lit) box(x - 2, y - 2, w + 4, h + 4, tint, 6)
      const bg = lit ? '#273e6c' : i === 4 ? '#33263e' : i % 2 ? '#141933' : '#1e264b'
      box(x, y, w, h, bg)
      rect(x, y + 5, 4, h - 10, tint)
      const hint = skillHint(i, p.dir)
      const cap = touchLayout.matches ? 80 : keySpan(hint, 56)
      key(hint, x + 17, y + 16, cap, tint)
      txt(m?.name ?? a.title, x + 30 + cap, y + 16, 22, i === 4 ? yellow : white, 'left', (m ? 278 : 395) - cap, false, 1)
      if (m) {
        const remaining = p.cooldowns[i]
        const cooling = remaining > 0
        const seconds = cooling ? Math.ceil(remaining / 6) / 10 : (m.cooldown ?? skillCooldowns[i]) / 60
        txt(
          (cooling ? '剩余 ' : training && (side === 0 || b.dummy !== 2) ? '实战 ' : '冷却 ') +
            seconds +
            ' 秒',
          x + 414,
          y + 16,
          18,
          cooling ? yellow : '#b9ccec',
          'right',
          100,
        )
      }
      en((m?.cost ?? 100) + '%', x + (interactive ? 500 : 528), y + 16, 15, tint, 'right', 70)
      if (interactive) arrow(x + 517, y + 16, 1, 3, lit ? white : tint)
      if (m) {
        const compact = h < 72 && !!m.charge
        txt(m.desc, x + 18, y + 38, 19, '#dae6ff', 'left', compact ? 370 : 514)
        statusHint(m, i, x + 18, y + 60, m.charge ? 370 : 514)
        if (m.charge) {
          const row = y + (compact ? 38 : 60)
          box(x + 402, row - 10, 130, 21, '#473523', 3)
          txt(chargeHint(m), x + 467, row, 18, yellow, 'center', 123)
        }
      } else {
        para(a.desc, x + 18, y + 39, 514, 21, 19, '#e8e7ff', 2)
        const active = partnerSkills[p.id]
        box(x + 12, y + 75, 524, 32, '#171a37', 3)
        box(x + 14, y + 77, 55, 28, yellow, 3)
        txt('自动', x + 41, y + 91, 19, ink, 'center', 49, false, 1)
        txt(active.name, x + 78, y + 91, 20, yellow, 'left', 96, false, 1)
        txt(active.desc, x + 175, y + 91, 19, white, 'left', 243)
        txt(partnerTimer(p), x + 526, y + 91, 18, ice, 'right', 102)
      }
    }
  })
}
