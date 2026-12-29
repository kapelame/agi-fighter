import {
  rect, panel, box, ice, ink, white, yellow, txt, en, grad, key, star, bevel, arrow,
  actionKeys, actionNames, skillHint, skillInput, skillTypes, lowGuardHint, motionExample, touchLayout,
} from './draw'
import { icon, keyboardButton } from './title'
import { activeMode, modeNames, labelFor, moveLabels } from '../engine/bindings'

export function tool(id: string, x: number, y: number, hot: boolean, w = 46, label = '') {
  panel(x, y, w, 44, hot ? '#fff48f' : '#8492c7', hot ? '#34325e' : '#080b2ce8', 6, 2)
  icon(id, x + (label ? 26 : w / 2), y + 22, label ? 2.25 : 2, false)
  if (label) txt(label, x + 49, y + 22, 21, hot ? yellow : white, 'left', w - 56, false, 1)
}
export function help(hover: string, seat?: number) {
  rect(0, 0, 1280, 720, '#000116ce')
  panel(163, 47, 954, 626, '#9fbdff', grad(47, 626, '#161a49', '#0c1033', '#070c25'), 11, 4)
  txt('按键说明', 209, 101, 36, white, 'left', 220, false, 1, 3)
  const touch = touchLayout.matches
  const arcade = !touch && activeMode === 'arcade'
  box(387, 86, 124, 34, '#263f70', 4)
  txt(modeNames[touch ? 'simple' : activeMode], 449, 103, 22, ice, 'center', 114, false, 1)
  if (!touch) {
    key(labelFor('help'), 658, 106, 66)
    txt('开关说明', 736, 105, 20, '#c6d5fd')
    keyboardButton(864, 83, 152, hover)
  }
  tool('close', 1043, 83, hover === 'close')
  rect(209, 139, 857, 3, '#687fbd')

  // Keep movement and defence separate from attack combinations.
  key(touch ? '防御' : labelFor('guard'), 218, 174, 77, ice)
  txt('按住防御', 311, 173, 24, ice, 'left', 142, false, 1)
  txt(touch ? '摇杆下推可蹲防' : lowGuardHint(), 432, 173, 21, white, 'left', 174)
  key(touch ? '摇杆' : moveLabels(), 625, 174, 132, ice)
  txt('走位', 770, 173, 22, white)
  key(touch ? '外圈' : labelFor('run'), 851, 174, 86, ice)
  txt('快跑', 950, 173, 22, white)
  rect(209, 207, 857, 2, '#394978')
  txt(touch ? '拳脚与跳跃' : '直接按', 230, 238, 23, ice, 'left', 240, false, 1)
  txt(touch ? '点按彩色技能键' : skillInput() + (arcade ? '（对手在右）' : ''), 620, 238, 23, yellow, 'left', 426, false, 1)
  for (let i = 0; i < 5; i++) {
    const y = 280 + i * 42
    if (i % 2 === 0) box(202, y - 20, 873, 40, '#334b8e52')
    const col = i === 4 ? yellow : i < 2 ? ice : '#d7bdff'
    if (touch) {
      key(actionNames[i], 230, y, 86, ice)
      txt(i === 4 ? '腾空' : '普通攻击', 340, y, 22, white)
    } else {
      key(actionKeys[i], 230, y, 76, ice)
      txt(actionNames[i], 340, y, 23, white)
    }
    rect(538, y - 12, 2, 24, '#455884')
    const single = !touch && i === 4
    const tint = touch ? ['#4cfbea', '#ffb56a', '#d29aff', '#ff799f', yellow][i] : col
    key(skillHint(i), 620, y, single ? 76 : 120, tint)
    if (single) txt('单按', 703, y, 18, yellow)
    txt(skillTypes[i], 770, y, 23, tint)
  }
  star(222, 493, 4, ice)
  txt(touch ? '点彩色图标直接出招，长按稀疏拳蓄力。算力满后点金色头像召唤。'
    : arcade ? '必杀一　' + motionExample() + '。松开快跑键，中间同时按住两个方向。'
    : '方向加拳脚可打出 16 种组合。连挨两击，按住后退或跳跃脱身。',
    244, 493, 22, white, 'left', 813)
  if (touch) {
    star(222, 524, 4, ice)
    txt('推着摇杆点拳脚可出方向招。连挨两击，按住后退或跳跃脱身。', 244, 524, 22, white, 'left', 813)
  } else {
    const note = arcade ? '换边后左右对调，实战提示会跟着变。' : labelFor('up') + ' 只用于跳跃。'
    txt('满槽后单按 ' + labelFor('summon') + ' 召唤伙伴。' + note, 244, 524, 22, yellow, 'left', 813)
    star(222, 524, 4, yellow)
  }
  star(222, 555, 4, '#ff976d')
  txt('受控 0.7 秒自动脱身，免控 1.5 秒。反击时仍然免控。', 244, 555, 22, '#ffdc89', 'left', 813)
  rect(209, 577, 858, 2, '#394978')
  if (touch) {
    txt('点「出招表」查看招式和冷却时间。', 218, 622, 23, ice)
    txt(seat !== undefined ? '联机对局不会暂停' : '训练场可以点招式试用', 1061, 622, 21, yellow, 'right')
    return
  }
  key(labelFor('pause'), 213, 623, 62)
  txt(seat !== undefined ? '离开' : '暂停', 285, 622, 20)
  key(labelFor('moves'), 352, 623, 62)
  txt('出招表', 424, 622, 20)
  key(labelFor('mute'), 513, 623, 62)
  txt('音效', 585, 622, 20)
  key(labelFor('full'), 655, 623, 62)
  txt('全屏', 727, 622, 20)
  if (seat !== undefined) {
    txt('联机对局不会暂停', 860, 622, 20, yellow)
    return
  }
  key(labelFor('dummy'), 797, 623, 62)
  txt('陪练', 869, 622, 20)
  key(labelFor('reset'), 938, 623, 62)
  txt('重置', 1010, 622, 20)
}
export const pauseItems = ['继续对战', '按键说明', '重新开始', '重选角色', '返回标题']
export const endItems = ['再来一局', '重选角色', '返回标题']
export const previewItems = ['下一位', '再看一次', '返回图鉴']
export function options(current: number, isPause: boolean, t: number, results = endItems) {
  if (isPause) {
    rect(0, 0, 1280, 720, '#01021bb9')
    panel(414, 101, 452, 517, '#89a0ea', grad(90, 512, '#192152', '#070e2c'), 9)
    en('PAUSE', 640, 162, 32, yellow, 'center', 331, 4)
  }
  const options = isPause ? pauseItems : results
  options.forEach((label, i) => {
    const on = current === i,
      x = isPause ? 474 : 780,
      y = isPause ? 218 + i * 73 : 456 + i * 66,
      w = isPause ? 332 : 320
    bevel(x, y, w, 54, on)
    txt(label, x + w / 2, y + 26, 26, on ? ink : white, 'center', 243, false, 1)
    if (on) arrow(x - 32 + Math.round(Math.sin(t * 0.13) * 3), y + 27, 1, 4)
  })
}
