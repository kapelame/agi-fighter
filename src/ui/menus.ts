import { c, rect, panel, box, ice, ink, white, yellow, txt, en, grad, key, star, bevel, arrow } from './draw'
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
  key('H', 847, 103, 35)
  txt('开关说明', 896, 102, 20, '#c6d5fd')
  tool('close', 1043, 83, hover === 'close')
  rect(209, 139, 857, 3, '#687fbd')
  const cols = [219, 488, 802]
  txt('操作', cols[0], 166, 23, '#afbded')
  txt('字母键', cols[1], 166, 23, ice)
  txt('备用键  ·  数字行', cols[2], 166, 23, '#ffa08b')
  const rows = [
    ['八向走位', 'W A S D', '↑ ← ↓ →'],
    ['快跑 / 跳跃', 'Shift 空格', 'Shift 0'],
    ['站防 / 蹲防', 'Q E', ', .'],
    ['轻拳 / 重拳', 'J K', '1 2'],
    ['轻脚 / 重脚', 'N M', '7 8'],
    ['专属必杀', 'U I', '4 5'],
    ['模型技能', 'Y L', '3 9'],
    ['召唤伙伴', 'O', '6'],
  ]
  rows.forEach(([desc, p1, p2], i) => {
    const y = 199 + i * 35
    if (i % 2 === 0) box(202, y - 16, 873, 34, '#334b8e52')
    txt(desc, cols[0], y, 22, i === 7 ? yellow : i === 1 || i === 2 ? ice : white)
    for (let j = 0; j < 2; j++) {
      const codes = (j === 0 ? p1 : p2).split(' ')
      const wide = i === 1
      codes.forEach((code, k) =>
        key(code, cols[1 + j] + k * (wide ? 100 : 54), y + 1, wide ? 86 : 38, j ? '#ffb4a3' : ice),
      )
    }
  })
  const tips = [
    '按住 Shift 配合方向快跑，双击左右冲刺。手机摇杆内圈走，外圈跑。',
    '后退可拉开距离。按住 Q 站防、E 蹲防。连挨两击，后退或跳跃脱身。',
    '方向 ＋ J / K / N / M 有 16 招。满算力按 O 召唤。打中蓄力中的对手可打断。',
  ]
  tips.forEach((tip, i) => {
    const y = 483 + i * 32
    star(222, y, 4, i === 2 ? yellow : ice)
    txt(tip, 242, y, 21, i === 2 ? yellow : white, 'left', 825)
  })
  rect(209, 573, 858, 2, '#394978')
  key('ESC', 213, 623, 58)
  txt(seat !== undefined ? '关闭 / 离开' : '暂停 / 返回', 285, 622, 20)
  key('C', 427, 623, 32)
  txt('出招表', 470, 622, 20)
  key('V', 567, 623, 32)
  txt('切换音效', 609, 622, 20)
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
