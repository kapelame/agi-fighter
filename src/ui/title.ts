import { activeMode, modeNames } from '../engine/bindings'
import {
  c,
  keyart,
  grad,
  box,
  poly,
  rect,
  txt,
  en,
  ink,
  star,
  bevel,
  panel,
  ice,
  yellow,
  key,
  arrow,
  white,
  lines,
  touchLayout,
} from './draw'
/** Draw the logo on a small integer grid to preserve the stepped contours when tilted. */
function logoArt() {
  const cvs = document.createElement('canvas')
  cvs.width = 220
  cvs.height = 68
  const ctx = cvs.getContext('2d')!,
    p = new Map<number, number>()
  let offset = 0
  const shape = (s: number[], v = 1) => {
    for (let y = 0; y < 38; y++)
      for (let x = 0; x < 178; x++) {
        let inside = false
        for (let i = 0, j = s.length - 2; i < s.length; j = i, i += 2) {
          if (
            s[i + 1] > y !== s[j + 1] > y &&
            x < ((s[j] - s[i]) * (y - s[i + 1])) / (s[j + 1] - s[i + 1]) + s[i]
          )
            inside = !inside
        }
        if (inside) {
          let pt = x + offset + 18 - Math.floor(y * 0.245) + 220 * (y + 20 - Math.floor(x * 0.069))
          if (v) p.set(pt, y)
          else p.delete(pt)
        }
      }
  }
  // Three italic slab letters
  shape([0, 36, 7, 5, 10, 3, 26, 3, 29, 6, 34, 36, 23, 36, 22, 29, 12, 29, 11, 36])
  shape([13, 22, 16, 10, 19, 10, 21, 22], 0)
  offset = 4
  shape([
    32, 27, 34, 8, 39, 3, 62, 3, 61, 11, 44, 11, 43, 13, 42, 26, 44, 28, 52, 28, 52, 23, 47, 23, 47, 17, 63, 17,
    62, 32, 58, 36, 37, 36, 32, 32,
  ])
  offset = 6
  shape([65, 3, 85, 3, 84, 10, 80, 10, 79, 29, 83, 29, 83, 36, 63, 36, 63, 29, 68, 29, 69, 10, 65, 10])
  // 格
  offset = 11
  shape([
    93, 1, 99, 1, 99, 7, 104, 7, 104, 12, 99, 12, 105, 19, 102, 24, 99, 21, 99, 37, 92, 37, 93, 23, 87, 31, 86,
    22, 92, 12, 87, 12, 87, 7, 93, 7,
  ])
  shape([
    110, 0, 118, 0, 116, 3, 128, 3, 128, 9, 121, 15, 130, 18, 128, 24, 116, 19, 104, 24, 102, 18, 111, 15, 108,
    12, 105, 15, 103, 8,
  ])
  shape([112, 8, 122, 8, 116, 12], 0)
  shape([106, 23, 127, 23, 127, 37, 120, 37, 120, 36, 113, 36, 113, 37, 106, 37])
  shape([113, 28, 120, 28, 120, 32, 113, 32], 0)
  // 斗
  offset = 13
  shape([137, 1, 149, 5, 148, 11, 135, 7])
  shape([135, 10, 148, 14, 146, 20, 133, 16])
  shape([
    153, 0, 161, 0, 161, 19, 173, 18, 172, 25, 161, 26, 161, 37, 153, 37, 153, 27, 131, 29, 132, 22, 153, 20,
  ])
  const fill = (v: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(v % 220, Math.floor(v / 220), 1, 1)
  }
  function expand(a: number[], r: number) {
    const out = new Set<number>()
    for (let k of a)
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + r) out.add(k + j * 220 + i)
    return [...out]
  }
  let pts = [...p.keys()]
  const edge = expand(pts, 2)
  for (let k of expand(edge, 2)) {
    for (let l = 0; l <= 5; l++) fill(k + l * 220 - l, '#050524')
    fill(k, k % 220 < 109 ? '#ff6b1b' : '#066bff')
  }
  for (let k of edge)
    for (let j = 6; j >= 0; j--)
      fill(k + j * 220 - j, j < 3 ? '#0b071e' : k % 220 < 109 ? '#971434' : '#17238a')
  const fire = [
    '#ffffde',
    '#fff59c',
    '#ffea4e',
    '#ffdb28',
    '#ffc20e',
    '#ffab08',
    '#ff8a0b',
    '#ff6716',
    '#ff4524',
    '#ff3744',
  ]
  const frost = [
    '#fff',
    '#fff',
    '#fff',
    '#f4fdff',
    '#b9faff',
    '#43e8ff',
    '#14cdff',
    '#00acff',
    '#3287ff',
    '#3266fb',
  ]
  for (let [k, y] of p) {
    const warm = k % 220 < 109
    let col = (warm ? fire : frost)[Math.floor(y / 4)]
    if (!p.has(k + 220) || !p.has(k + 1)) col = warm ? '#e83c16' : '#0063e4'
    if (!p.has(k - 220) || !p.has(k - 1)) col = warm ? '#fffdac' : '#fff'
    if (!p.has(k - 220) && y < 12) col = '#ffffff'
    fill(k, col)
  }
  return cvs
}
export const logo = logoArt()
const bits: Record<string, string[]> = {
  cpu: [
    '..b.b.b.b..',
    '.bbbbbbbbb.',
    'bbwwwwwwwbb',
    '.bwbbbbbwb.',
    'bbwbwwwbwbb',
    '.bwbwwwbwb.',
    'bbwbwwwbwbb',
    '.bwbbbbbwb.',
    'bbwwwwwwwbb',
    '.bbbbbbbbb.',
    '..b.b.b.b..',
  ],
  keyboard: [
    '.bbbbbbbbbbbbb.',
    'bwwwwwwwwwwwwwb',
    'bwkwkwkwkwkwkwb',
    'bwwwwwwwwwwwwwb',
    'bwkwkwkwkwkwkwb',
    'bwwwwwwwwwwwwwb',
    'bwkyyyyyyyyykwb',
    'bwwwwwwwwwwwwwb',
    '.bbbbbbbbbbbbb.',
  ],
  pad: [
    '..kkkkkkkkk..',
    '.kwwwwwwwwwk.',
    'kwwbbbbbbbwwk',
    'kwbbybbbbpbbk',
    'kbyyybbbpbbbk',
    'kbbbybbwbbwbk',
    'kbbkkkkkkkbbk',
    'kbk.......kbk',
    '.k.........k.',
  ],
  duo: [
    '..bbb...ppp..',
    '.bwwwb.pwwwp.',
    '.bwwwb.pwwwp.',
    '.bbbbbp.pppp.',
    '..bbb...ppp..',
    '.............',
    '.bbbbb.ppppp.',
    'bwwbbbbppwwwp',
    'bwbbbbbbpppwp',
    'bbbbbbbbppppp',
  ],
  globe: [
    '....wwwww....',
    '..ww..w..ww..',
    '.w..b.w.b..w.',
    '.w..b.w.b..w.',
    'wwwwwwwwwwwww',
    'w..b..w..b..w',
    'w..b..w..b..w',
    'w..b..w..b..w',
    'bbbbbbbbbbbbb',
    '.b..b.b.b..b.',
    '.b..b.b.b..b.',
    '..bb..b..bb..',
    '....bbbbb....',
  ],
  bag: [
    '....wwww....',
    '.....ww.....',
    '....w..w....',
    '...kkkkkk...',
    '..kwpppppk..',
    '..kwpppppk..',
    '..krrrrrrk..',
    '..kwpppppk..',
    '..kwpppprk..',
    '..kppppprk..',
    '...kkkkkk...',
  ],
  book: [
    '.bbbbbbbbbb.',
    'bwwwwwwwwwwb',
    'bbybbbbbbbwb',
    'bbybwwwwwbwb',
    'bbybbbbbbbwb',
    'bbybbbbbbbwb',
    'bbybbbbbbbwb',
    'bwwwwwwwwwbb',
    'bwwwwwwwwwwb',
    '.bbbbbbbbbb.',
  ],
  volume: [
    '....w......',
    '...ww..w...',
    '..www...w..',
    'wwwww.w..w.',
    'wwwww..w.w.',
    'wwwww..w.w.',
    'wwwww..w.w.',
    'wwwww.w..w.',
    '..www...w..',
    '...ww..w...',
    '....w......',
  ],
  mute: [
    '....w......',
    '...ww......',
    '..www......',
    'wwwww..w..w',
    'wwwww...ww.',
    'wwwww...ww.',
    'wwwww..w..w',
    '..www......',
    '...ww......',
    '....w......',
  ],
  full: [
    'wwww...wwww',
    'wwww...wwww',
    'ww.......ww',
    'ww.......ww',
    '...........',
    '...........',
    '...........',
    'ww.......ww',
    'ww.......ww',
    'wwww...wwww',
    'wwww...wwww',
  ],
  close: [
    'ww.......ww',
    'www.....www',
    '.www...www.',
    '..www.www..',
    '...wwwww...',
    '....www....',
    '...wwwww...',
    '..www.www..',
    '.www...www.',
    'www.....www',
    'ww.......ww',
  ],
  pause: [
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
    'wwww..wwww',
  ],
  back: [
    '....ww.....',
    '...ww......',
    '..ww.......',
    '.ww........',
    'wwwwwwwwwww',
    'wwwwwwwwwww',
    '.ww........',
    '..ww.......',
    '...ww......',
    '....ww.....',
  ],
}
export function icon(id: string, x: number, y: number, z = 2, dark = false) {
  const rows = bits[id],
    pal: Record<string, string> = {
      b: '#53ccff',
      w: '#fffdea',
      p: '#ff6d70',
      r: '#c93355',
      k: '#090826',
      y: '#ffcd26',
    }
  if (dark)
    Object.assign(pal, { b: '#131433', w: '#fff387', p: '#131433', r: '#514349', k: '#131433', y: '#514349' })
  for (let r = 0; r < rows.length; r++)
    for (let j = 0; j < rows[r].length; j++) {
      if (rows[r][j] !== '.')
        rect(x + z * (j - rows[0].length / 2), y + z * (r - rows.length / 2), z, z, pal[rows[r][j]])
    }
}
// Network matches use the same entry point for one-on-one and team rooms.
export const modeIds = [4, 0, 2, 3]
export const menus = [
  ['联机对战', '2-4P', 'globe'],
  ['人机对战', '1P VS AI', 'cpu'],
  ['训练场', 'TRAINING', 'bag'],
  ['角色图鉴', 'GALLERY', 'book'],
]
export const rowY = (i: number) => 301 + i * 83
export function keyboardButton(x: number, y: number, w: number, hover: string) {
  const hot = hover === 'key-settings'
  panel(x, y, w, 44, hot ? '#fff48f' : '#8492c7', hot ? '#34325e' : '#080b2ce8', 6, 2)
  icon('keyboard', x + 26, y + 22, 2)
  txt('键位设置', x + 49, y + 22, 21, hot ? yellow : white, 'left', w - 56, false, 1)
  if (w > 200) {
    rect(x + 146, y + 10, 2, 24, '#485379')
    txt(modeNames[activeMode], x + 163, y + 22, 20, ice, 'left', w - 176, false, 1)
  }
}
// The two banners sit below the faces and leave the menu's tap area clear.
function teamMark(open: boolean) {
  const accent = open ? ice : '#ffae4d'
  const edge = open ? '#006ee7' : '#d52b25'
  c.save()
  c.translate(open ? 189 : 1091, 646)
  c.rotate(open ? -0.055 : 0.055)
  c.transform(1, 0, -0.18, 1, 0, 0)
  const dir = open ? 1 : -1
  poly([-215 * dir, -24, 117 * dir, -24, 150 * dir, 27, -215 * dir, 27], '#050720d9')
  rect(-132, 22, 264, 6, edge)
  rect(-112, 22, 224, 3, accent)
  for (let i = 0; i < 3; i++) rect(dir * (105 + i * 12) - 3, -16, 6, 28, i === 2 ? edge : accent)
  txt(open ? '开源阵营' : '闭源阵营', 0, -2, 40, grad(-19, 36, white, white, accent), 'center', 182, false, 2, 4)
  c.restore()
}
export function title(t: number, current: number, hover = '') {
  c.drawImage(keyart, 0, 0, 1280, 720)
  for (let i = 0; i < 62; i++) {
    let side = i % 2
    let u = (i * 7.39 + t * 0.0035) % 1,
      x = 120 + ((i * i * 93) % 405) + u * 55,
      y = 716 - ((i * 93) % 540) - u * 154
    c.globalAlpha = Math.sin(u * Math.PI) * 0.95
    rect(side ? 1280 - x : x, y, (i % 3) * 2 + 2, (i % 2) * 2 + 3, side ? '#ffcf53' : '#4bfaff')
  }
  c.globalAlpha = 1
  teamMark(true)
  teamMark(false)
  c.drawImage(logo, 399, 58, 492, 152)
  const flicker = Math.max(0, Math.sin(t * 0.04))
  star(686, 90, Math.floor(4 + 3 * flicker), 'white')
  star(456, 109, Math.floor(6 - 4 * flicker), 'white')
  star(830, 149, Math.floor(3 + 2 * Math.cos(t * 0.06)), white)
  for (let j = 0; j < 3; j++) {
    let w = 26 - 7 * j
    rect(474 - w, 228 + j * 6, w, 3, ['#fff475', '#ffb332', '#ff7442'][j])
    rect(806, 228 + j * 6, w, 3, ['#80f8ff', '#23ceff', '#4476ff'][j])
  }
  c.save()
  c.translate(640, 235)
  c.transform(1, -0.008, -0.16, 1, 0, 0)
  en('AGI FIGHTER', 0, 2, 27, '#34559f', 'center', 328, 4)
  en('AGI FIGHTER', 0, -1, 27, white, 'center', 328)
  c.restore()
  menus.forEach(([label, sub, id], i) => {
    let on = i === current,
      y = rowY(i),
      w = on ? 356 : 338,
      x = 640 - w / 2
    if (on) {
      c.save()
      c.shadowColor = '#ff731e'
      c.shadowBlur = 22
      box(x + 4, y + 2, w - 8, 60, yellow)
      c.restore()
    }
    const online = id === 'globe'
    if (online && !on) {
      panel(x, y, w, 62, ice, grad(y, 62, '#145481', '#09335d', '#10204c'), 7, 3)
      rect(x + 8, y + 3, w - 16, 3, '#99fdff44')
      rect(x + 6, y + 55, w - 12, 5, '#051737')
      rect(x + 9, y + 59, w - 18, 3, '#3393d6')
    } else bevel(x, y, w, 62, on)
    if (on) {
      lines(x + 6, y + 6, 39, 48, '#fffacf44')
      lines(x + w - 45, y + 6, 39, 48, '#fffacf44')
      for (let k of [-1, 1]) {
        let ax = 640 + k * (164 + Math.floor(Math.sin(t * 0.12) * 2))
        arrow(ax, y + 32, -k, 3, '#fff581')
        arrow(ax, y + 30, -k, 3, '#a84213')
          }
    }
    icon(id, 506, y + 30, 3, on)
    txt(label, 548, y + 30, 30, on ? ink : online ? '#b9ffff' : white, 'left', 134, false, 1)
    if (online) {
      for (let j = 0; j < 3; j++) {
        const lit = Math.floor(t / 12) % 9 >= j
        rect(682 + j * 6, y + 35 - j * 5, 4, 6 + j * 5, on ? ink : lit ? ice : '#3380a7')
      }
    }
    en(sub, 787, y + 31, online ? 18 : 14, on ? '#6b3307' : online ? ice : '#98c9ff', 'right', 107)
  })
  const tone = '#e3eaff'
  box(484, 670, 312, 42, '#080621da', 8)
  if (touchLayout.matches) {
    txt('简单模式', 557, 690, 23, ice, 'center')
    rect(618, 680, 2, 21, '#5c6b9e')
    txt('点按选择玩法', 701, 690, 22, tone, 'center')
    return
  }
  key('↑', 501, 687, 27, tone)
  key('↓', 534, 687, 27, tone)
  txt('选择', 572, 686, 22, tone)
  key('ENTER', 648, 687, 74, tone)
  txt('确认', 733, 686, 22, tone)
  keyboardButton(186, 19, 260, hover)
}
