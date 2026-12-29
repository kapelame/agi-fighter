import { c, rect, poly, en, txt, panel, ice, rose, yellow, white, ink, grad, key, keyFace, keySpan, keyboardSkill, box, star, actionNames } from './draw'
import { drawFace } from '../art/fighters'
import { drawSummonFace } from '../art/summons'
import { summons } from '../data/summons'
import { passives, passiveWindowFrames } from '../data/passives'
import type { Special } from '../data/fighters'
import { controlLimit, immunityDuration, skillCooldowns, type Battle, type Player } from '../engine/battle'
import { activeMode, comboLabel, defaults, labelFor } from '../engine/bindings'
import { activePair } from './active-pair'
import { chargeLabel } from './charge'

// Hand-drawn 12×12 glyphs. Each ability has its own compact name so the four
// buttons remain in a stable reading order on a shared keyboard and on mobile.
const glyphs = {
  branch: [
    '  xxx       ',
    ' xwwwx      ',
    ' xwxwx  xxx ',
    ' xwwwx xwwwx',
    '  xxx  xwxwx',
    '   wx  xwwwx',
    '   wx   xwx ',
    '   xwwwwwx  ',
    '  xxx       ',
    ' xwwwx      ',
    ' xwxwx      ',
    '  xxx       ',
  ],
  frame: [
    'wwww    wwww',
    'w          w',
    'w  xxxxxx  w',
    'w  x    x  w',
    '   x ww x   ',
    '   x ww x   ',
    '   x    x   ',
    '   xxxxxx   ',
    'w          w',
    'w   xxxx   w',
    'w          w',
    'wwww    wwww',
  ],
  go2: [
    '            ',
    '          xx',
    '  xxxxxxxwwx',
    ' xwwwwwwwxxx',
    ' xwwxxxxwx  ',
    '  xx  xxxx  ',
    ' xx x  x ww ',
    'x   x xx  wx',
    'xx   xx  xx ',
    ' wx  wx x   ',
    '  w  x      ',
    '            ',
  ],
  heart: [
    '            ',
    '  xxx  xxx  ',
    ' xwwwxxwwwx ',
    ' xwwwwwwwwx ',
    ' xwwwwwwwwx ',
    ' xwwwwwwwwx ',
    '  xwwwwwwx  ',
    '   xwwwwx   ',
    '    xwwx    ',
    '     xx     ',
    '            ',
    '            ',
  ],
  bolt: [
    '        xxx ',
    '       xwwx ',
    '      xwwx  ',
    '     xwwx   ',
    '    xwwx    ',
    '   xwwwwwwxx',
    '  xxxxxwwxx ',
    '      xwx   ',
    '     xwx    ',
    '    xwx     ',
    '   xx       ',
    '  x         ',
  ],
  star: [
    '     x      ',
    '     xx  x  ',
    '    xwx     ',
    '    xwwx    ',
    '  xxwwwxx   ',
    'xxwwwwwwwxxx',
    '  xxwwwxx   ',
    '    xwwx    ',
    ' x   xwx    ',
    '     xwx    ',
    '      x     ',
    '      x     ',
  ],
  fist: [
    '   xx xx    ',
    ' xwwwxwwxx  ',
    'xwxxxwxxwwx ',
    'xwxwwxwxxwxx',
    'xxxwwxwxxwwx',
    '  xxxwxxxxx ',
    ' xxwwwxxxx  ',
    ' xxxwxxxx   ',
    '  xxxxxx    ',
    '   xxxxx    ',
    '   xxx      ',
    '  xx        ',
  ],
  shot: [
    '        xxx ',
    '      xxwwwx',
    '     xxwwxwx',
    '   xxxwwxwwx',
    '  xx xxwwwxx',
    ' x xxxxxxxx ',
    '  xxx xxx   ',
    ' xx xx x    ',
    ' x xx x     ',
    'x xx x      ',
    ' xx         ',
    ' x          ',
  ],
  guard: [
    '     xx     ',
    '  xxxwwxxx  ',
    'xwwwwwwwwwwx',
    'xwxxxxxx xxw',
    'xwxxxxxx xxw',
    'xwxxxxxx xxw',
    'xwxxxxx  xxw',
    ' xwxxxx  xw ',
    ' xwxxxx  xw ',
    '  xwwx  ww  ',
    '    xwwwx   ',
    '     xx     ',
  ],
  sweep: [
    '      xxx   ',
    '   xxwwwxxxx',
    '  xwwxx     ',
    ' xwwx       ',
    'xwwx   xxx  ',
    'xwx  xwwxxxx',
    'xwx xwx     ',
    'xwx wx      ',
    'xwx xx      ',
    ' xx  x      ',
    '  x   x     ',
    '   x        ',
  ],
  sound: [
    '        x   ',
    '      x  x  ',
    '       w  x ',
    '    xx  w  x',
    '  xxwx  w  x',
    'xwwwxx  w  x',
    'xwwwxx  w  x',
    '  xxwx  w  x',
    '    xx  w  x',
    '       w  x ',
    '      x  x  ',
    '        x   ',
  ],
  clock: [
    '    xxxx    ',
    '  xxwwwwxx  ',
    ' xw  w   wx ',
    ' xw  w   wx ',
    'xw   w    wx',
    'xw   w    wx',
    'xw   www  wx',
    'xw     x  wx',
    ' xw      wx ',
    ' xw      wx ',
    '  xxwwwwxx  ',
    '    xxxx    ',
  ],
  aim: [
    '     ww     ',
    '   xxwwxx   ',
    '  x  ww  x  ',
    ' x        x ',
    ' x        x ',
    'www  xx  www',
    'www  xx  www',
    ' x        x ',
    ' x        x ',
    '  x  ww  x  ',
    '   xxwwxx   ',
    '     ww     ',
  ],
  cards: [
    '    xxxxxxx ',
    '    x     x ',
    '  xxxxxxx x ',
    '  x     x x ',
    'wwwwwww x x ',
    'w     w x x ',
    'w www w x x ',
    'w     w x x ',
    'w xxx w xxx ',
    'w     w x   ',
    'w     wxx   ',
    'wwwwwww     ',
  ],
  cross: [
    '            ',
    '    xxxx    ',
    '    xwwx    ',
    '    xwwx    ',
    'xxxxxwwxxxxx',
    'xwwwwwwwwwwx',
    'xwwwwwwwwwwx',
    'xxxxxwwxxxxx',
    '    xwwx    ',
    '    xwwx    ',
    '    xxxx    ',
    '            ',
  ],
  wave: [
    '         x  ',
    '  x      wx ',
    '  w  x   ww ',
    ' xx  w   wwx',
    ' xx  wx  wwx',
    ' xx  wwwwx x',
    ' ww  wwxx  x',
    ' ww  xx   x ',
    ' ww xx   x  ',
    ' wwxx   x   ',
    ' wxx        ',
    ' x          ',
  ],
}
const colors = [
  ['#4cfbea', '#206da5', '#073357'],
  ['#ffb56a', '#cd4233', '#5b1c29'],
  ['#d29aff', '#6846e0', '#331c57'],
  ['#ff799f', '#c13385', '#51173e'],
]
export const skills: Record<Special['technique'], [string, keyof typeof glyphs]> = {
  funding: ['融资弹', 'shot'],
  uppercut: ['升龙', 'fist'],
  agree: ['说得对', 'sound'],
  research: ['引用风暴', 'cards'],
  constitution: ['护盾', 'guard'],
  beam: ['射线', 'bolt'],
  rewind: ['回档', 'clock'],
  compact: ['压缩', 'cards'],
  go: ['神之一手', 'aim'],
  fold: ['折叠投', 'fist'],
  banana: ['换皮', 'wave'],
  veo: ['首尾帧', 'cards'],
  blink: ['闪步', 'bolt'],
  moe: ['稀疏拳', 'fist'],
  busy: ['503', 'clock'],
  reason: ['深思', 'star'],
  rhythm: ['连踢', 'sweep'],
  scroll: ['重压', 'cards'],
  needle: ['捞针', 'aim'],
  slides: ['成稿', 'cards'],
  chain: ['锁链', 'wave'],
  shoulder: ['铁山靠', 'fist'],
  delivery: ['点外卖', 'cross'],
  cursor: ['拖拽', 'aim'],
  shadows: ['影袭', 'sweep'],
  sonic: ['声波', 'sound'],
  laugh: ['笑场', 'wave'],
  longtake: ['一镜到底', 'aim'],
  react: ['反击', 'guard'],
  tree: ['光刃', 'sweep'],
  mesh: ['建模墙', 'guard'],
  packet: ['红包雨', 'cards'],
  reward: ['连打', 'fist'],
  car: ['冲撞', 'bolt'],
  vacuum: ['清扫', 'sweep'],
  decode: ['预测斩', 'star'],
  swipeUp: ['上划', 'fist'],
  okr: ['赛马', 'heart'],
  boostFeed: ['加热', 'bolt'],
  seedance: ['分镜斩', 'cards'],
  mergeRain: ['PR 雨', 'branch'],
  prune: ['删代码', 'sweep'],
  reviewGate: ['门禁', 'guard'],
  rollbackPatch: ['回滚斩', 'heart'],
  labelBox: ['标注框', 'frame'],
  poach: ['挖角', 'cards'],
  delegate: ['接管', 'clock'],
  vmBurst: ['三开', 'shot'],
  go2: ['机器狗', 'go2'],
  flipKick: ['空翻踢', 'sweep'],
  servo: ['冲肩', 'fist'],
  g1Drive: ['震地', 'wave'],
}
const icons = new Map<string, HTMLCanvasElement>()
export function icon(shape: keyof typeof glyphs, slot: number) {
  const id = shape + slot
  const existing = icons.get(id)
  if (existing) return existing
  const tile = document.createElement('canvas')
  tile.width = tile.height = 36
  const g = tile.getContext('2d')!
  const [light, mid, dark] = colors[slot]
  const bg = g.createLinearGradient(0, 0, 36, 36)
  bg.addColorStop(0, mid)
  bg.addColorStop(0.83, dark)
  g.fillStyle = bg
  g.fillRect(0, 0, 36, 36)
  for (let y = 0; y < 36; y += 4) {
    g.fillStyle = '#02041828'
    g.fillRect(0, y, 36, 2)
  }
  for (const shade of [true, false]) {
    glyphs[shape].forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === ' ') continue
        g.fillStyle = shade ? ink : row[x] === 'x' ? light : white
        g.fillRect(6 + x * 2, 6 + y * 2 + (shade ? 2 : 0), 2, 2)
      }
    })
  }
  icons.set(id, tile)
  return tile
}

const numericKeys = {
  ...defaults, lp: 'Digit1', hp: 'Digit2', lk: 'Digit7', hk: 'Digit8', summon: 'Digit6',
  a: 'Digit4', b: 'Digit5', c: 'Digit3', d: 'Digit9',
}
function skillsBar(p: Player, alt: boolean, live: boolean, right: boolean, controlled: boolean) {
  const x0 = right ? 783 : 23
  const locked = p.banned || !!p.silence
  p.data.specials.forEach((move, i) => {
    const x = x0 + i * 120
    const [label, shape] = skills[move.technique]
    const [accent] = colors[i]
    const cd = p.cooldowns[i]
    const active = live && p.skill === move
    const charge = active && chargeLabel(p)
    const lit = !locked && (active || (live && cd === 0 && p.meter >= move.cost))
    const tint = charge ? yellow : active ? white : lit ? accent : '#666e93'
    const bind = !controlled ? '1234'[i] : alt ? comboLabel(numericKeys, i, activeMode, p.dir) : keyboardSkill(i, p.dir)
    const wide = controlled && keySpan(bind) > 50
    panel(x, 657, 114, 52, tint, active ? colors[i][2] : '#111633', 5, 2)
    rect(x + 6, 660, 102, 1, lit ? accent + '90' : '#485171')
    box(x + 5, 663, 40, 40, ink, 3)
    c.save()
    c.globalAlpha = cd || charge ? 0.22 : lit ? 1 : 0.44
    c.drawImage(icon(shape, i), x + 7, 665)
    c.restore()
    if (charge) {
      txt(charge, x + 25, 682, 18, yellow, 'center', 36, false, 1, 2)
      rect(x + 7, 697, 36, 3, '#36435c')
      rect(x + 7, 697, 36 * p.chargeProgress, 3, yellow)
    } else if (locked) {
      txt('封', x + 25, 684, 19, '#ffbacb', 'center', 34, false, 1, 2)
    } else if (cd > 0) {
      const left = Math.ceil(cd / 6) / 10
      rect(x + 7, 697, 36, 3, '#36435c')
      rect(x + 7, 697, 36 * Math.max(0, 1 - cd / (move.cooldown ?? skillCooldowns[i])), 3, accent)
      en(left.toFixed(1), x + 25, 683, 11, white, 'center', 36, 2)
    }
    const width = wide ? 62 : 36
    if (controlled) box(x + 47, 663, width, 20, active ? yellow : lit ? accent : '#a2adcc', 3)
    keyFace(bind, x + 47 + width / 2, 673, width - 4, controlled ? ink : '#b9c2eb', 10)
    if (wide) {
      if (!charge && !locked && !cd) {
        rect(x + 7, 689, 36, 14, '#070720dd')
        txt(move.cost + '%', x + 25, 696, 15, lit ? white : '#adb7d9', 'center', 34)
      }
    } else txt(move.cost + '%', x + 109, 673, 16, lit ? white : '#adb7d9', 'right', 24)
    txt(label, x + 78, 694, 18, lit ? white : '#a8b5d5', 'center', 60)
  })
}

function energy(
  p: Player,
  t: number,
  alt: boolean,
  live: boolean,
  controlled: boolean,
  lane = p.index,
  tag = '',
) {
  if (document.body.classList.contains("mobile-fight")) return
  const mirror = !!lane
  const ally = (p.ally?.hp ?? 0) > 0
  const retiring = p.ally?.pose === 'ko'
  const locked = p.banned || !!p.silence
  const ready = live && p.meter >= 100 && !locked && !p.assist && !ally && !retiring
  const side = mirror ? 'right' : 'left'
  const accent = p.index % 2 ? rose : ice
  const col = ready ? yellow : accent
  const model = summons[p.id]
  const shortcut = alt ? comboLabel(numericKeys, 4) : labelFor('summon')
  const keyWidth = controlled ? keySpan(shortcut, 52, 85) : 0
  c.save()
  if (mirror) {
    c.translate(1280, 0)
    c.scale(-1, 1)
  }
  box(20, 622, 480, 32, '#080724ec', 5)
  const start = 202 + (tag ? 39 : 0) + Math.max(0, keyWidth - 52)
  const width = 405 - start
  box(start - 2, 630, width + 4, 16, '#677796', 3)
  rect(start, 632, width, 12, '#202154')
  rect(
    start,
    632,
    (width * p.meter) / 100,
    12,
    ready
      ? grad(632, 12, '#fffcd6', '#ffe33b', '#fa851c')
      : grad(632, 12, '#eefaff', accent, accent === rose ? '#d62f63' : '#177ffe'),
  )
  for (let j = 1; j < 4; j++) rect(start + (width * j) / 4 - 1, 631, 2, 14, '#07062599')
  c.restore()
  const x = (mirror ? 1252 : 28) + (tag ? (mirror ? -39 : 39) : 0)
  if (tag) en(tag, mirror ? 1236 : 44, 638, 12, accent, 'center', 34)
  if (controlled) {
    const cap = mirror ? x - keyWidth : x
    if (ready) {
      box(cap, 626, keyWidth, 24, yellow, 3)
      keyFace(shortcut, cap + keyWidth / 2, 638, keyWidth - 6, ink)
    } else key(shortcut, cap, 638, keyWidth, col)
  }
  const nameX = x + (mirror ? -1 : 1) * (controlled ? keyWidth + 8 : 0)
  if (ready) txt('召唤就绪', nameX, 638, 21, t % 36 < 24 ? yellow : white, side, 106, false, 1)
  else {
    const hint = !p.hp ? '已退场' : p.banned ? '封号中' : p.silence ? '沉默中'
      : retiring ? '退场中' : ally || p.assist ? '协战中' : model.name
    txt(hint, nameX, 638, 20, locked ? '#ff899b' : ally ? model.color : white, side, controlled ? 106 : 160, false, 0, 1)
  }
  en(Math.floor(p.meter) + '%', mirror ? 788 : 492, 638, 16, col, mirror ? 'left' : 'right', 76, 2)
  skillsBar(p, alt, live, mirror, controlled)
}

// The large cinematic portraits contain single-pixel highlights. Downsample
// once to avoid aliasing when those portraits are used as tiny life badges.
const badges = new Map<number, HTMLCanvasElement>()
export function badge(id: number) {
  const cached = badges.get(id)
  if (cached) return cached
  const image = document.createElement('canvas')
  image.width = image.height = 160
  const g = image.getContext('2d', { alpha: false, willReadFrequently: true })!
  g.imageSmoothingEnabled = false
  g.fillStyle = '#211d43'
  g.fillRect(0, 0, 160, 160)
  drawSummonFace(g, id, -8, -10, 176, 1)
  const src = g.getImageData(0, 0, 160, 160).data
  const dst = g.createImageData(40, 40)
  for (let i = 0; i < 1600; i++) {
    const start = 16 * ((i % 40) + 160 * Math.floor(i / 40))
    for (let channel = 0; channel < 3; channel++) {
      let value = 0
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) value += src[start + y * 640 + x * 4 + channel]
      dst.data[i * 4 + channel] = Math.round(value / 16)
    }
    dst.data[i * 4 + 3] = 255
  }
  image.width = image.height = 40
  g.putImageData(dst, 0, 0)
  badges.set(id, image)
  return image
}

function allyGauge(p: Player) {
  const model = summons[p.id]
  const hp = p.hp / p.maxHp
  const right = !!p.index
  const tint = hp <= 0 ? '#9993b4' : model.color
  c.save()
  if (right) {
    c.translate(1280, 0)
    c.scale(-1, 1)
  }
  poly([98, 84, 489, 84, 474, 117, 98, 117], ink)
  box(250, 92, 134, 17, '#33344f', 3)
  if (hp > 0) {
    rect(252, 94, 130 * hp, 13, grad(94, 13, white, tint, '#3478da'))
    for (let j = 1; j < 4; j++) rect(251 + (130 * j) / 4, 94, 2, 13, '#0909266c')
  }
  panel(89, 79, 44, 44, tint, '#211d43', 4, 2)
  c.drawImage(badge(p.id), 91, 81)
  c.restore()
  txt(model.name, right ? 1139 : 141, 101, 18, tint, right ? 'right' : 'left', 104)
  en(
    hp <= 0 ? 'OUT' : Math.ceil(p.hp) + '/' + p.maxHp,
    right ? 891 : 389,
    101,
    11,
    white,
    right ? 'right' : 'left',
    80,
  )
}

// Only time-limited buffs use a clock. Stacks (RL ×n), single-use armour
// and predictions survive until consumed or interrupted.
type StatusPlayer = Player & Partial<Record<'fracture' | 'slow' | 'jam', number>>
const countdown: Record<string, keyof StatusPlayer> = {
  高韧: 'resolveBuff',
  免控: 'controlGuard',
  破甲: 'fracture',
  减速: 'slow',
  封能: 'jam',
  脱身保护: 'protection',
  沉默: 'silence',
  法典护甲: 'ward',
  附和: 'agree',
  缓存: 'busy',
  回档: 'rewind',
  思考: 'thinking',
  待取餐: 'coffee',
  咖啡因: 'caffeine',
  笑场: 'laugh',
  '3D 墙': 'mesh',
  定身: 'root',
  'Z 易伤': 'mark',
  算力吞噬: 'drain',
  双瞳同步: 'haste',
  流量加热: 'feedBoost',
  后台接管: 'delegate',
  助手护盾: 'museShield',
  带薪干饭: 'meal',
  代打中: 'follow',
  回放中: 'assist',
  太极反弹: 'reflect',
  超频: 'pro',
}
function duration(b: Battle, p: StatusPlayer, st: string) {
  if (st === '宪法护盾') {
    const shield = b.effects.find((e) => e.kind === 'shield' && e.owner === p.index)
    return shield ? Math.max(0, shield.life - shield.age) : 0
  }
  const value = p[countdown[st]]
  return typeof value === 'number' ? value : 0
}
function statusColor(st: string) {
  if (st === '后退或跳跃脱身') return yellow
  if (st === '高韧') return '#93ffd3'
  if (st === '免控') return '#ffe579'
  return ['封号中', '沉默', '定身', 'Z 易伤', '笑场', '破甲', '减速', '封能'].includes(st) ? '#ff899b' : '#90f7ff'
}
function status(b: Battle, p: Player, defend: boolean, ally: boolean) {
  const statuses = p.statuses
  if (defend) statuses.unshift('后退或跳跃脱身')
  const right = !!p.index
  const y = ally ? 125 : 90
  let cursor = ally ? 26 : 124
  for (const st of statuses) {
    const color = statusColor(st)
    const ticks = duration(b, p, st)
    const w = st.length * 17 + 32 + (ticks ? 49 : 0)
    if (cursor + w > (ally ? 534 : 497)) break
    const x = right ? 1280 - cursor - w : cursor
    if (st === '脱身保护') rect(x, y + 27, (w * p.protection) / 24, 3, ice)
    box(x, y, w, 27, '#0f1139ec', 4)
    star(x + 12, y + 13, 3, color)
    txt(st, x + 25, y + 14, 18, color, 'left', st.length * 17)
    if (ticks) en((Math.ceil(ticks / 6) / 10).toFixed(1) + 's', x + w - 6, y + 14, 11, white, 'right', 44)
    cursor += w + 7
  }
  return statuses.length > 0
}

function callout(p: Player, y: number, lane = p.index, teamSlot?: number) {
  const name = p.lastDirectional || p.data.specials[p.lastSpecial].name
  const ascii = name.match(/[ -~]/g)?.length ?? 0
  const team = teamSlot !== undefined
  const width = Math.min(team ? 232 : 306, (team ? 84 : 62) + name.length * 23 - ascii * 11)
  const offset = team ? 24 + teamSlot * 240 : 28
  const col = lane ? rose : ice
  c.save()
  c.globalAlpha = Math.min(1, p.specialTimer / 10)
  c.translate(lane ? 1280 - offset - width : offset, y)
  poly([0, 3, width, 3, width - 13, 35, 0, 35], ink)
  poly([0, 0, width, 0, width - 13, 31, 0, 31], col)
  if (team) {
    poly([0, 0, 51, 0, 39, 31, 0, 31], ink)
    en(pilotLabel(p), 22, 16, 11, p.lastDirectional ? col : yellow, 'center', 36)
  } else {
    poly([0, 0, 29, 0, 16, 31, 0, 31], ink)
    star(11, 14, 4, p.lastDirectional ? col : yellow)
  }
  const start = team ? 56 : 34
  txt(name, start, 15, 21, ink, 'left', width - start - 20, false, 1)
  c.restore()
}

function combo(p: Player, lane: number, y: number) {
  if (p.combo < 2) return
  const jump = Math.floor(Math.max(0, p.comboClock - 34) * 0.9)
  c.save()
  c.translate(lane ? 1102 : 178, y - jump)
  c.transform(1, -0.05, -0.18, 1, 0, 0)
  en(p.combo + ' HITS!', 0, 0, 30 + jump, grad(-22, 48, '#fff', '#ffd32a', '#ff6813'), 'center', 282, 5)
  c.restore()
}

function pilotLabel(p: Player) {
  if (p.fallen) return 'KO'
  return p.pilot === undefined ? 'CPU' : p.pilot + 1 + 'P'
}

// Keep this on the portrait, clear of the team's HP and energy meters.
// Orange fills toward a break, then gold drains during control immunity.
function controlBar(p: Player, x: number, y: number, width: number) {
  if (p.hp <= 0 || (!p.pressureAge && !p.controlGuard)) return
  const immune = p.controlGuard > 0
  const fraction = immune ? p.controlGuard / immunityDuration : p.pressureAge / controlLimit
  const fill = Math.max(1, Math.round(width * Math.min(1, fraction)))
  const left = p.index ? x + width - fill : x
  rect(x - 2, y - 2, width + 4, 10, ink)
  rect(x, y, width, 6, '#453452')
  rect(left, y, fill, 6, immune ? '#ffbf21' : '#ff6342')
  rect(left, y, fill, 2, immune ? '#fffbb4' : '#ffbb90')
}

// Keep the passive in a fixed slot even while attacks, escape cues and
// status timers compete for space. All countdowns use the simulation clock.
const seconds = (ticks: number) => (Math.ceil(ticks / 6) / 10).toFixed(1) + 's'

function passiveBadge(p: Player, right: boolean, y: number, compact = false) {
  if (p.hp <= 0) return
  const { name, cooldown, goal } = passives[p.id]
  const active = p.passiveActive > 0
  const flash = p.passiveFlash > 0
  const cooling = p.passiveCooldown > 0
  const lit = active || flash
  const muted = !lit && (cooling || p.passiveSpent)
  const tint = lit ? yellow : muted ? '#adb5d7' : p.passiveWindow ? '#ffbf76' : '#80f2e0'
  let status = '被动'
  let value = '就绪'
  let fill = 1
  if (active) {
    status = '生效'
    value = seconds(p.passiveActive)
  } else if (flash) value = '触发'
  else if (p.passiveSpent) {
    value = '已用'
    fill = 0
  } else if (cooling && cooldown) {
    status = '冷却'
    value = seconds(p.passiveCooldown)
    fill = 1 - p.passiveCooldown / cooldown
  } else if (p.passiveWindow) {
    // Tang remembers one bit in the same order as the four attack buttons.
    // Yan remembers the last family instead, so prompt the other family.
    status = seconds(p.passiveWindow)
    fill = p.passiveWindow / passiveWindowFrames(p.id)
    if (p.id === 5) value = actionNames[Math.log2(p.passiveMemory)]
    else if (p.id === 6) value = p.passiveMemory === 1 ? '接腿' : '接拳'
    else if (p.id === 10) value = '接技'
    else value = p.passiveCount + '/' + goal
  } else if (goal) {
    fill = p.passiveCount / goal
    value = goal > 9 ? Math.floor(fill * 100) + '%' : p.passiveCount + '/' + goal
  }
  const w = compact ? 116 : 157
  const x = compact ? 227 : 282
  const left = right ? 1280 - x - w : x
  const start = compact ? 3 : 38
  const font = compact ? 16 : 18
  const h = compact ? 22 : 26
  box(left, y - h / 2, w, h, lit ? '#52340c' : '#151e42', 4)
  if (!compact) {
    box(left, y - h / 2, 34, h, tint, 4)
    txt(status, left + 17, y, 16, ink, 'center', 31)
  }
  txt(name, left + start, y, font, muted ? '#b5bad1' : white, 'left', w - start - 43)
  box(left + w - 40, y - 9, 37, 18, flash ? white : lit ? yellow : ink, 3)
  txt(value, left + w - 22, y, font, lit ? ink : tint, 'center', 34)
  if (fill > 0) rect(left + start, y + h / 2 - 2, (w - start - 5) * Math.min(1, fill), 2, tint)
}

function teamLife(b: Battle, p: Player, lane: number, row: number, seat?: number) {
  const right = !!lane
  const x = (offset: number) => (right ? 1280 - offset : offset)
  const y = 9 + 65 * row
  const dead = p.hp <= 0
  const local = seat !== undefined && seat === p.pilot && !dead
  const accent = dead ? '#9495ae' : right ? rose : ice
  const health = Math.max(0, p.hp / p.maxHp)
  const end = p.ally ? 496 : 544
  const width = end - 85
  const forward = right ? 'right' : 'left'
  const back = right ? 'left' : 'right'
  c.save()
  if (right) {
    c.translate(1280, 0)
    c.scale(-1, 1)
  }
  box(34, y, 516, 59, '#06082bdd', 5)
  poly([79, y + 2, 142, y + 2, 132, y + 26, 79, y + 26], local ? yellow : accent)
  poly([79, y + 28, end, y + 28, end - 11, y + 55, 79, y + 55], dead ? '#616582' : '#fffaf1')
  poly([79, y + 31, end - 5, y + 31, end - 13, y + 52, 79, y + 52], '#20182c')
  c.save()
  c.beginPath()
  c.rect(84, y + 32, width * health, 19)
  c.clip()
  const bar =
    health > 0.28
      ? grad(y + 33, 17, '#fffca5', '#ffdf3b', '#ff9b10')
      : grad(y + 33, 17, '#ffaf6a', '#fa6054', '#e91f3b')
  poly([84, y + 33, end - 7, y + 33, end - 14, y + 50, 84, y + 50], bar)
  rect(84, y + 33, width - 8, 3, health > 0.28 ? '#fffeda' : '#ffe6b9')
  for (let i = 1; i < 10; i++) rect(84 + (width * i) / 10, y + 33, 2, 17, '#38163447')
  c.restore()
  // All four energy meters remain visible even on phones with only two bars.
  if (seat !== undefined && !dead)
    rect(84, y + 55, (width - 13) * p.meter / 100, 3, p.meter >= 100 ? yellow : accent)
  if (p.ally) {
    const modelColor = summons[p.id].color
    const ratio = Math.max(0, p.ally.hp / p.ally.maxHp)
    panel(501, y + 3, 44, 44, ratio ? modelColor : '#868aa2', '#191938', 4, 2)
    c.drawImage(badge(p.id), 503, y + 5)
    rect(501, y + 49, 44, 6, '#414065')
    rect(501, y + 49, 44 * ratio, 6, modelColor)
  }
  c.restore()

  if (dead && b.state === 'fight' && seat === lane + row * 2) {
    const teammate = row ? b.players[lane] : b.mates![lane]
    if (!teammate.fallen && teammate.pilot !== seat)
      txt('已退场 · 观战队友 ' + pilotLabel(teammate), x(304), y + 41, 18, yellow, 'center', 345)
  }
  const face = right ? 1197 : 23
  panel(face, y, 60, 59, local ? yellow : accent, grad(y, 59, p.data.color, '#141734'), 5, local ? 3 : 2)
  c.save()
  if (dead) c.globalAlpha = 0.24
  drawFace(c, p.id, face + 2, y + 1, 56, right ? -1 : 1)
  c.restore()
  if (b.state === 'fight') controlBar(p, face + 5, y + 48, 50)
  if (dead) en('OUT', face + 30, y + 31, 14, white, 'center', 49, 2)
  en(dead ? 'KO' : pilotLabel(p), x(108), y + 14, 12, ink, 'center', 41)
  txt(p.data.short, x(146), y + 15, 21, dead ? '#9a9cb4' : white, forward, 76, false, 1)
  passiveBadge(p, right, y + 14, true)
  // Overlay the number on the gauge so the row above retains its full
  // status budget even when a model's portrait occupies the far end.
  const hpText = Math.ceil(Math.max(0, p.hp)) + '/' + p.maxHp
  if (dead) en(hpText, x(end - 6), y + 15, 11, '#9a9cb4', back, 104)
  else {
    const cx = Math.round(x((end + 70) / 2))
    c.save()
    c.font = '11px Arcade, sans-serif'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.lineWidth = 4
    c.strokeStyle = ink
    c.strokeText(hpText, cx, y + 42, 104)
    en(hpText, cx, y + 41, 11, white, 'center', 104)
    c.restore()
  }
  const pilot = p.pilot !== undefined && (seat === undefined || p.pilot === seat)
  if (!dead && b.state === 'fight') {
    const statusStart = 349
    const available = end - statusStart - 1
    if (pilot && p.canEscape) {
      txt('后退或跳跃脱身', x(statusStart), y + 15, 17, yellow, forward, available)
    } else {
      const statuses = p.statuses
      let cursor = statusStart
      for (const st of statuses) {
        const ticks = duration(b, p, st)
        const w = st.length * 15 + (ticks ? 41 : 0)
        if (cursor + w > statusStart + available) break
        const left = right ? x(cursor + w) : x(cursor)
        txt(st, left, y + 15, 16, statusColor(st), 'left', st.length * 15)
        if (ticks) en((Math.ceil(ticks / 6) / 10).toFixed(1) + 's', left + w, y + 15, 10, white, 'right', 38)
        cursor += w + 9
      }
    }
  }
}

// In co-op both hotbars belong to the left squad. Keep keyboard positions
// stable across knockouts and only swap a bar when the pilot moves.
function teamHud(b: Battle, mates: [Player, Player], t: number, seat?: number) {
  const live = b.state === 'fight' || b.state === 'intro'
  const pairBySeat = activePair(b, seat)
  for (const lane of [0, 1]) {
    const pair = [b.players[lane], mates[lane]]
    teamLife(b, pair[0], lane, 0, seat)
    teamLife(b, pair[1], lane, 1, seat)
    for (let i = 0; i < 2; i++) {
      const x = lane ? 719 : 561,
        y = 84 + 25 * i
      box(x - 10, y - 10, 20, 20, ink, 5)
      box(x - 8, y - 8, 16, 16, b.wins[lane] > i ? yellow : '#707999', 5)
      box(x - 6, y - 6, 12, 12, b.wins[lane] > i ? '#ff9912' : '#171634', 3)
      if (b.wins[lane] > i) rect(x - 4, y - 5, 7, 4, white)
    }

    // Separate slots prevent a teammate's simultaneous cast from hiding
    // the other fighter's name during a network correction.
    const streak = pair[1].combo > pair[0].combo ? pair[1] : pair[0]
    const cast = b.state === 'fight' && pair.some(p => p.specialTimer > 0)
    if (cast) pair.forEach((p, i) => {
      if (p.specialTimer > 0) callout(p, 141, lane, i)
    })
    combo(streak, lane, cast ? 210 : 175)

    const coop = b.teamMode === 'coop'
    const active = pairBySeat[lane]
    const controlled = active.pilot === (seat ?? lane) && active.hp > 0
    energy(
      active,
      t,
      seat === undefined && lane === 1,
      live && active.hp > 0,
      controlled,
      lane,
      coop ? lane + 1 + 'P' : pilotLabel(active),
    )
  }
}

const sideName = (b: Battle, i: number) => (i === 0 ? '1P' : b.mode === 'vs' ? '2P' : 'CPU')
export function hud(b: Battle, t: number, stage: number, seat?: number) {
  const training = b.mode === 'training'
  rect(0, 0, 1280, 162, grad(0, 162, '#040622dd', '#03061985', '#02051c00'))
  rect(0, 595, 1280, 125, grad(595, 125, '#03052400', '#030519cc'))
  if (!training && stage === 2) rect(535, 102, 210, 32, '#211739')
  if (b.teamMode && b.mates) teamHud(b, b.mates, t, seat)
  else
    for (const i of [0, 1]) {
      const p = b.players[i],
        f = p.data
      badge(p.id)
      const col = i ? rose : ice
      const health = Math.max(0, p.hp / f.hp)
      const front = i ? 'right' : 'left'
      const portrait = i ? 1166 : 24
      c.save()
      if (i) {
        c.translate(1280, 0)
        c.scale(-1, 1)
      }
      // Each player's health drains towards their own avatar.
      poly([90, 43, 585, 43, 562, 87, 90, 87], ink)
      poly([93, 47, 578, 47, 559, 83, 93, 83], white)
      poly([95, 50, 572, 50, 556, 80, 95, 80], '#171432')
      c.save()
      c.beginPath()
      c.rect(100, 51, 469 * health, 29)
      c.clip()
      const bar =
        health > 0.28
          ? grad(52, 24, '#fffca5', '#ffdd36', '#ffa20a')
          : grad(52, 24, '#ffab5a', '#ff5045', '#df183f')
      poly([100, 53, 567, 53, 554, 77, 100, 77], bar)
      rect(100, 54, 464, 4, health > 0.28 ? '#fffed3' : '#ffe091')
      for (let j = 1; j < 10; j++) rect(106 + j * 46, 53, 2, 24, '#38163447')
      c.restore()
      poly([116, 14, 187, 14, 172, 43, 116, 43], col)
      if (!training)
        for (let j = 0; j < 2; j++) {
          const x = 537 - 31 * j
          box(x - 11, 90, 23, 21, ink, 6)
          box(x - 8, 93, 17, 15, b.wins[i] > j ? yellow : '#777e9a', 5)
          box(x - 6, 95, 13, 11, b.wins[i] > j ? '#ff9f11' : '#171634', 3)
          if (b.wins[i] > j) rect(x - 4, 95, 7, 4, white)
        }
      c.restore()
      panel(portrait, 17, 90, 90, col, grad(17, 90, f.color, '#172050'), 7)
      drawFace(c, p.id, portrait + 3, 18, 84, i ? -1 : 1)
      en(sideName(b, i), i ? 1134 : 146, 30, 13, ink, 'center', 46)
      txt(f.short, i ? 1089 : 191, 28, 24, white, front, 85, false, 1, 2)
      passiveBadge(p, !!i, 28)
      en(Math.ceil(p.hp) + '/' + f.hp, i ? 727 : 553, 31, 12, white, i ? 'left' : 'right', 108, 2)

      const pilot = seat !== undefined ? i === seat : !i || b.mode === 'vs'
      const live = b.state === 'fight' || b.state === 'intro'
      if (p.ally) allyGauge(p.ally)
      if (b.state === 'fight') controlBar(p, portrait + (i ? 30 : 5), 95, 55)
      const hasStatus = status(b, p, p.canEscape && pilot && b.state === 'fight', !!p.ally)
      energy(p, t, b.mode === 'vs' && seat === undefined && i === 1, live, pilot)
      const top = p.ally && hasStatus ? 158 : 132
      const cast = p.specialTimer > 0 && b.state === 'fight'
      if (cast) callout(p, top)
      combo(p, i, top + (cast ? 74 : 62))
    }
  poly([556, 0, 724, 0, 694, 103, 586, 103], ink)
  poly([562, 0, 718, 0, 690, 98, 590, 98], white)
  poly([567, 0, 713, 0, 687, 94, 593, 94], grad(0, 100, '#263661', '#0d0f28', '#0c0b28'))
  en(training ? 'LAB' : b.teamMode ? '2 VS 2' : 'KO', 640, 22, 17, yellow, 'center', 90)
  if (training) txt('∞', 640, 63, 69, white, 'center', 85, false, 2)
  else en(String(b.time).padStart(2, '0'), 640, 64, 43, b.time <= 10 ? rose : white, 'center', 98, 3)
  if (!training) {
    if (stage !== 2) box(571, 102, 138, 28, '#090a28db', 5)
    en('ROUND ' + b.round, 640, 117, 14, stage === 2 ? yellow : white, 'center', 137, 2)
  }
  if (!document.body.classList.contains('mobile-fight')) {
    // The two side gutters of the central toolbar stay clear of the playfield.
    const local = activePair(b, seat)[(seat ?? 0) % 2]
    if (seat !== undefined && local.pilot !== seat) return
    const low = local.guard && local.crouch
    const guardColor = local.guard ? yellow : ice
    const jumpColor = local.held.has('up') ? yellow : ice
    box(504, 643, 45, 62, '#080724ec', 4)
    key(labelFor(low && activeMode === 'simple' ? 'down' : 'guard'), 505, 661, 43, guardColor)
    txt(low ? '蹲防' : '防御', 526, 691, 18, guardColor, 'center', 42)
    box(731, 643, 45, 62, '#080724ec', 4)
    key(labelFor('up'), 732, 661, 43, jumpColor)
    txt('跳跃', 754, 691, 18, jumpColor, 'center', 42)
  }
}
