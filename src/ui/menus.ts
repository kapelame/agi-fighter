import {
  rect, panel, box, ice, ink, white, yellow, txt, en, grad, key, star, bevel, arrow,
  actionKeys, actionNames, skillHint, skillTypes, touchLayout,
} from './draw'
import { icon } from './title'

export function tool(id: string, x: number, y: number, hot: boolean, w = 46, label = '') {
  panel(x, y, w, 44, hot ? '#fff48f' : '#8492c7', hot ? '#34325e' : '#080b2ce8', 6, 2)
  icon(id, x + (label ? 26 : w / 2), y + 22, label ? 2.25 : 2, false)
  if (label) txt(label, x + 49, y + 22, 21, hot ? yellow : white, 'left', w - 56, false, 1)
}
export function help(hover: string, seat?: number) {
  rect(0, 0, 1280, 720, '#000116ce')
  panel(163, 47, 954, 626, '#9fbdff', grad(47, 626, '#161a49', '#0c1033', '#070c25'), 11, 4)
  txt('按键说明', 209, 101, 36, white, 'left', 220, false, 1, 3)
  en('CONTROLS', 383, 103, 18, ice)
  const touch = touchLayout.matches
  if (!touch) {
    key('H', 847, 103, 35)
    txt('开关说明', 896, 102, 20, '#c6d5fd')
  }
  tool('close', 1043, 83, hover === 'close')
  rect(209, 139, 857, 3, '#687fbd')

  // Lead with the two actions that must stay available on both layers.
  key(touch ? '防御' : '空格', 218, 174, 77, ice)
  txt('按住防御', 311, 173, 24, ice, 'left', 142, false, 1)
  txt(touch ? '摇杆下推可蹲防' : '加 S 或 ↓ 蹲防', 445, 173, 21, white)
  key(touch ? '摇杆' : 'WASD', 660, 174, 76, ice)
  txt('走位', 750, 173, 22, white)
  key(touch ? '外圈' : 'Shift', 846, 174, 86, ice)
  txt('快跑', 946, 173, 22, white)
  rect(209, 207, 857, 2, '#394978')
  txt(touch ? '直接点按' : '直接按', 230, 238, 23, ice, 'left', 240, false, 1)
  txt(touch ? '点「技能」后再点' : '按住 F 再按', 620, 238, 23, yellow, 'left', 426, false, 1)
  for (let i = 0; i < 5; i++) {
    const y = 280 + i * 42
    if (i % 2 === 0) box(202, y - 20, 873, 40, '#334b8e52')
    const col = i === 4 ? yellow : i < 2 ? ice : '#d7bdff'
    if (touch) {
      key(actionNames[i], 230, y, 86, ice)
      txt(i === 4 ? '腾空' : '普通攻击', 340, y, 22, white)
    } else {
      key(actionKeys[i], 230, y, 42, ice)
      txt(actionNames[i], 301, y, 23, white)
    }
    arrow(539, y, 1, 2, '#869ad7')
    key(skillHint(i), 620, y, touch ? 94 : 72, col)
    txt(skillTypes[i], 747, y, 23, col)
  }
  star(222, 502, 4, ice)
  txt(touch ? '从技能键滑到招式也能施放。跳跃键会变成召唤键。'
    : '方向加拳脚可打出 16 种组合。连挨两击，按住后退或跳跃脱身。',
    244, 502, 22, white, 'left', 813)
  if (touch) {
    star(222, 542, 4, ice)
    txt('推着摇杆点拳脚可出方向招。连挨两击，按住后退或跳跃脱身。', 244, 542, 22, white, 'left', 813)
  } else {
    txt('备用键    方向键走位    拳脚 1 / 2 / 7 / 8    技能 4 / 5 / 3 / 9    跳跃 0    召唤 6', 218, 542, 19, '#a7b9e7', 'left', 841)
  }
  rect(209, 573, 858, 2, '#394978')
  if (touch) {
    txt('点「出招表」查看招式和冷却时间。', 218, 622, 23, ice)
    txt(seat !== undefined ? '联机对局不会暂停' : '训练场可以点招式试用', 1061, 622, 21, yellow, 'right')
    return
  }
  key('ESC', 213, 623, 58)
  txt(seat !== undefined ? '关闭 / 离开' : '暂停 / 返回', 285, 622, 20)
  key('C', 427, 623, 32)
  txt('出招表', 470, 622, 20)
  key('V', 567, 623, 32)
  txt('切换音效', 609, 622, 20)
  key('B', 726, 623, 32)
  txt('全屏', 768, 622, 20)
  if (seat !== undefined) {
    txt('联机对局不会暂停', 860, 622, 20, yellow)
    return
  }
  key('T', 841, 623, 32)
  txt('陪练', 883, 622, 20)
  key('R', 968, 623, 32)
  txt('重置', 1010, 622, 20)
}
export const pauseItems = ['继续对战', '按键说明', '重新开始', '重选角色', '返回标题']
export const endItems = ['再来一局', '重选角色', '返回标题']
export function options(current: number, isPause: boolean, t: number) {
  if (isPause) {
    rect(0, 0, 1280, 720, '#01021bb9')
    panel(414, 101, 452, 517, '#89a0ea', grad(90, 512, '#192152', '#070e2c'), 9)
    en('PAUSE', 640, 162, 32, yellow, 'center', 331, 4)
  }
  const options = isPause ? pauseItems : endItems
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
