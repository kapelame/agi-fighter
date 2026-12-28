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
  ice,
  yellow,
  rose,
  white,
  star,
  shadow,
  lines,
  bevel,
  arrow,
  poly,
} from './draw'
import { drawFighter, drawFace } from '../art/fighters'
import { drawStage } from '../art/stages'
import { fighters } from '../data/fighters'
import { tool } from './menus'
import { levels, stages, stageX } from './select'

type TeamMode = 'solo' | 'coop' | 'rival'
type Roster = [number, number, number, number]
type Rect = [number, number, number, number]
type Button = (
  id: string,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  activate: () => void,
  over?: () => void,
) => void

// Battle indices alternate sides; keyboard seats are grouped by team.
const order = [0, 2, 1, 3]
const modes: TeamMode[] = ['solo', 'coop', 'rival']
const titles = ['电脑队友', '双人合作', '双人对抗']
const controllers = [
  ['1P', 'CPU', 'CPU', 'CPU'],
  ['1P', 'CPU', '2P', 'CPU'],
  ['1P', '2P', 'CPU', 'CPU'],
]
const modeRect = (i: number): Rect => [391 + i * 187, 16, 179, 49]
const slotRect = (i: number): Rect => [32 + (i % 2) * 847, 152 + Math.floor(i / 2) * 199, 369, 190]
const faceRect = (id: number): Rect => [428 + (id % 3) * 144, 149 + Math.floor(id / 3) * 134, 136, 125]
const thumbnails: HTMLCanvasElement[] = []

function stageCard(id: number, active: boolean, over: boolean) {
  if (!thumbnails[id]) {
    const tile = document.createElement('canvas')
    tile.width = 410
    tile.height = 230
    const g = tile.getContext('2d')!
    g.imageSmoothingEnabled = false
    g.scale(tile.width / 1280, tile.height / 720)
    drawStage(g, id, 0)
    thumbnails[id] = tile
  }
  const x = stageX(id),
    y = 570
  panel(x, y, 205, 100, active ? yellow : over ? white : '#6574ad', ink)
  c.drawImage(thumbnails[id], x + 4, y + 4, 197, 90)
  rect(x + 4, y + 65, 197, 31, active ? yellow : '#080d2deb')
  txt(stages[id], x + 102, y + 81, 21, active ? ink : white, 'center', 189, false, active ? 1 : 0)
  box(x + 4, y + 4, 34, 23, active ? yellow : ink, 3)
  en('0' + (id + 1), x + 21, y + 16, 12, active ? ink : white, 'center')
}

export class TeamSelect {
  private ids: Roster = [0, 8, 3, 4]
  private slot = 0
  private mode = 0
  private stage = 0
  private level = 1

  constructor(
    private begin: (ids: Roster, mode: TeamMode, stage: number, level: number) => void,
    private back: () => void,
    private play: (cue: string) => void = () => {},
  ) {}

  private choose(i: number) {
    this.slot = i
    this.play('select')
  }
  private setFighter(id: number) {
    this.ids[this.slot] = id
    this.play('select')
  }
  private setMode(mode: number) {
    this.mode = mode
    this.play('select')
  }
  private setStage(stage: number) {
    this.stage = stage
    this.play('select')
  }
  private difficulty() {
    this.level = (this.level + 1) % levels.length
    this.play('select')
  }
  private start() {
    this.play('confirm')
    this.begin([...this.ids], modes[this.mode], this.stage, this.level)
  }
  key(code: string) {
    const n = order.indexOf(this.slot)
    const id = this.ids[this.slot]
    const col = id % 3,
      row = Math.floor(id / 3)
    switch (code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.setFighter(row * 3 + ((col + 2) % 3))
        break
      case 'ArrowRight':
      case 'KeyD':
        this.setFighter(row * 3 + ((col + 1) % 3))
        break
      case 'ArrowUp':
      case 'KeyW':
        this.setFighter(((row + 2) % 3) * 3 + col)
        break
      case 'ArrowDown':
      case 'KeyS':
        this.setFighter(((row + 1) % 3) * 3 + col)
        break
      case 'Space':
      case 'KeyJ':
        this.choose(order[(n + 1) % order.length])
        break
      case 'KeyZ':
        this.setMode((this.mode + 1) % modes.length)
        break
      case 'KeyQ':
        this.setStage((this.stage + 2) % 3)
        break
      case 'KeyE':
        this.setStage((this.stage + 1) % 3)
        break
      case 'KeyR':
        this.difficulty()
        break
      case 'Enter':
      case 'NumpadEnter':
        this.start()
        break
      case 'Escape':
        this.back()
        break
      default:
        if (/^(Digit|Numpad)[1-4]$/.test(code)) this.choose(order[Number(code.slice(-1)) - 1])
    }
  }
  wire(button: Button) {
    button('back', '返回', 38, 19, 46, 44, () => this.back())
    titles.forEach((name, i) => button('tm' + i, name, ...modeRect(i), () => this.setMode(i)))
    for (const i of order) {
      const name = (i % 2 ? '红队' : '蓝队') + (i < 2 ? '队长' : '队友')
      button('slot' + i, '更换' + name, ...slotRect(i), () => this.choose(i))
    }
    fighters.forEach((f, i) => button('tf' + i, f.name, ...faceRect(i), () => this.setFighter(i)))
    stages.forEach((name, i) => button('s' + i, name, stageX(i), 570, 205, 100, () => this.setStage(i)))
    button('level', '切换 AI 难度', 706, 574, 204, 92, () => this.difficulty())
    button('confirm', '开始组队对战', 936, 574, 305, 92, () => this.start())
  }

  private team(side: number, t: number, hover: string) {
    const x = 32 + 847 * side
    const accent = side ? rose : ice,
      glow = side ? '#ee4960' : '#0ec7ff'
    const deep = side ? '#321330' : '#0b2255'
    const roles = controllers[this.mode]
    // Banners and fighters face inwards, text is never mirrored.
    c.save()
    c.translate(x + (side ? 369 : 0), 0)
    if (side) c.scale(-1, 1)
    poly([0, 99, 370, 99, 344, 141, 0, 141], glow)
    poly([0, 99, 351, 99, 327, 141, 0, 141], deep)
    lines(7, 101, 320, 38, glow + '24')
    rect(0, 99, 8, 42, accent)
    rect(0, 138, 328, 3, accent)
    c.restore()
    txt(side ? '红队' : '蓝队', x + (side ? 351 : 18), 119, 29, accent, side ? 'right' : 'left', 78, false, 1)
    en(
      roles[side] + ' + ' + roles[side + 2],
      x + (side ? 58 : 311),
      120,
      17,
      white,
      side ? 'left' : 'right',
      223,
      2,
    )
    for (const i of [side, side + 2]) {
      const [, y, w, h] = slotRect(i)
      const active = this.slot === i
      const id = this.ids[i],
        f = fighters[id]
      const hot = hover === 'slot' + i
      panel(
        x,
        y,
        w,
        h,
        active ? yellow : hot ? white : side ? '#ae516b' : '#427ccb',
        grad(y, h, deep, '#0a0d29'),
        7,
        active ? 4 : 3,
      )
      c.save()
      cut(x + 4, y + 4, w - 8, h - 8, 4)
      c.clip()
      const px = x + (side ? 275 : 94)
      const halo = c.createRadialGradient(px, y + 90, 3, px, y + 90, 142)
      halo.addColorStop(0, glow + 'aa')
      halo.addColorStop(1, glow + '00')
      rect(px - 145, y, 290, h, halo)
      lines(px - 99, y + 3, 195, 185, '#ffffff08')
      for (let j = 0; j < 8; j++)
        star(px - 74 + ((53 * j) % 154), y + 176 - ((t * 0.28 + 37 * j) % 159), j % 3 ? 1 : 2, accent + 'bb')
      const foot = y + 173
      shadow(px, foot, 69)
      drawFighter(c, id, px, foot, 158, side ? -1 : 1, 'idle', t + i * 17)
      const tx = x + (side ? 16 : 183)
      const tag = roles[i],
        index = order.indexOf(i) + 1
      box(tx, y + 18, 63, 27, accent, 4)
      en(tag, tx + 32, y + 31, 14, ink, 'center', 52)
      txt(i < 2 ? '队长' : '队友', tx + 74, y + 31, 20, white)
      box(tx + 138, y + 18, 29, 27, active ? yellow : '#343a62', 4)
      en(String(index), tx + 153, y + 31, 13, active ? ink : white, 'center')
      txt(f.short, tx, y + 69, 34, white, 'left', 168, false, 1, 2)
      txt(f.role, tx, y + 101, 21, accent)
      rect(tx, y + 119, 166, 2, accent + '66')
      for (const [r, label, v] of [
        [0, '生命', String(f.hp)],
        [1, '防御', f.defense + '%'],
      ] as const) {
        txt(label, tx, y + 137 + r * 26, 20, '#c0cdec')
        en(v, tx + 166, y + 137 + r * 26, 15, white, 'right', 106)
      }
      c.restore()
      if (active) {
        const dx = side ? -1 : 1
        arrow(x + (side ? 1 : w - 5) + dx * Math.round(2 * Math.sin(t / 5)), y + h / 2, dx, 4)
      }
    }
  }

  draw(t: number, hover: string) {
    sky(t)
    rect(0, 0, 1280, 79, '#05071fe8')
    rect(0, 79, 1280, 3, '#5b6aba')
    tool('back', 38, 19, hover === 'back')
    en('2V2', 106, 42, 25, ice)
    txt('组队对战', 196, 42, 34, white, 'left', 142, false, 1)
    titles.forEach((label, i) => {
      const [x, y, w, h] = modeRect(i)
      const on = i === this.mode
      bevel(x, y, w, h, on, hover === 'tm' + i)
      txt(label, x + w / 2, y + 23, 25, on ? ink : white, 'center', 160, false, on ? 1 : 0)
    })
    this.team(0, t, hover)
    this.team(1, t, hover)
    const selected = this.ids[this.slot],
      red = this.slot % 2,
      color = red ? rose : ice
    box(428, 99, 424, 42, ink + 'e8')
    txt('正在选择', 443, 120, 21, '#bed1ff')
    txt(
      (red ? '红队' : '蓝队') + (this.slot < 2 ? '队长' : '队友') + '  ' + controllers[this.mode][this.slot],
      839,
      120,
      24,
      color,
      'right',
      276,
      false,
      1,
    )
    fighters.forEach((f, i) => {
      const [x, y, w, h] = faceRect(i)
      const active = selected === i,
        over = hover === 'tf' + i
      panel(
        x,
        y,
        w,
        h,
        active ? yellow : over ? white : '#5b70ae',
        grad(y, h, f.color + 'bd', '#101536'),
        6,
        active ? 4 : 3,
      )
      c.save()
      cut(x + 4, y + 4, w - 8, h - 8, 4)
      c.clip()
      lines(x, y, w, h, '#ffffff11')
      drawFace(c, i, x + 16, y, 104, red ? -1 : 1)
      rect(x + 3, y + 92, w - 6, 30, active ? yellow : ink + 'ec')
      txt(f.short, x + w / 2, y + 107, 22, active ? ink : white, 'center', 125, false, 1)
      c.restore()
      for (const [index, slot] of order.entries()) {
        if (this.ids[slot] !== i) continue
        const sx = x + (slot % 2 ? w - 24 : -1),
          sy = y - 1 + (slot < 2 ? 0 : 28)
        box(sx, sy, 25, 25, slot % 2 ? rose : ice, 4)
        en(String(index + 1), sx + 13, sy + 12, 13, ink, 'center')
      }
    })
    stages.forEach((_, i) => stageCard(i, this.stage === i, hover === 's' + i))
    bevel(706, 574, 204, 92, false, hover === 'level')
    txt('AI 难度', 808, 598, 21, '#b8c9f4', 'center')
    arrow(747, 634, -1, 3)
    arrow(864, 634, 1, 3)
    txt(levels[this.level], 807, 634, 28, yellow, 'center', 115, false, 1)
    bevel(936, 574, 305, 92, true)
    txt('开始对战', 1089, 610, 31, ink, 'center', 247, false, 1)
    en('ENTER', 1089, 643, 13, '#713609', 'center', 142)
    const hints: [string, string, number, number][] = [
      ['1-4', '选席位', 38, 53],
      ['WASD', '换人', 221, 71],
      ['Z', '切换玩法', 397, 32],
      ['Q/E', '换舞台', 614, 59],
      ['R', '难度', 800, 32],
    ]
    for (const [bind, label, x, w] of hints) {
      key(bind, x, 698, w, ice)
      txt(label, x + w + 10, 698, 20, white)
    }
    txt('点队员选席位，再点头像换人', 1241, 698, 20, '#c1cfff', 'right', 316)
  }
}
