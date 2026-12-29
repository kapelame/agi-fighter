// The portrait compositor uses the same rendered sprites, focused options
// and live match as landscape. Each sampled rectangle maps its own buttons.
import { canvas, keyart, actionKeys, actionNames, skillHint, skillTypes, skillInput, lowGuardHint, motionExample, touchLayout } from './draw'
import { activeMode, labelFor, modeNames, moveLabels } from '../engine/bindings'
import { logo, menus, modeIds, rowY } from './title'

const media = matchMedia('(max-aspect-ratio: 4/5)')
const screen = document.createElement('canvas')
screen.width = 720
screen.height = 1320
screen.id = 'portrait'
const g = screen.getContext('2d', { alpha: false })!
g.imageSmoothingEnabled = false
const white = '#fffaf3',
  gold = '#ffe558',
  cyan = '#77edff'
type Area = [number, number, number, number]
type Region = { src: Area; dst: Area; cut?: number }
let view = 'home',
  mode = 0
const regions: Region[] = []
const menuPitch = 136
const menuHeight = 110
const menuTop = (i: number) => 616 + menuPitch * i
export function initTall(wire: () => void) {
  const style = document.createElement('style')
  style.textContent = `
 #portrait{display:none}
 #cab.upright,body.in-match #cab.upright{margin-top:0;width:min(100vw,56vh);width:min(100vw,56dvh);height:min(100vh,197vw);height:min(100dvh,197vw)}
 #cab.upright canvas{display:none}
 #cab.upright canvas#portrait{display:block}
 @media(max-aspect-ratio:4/5){
   #rotate{display:none}
   body{background:radial-gradient(ellipse at center,#222559,#050619)}
 }`
  document.head.append(style)
  canvas.after(screen)
  media.addEventListener('change', wire)
}
function place(el: HTMLElement, [x, y, w, h]: Area) {
  el.style.cssText =
    'left:' + x / 7.2 + '%;top:' + y / 13.2 + '%;width:' + w / 7.2 + '%;height:' + h / 13.2 + '%'
}
function source(el: HTMLElement): Area {
  return [
    parseFloat(el.style.left) * 12.8,
    parseFloat(el.style.top) * 7.2,
    parseFloat(el.style.width) * 12.8,
    parseFloat(el.style.height) * 7.2,
  ]
}
function part(src: Area, dst: Area, cut = 0) {
  regions.push({ src, dst, cut })
}
function sample(src: Area, dst: Area, cut = 0) {
  if (!cut) {
    g.drawImage(canvas, ...src, ...dst)
    return
  }
  const [x, y, w, h] = dst
  const a = Math.ceil((cut * w) / src[2]),
    b = Math.ceil((cut * h) / src[3])
  g.save()
  g.beginPath()
  g.rect(x + a, y, w - 2 * a, h)
  g.rect(x, y + b, w, h - 2 * b)
  g.clip()
  g.drawImage(canvas, ...src, ...dst)
  g.restore()
}
function button(id: string, dst: Area, padded = true) {
  const el = document.getElementById(id)
  if (!el) return
  const [x, y, w, h] = source(el)
  if (padded) part([Math.round(x) - 3, Math.round(y) - 3, Math.round(w) + 6, Math.round(h) + 9], dst, 8)
  else place(el, dst)
}
function tools() {
  if (view === 'home') {
    button('key-settings', [20, 20, 202, 73])
    button('help', [20, 1190, 192, 84])
    button('sound', [431, 1190, 179, 84])
    button('full', [622, 1190, 78, 84])
    return
  }
  button('help', [40, 1190, 240, 84])
  button('sound', [502, 1190, 84, 84])
  button('full', [600, 1190, 84, 84])
}
export function layoutTall(scene: string, manual: boolean, paused: boolean, gameMode: number) {
  const vertical = media.matches
  canvas.parentElement!.classList.toggle('upright', vertical)
  if (!vertical) return
  screen.setAttribute('aria-label', canvas.getAttribute('aria-label') || 'AGI 格斗')
  view = manual ? 'help' : paused ? 'pause' : scene
  mode = gameMode
  regions.length = 0
  if (view === 'home') {
    for (let i = 0; i < menus.length; i++) button('mode' + modeIds[i], [70, menuTop(i), 580, menuHeight], false)
    tools()
  } else if (view === 'choose') {
    button('back', [16, 14, 65, 66])
    part([96, 17, 153, 48], [94, 21, 145, 48])
    part(
      mode === 3 ? [258, 17, 128, 48] : [543, 14, 234, 55],
      mode === 3 ? [276, 19, 160, 55] : [242, 19, 229, 55],
    )
    button('help', [480, 20, 130, 49])
    button('sound', [613, 20, 50, 49])
    button('full', [665, 20, 50, 49])
    // Show all six stats on two rows, without sampling a sliver under the portraits.
    const stats = mode === 4 ? 524 : 562
    part([38, 540, 603, 27], [11, stats, 698, 31])
    part([641, 540, 600, 27], [11, stats + 32, 698, 31])
    if (mode === 4) {
      // Leave room for two separate touch targets, even when either is locked.
      part([25, 92, 488, 448], [128, 96, 464, 425])
      part([521, 96, 729, 444], [4, 593, 712, 439])
      part([29, 567, 657, 112], [20, 1035, 680, 112])
      part([691, 565, 561, 111], [11, 1149, 698, 163])
    } else {
      part([25, 92, 488, 448], [108, 96, 504, 463])
      part([521, 96, 729, 444], [4, 632, 712, 439])
      if (mode === 3) {
        part([34, 567, 475, 94], [80, 1076, 560, 108])
        part([521, 567, 731, 98], [11, 1190, 698, 105])
      } else {
        part([29, 567, 657, 112], [20, 1078, 680, 115])
        part([697, 566, 554, 111], [66, 1197, 588, 116])
      }
    }
  } else if (view === 'list') {
    part([66, 35, 143, 64], [10, 10, 156, 74])
    button('list0', [180, 10, 195, 77])
    button('list1', [387, 10, 202, 77])
    button('close', [608, 10, 79, 78])
    part([71, 100, 560, 520], [18, 96, 684, 567])
    part([650, 100, 560, 520], [18, 672, 684, 567])
    part([77, 637, 780, 47], [40, 1251, 640, 52])
  } else if (view === 'play') {
    button('help', [414, 29, 78, 79])
    button('pause', [513, 29, 78, 79])
    button('sound', [612, 29, 78, 79])
    // Keep the near lane visible down to its foot line. Fit the meters
    // either side of the enlarged move-list button below the battlefield.
    part([0, 0, 1280, 620], [0, 157, 720, 349])
    part([0, 620, 516, 97], [0, 506, 282, 72])
    part([764, 620, 516, 97], [438, 506, 282, 72])
    button('moves', [286, 506, 148, 72])
  } else if (view === 'pause') {
    part([411, 98, 458, 526], [61, 345, 598, 687], 11)
  } else if (view === 'help') {
    button('key-settings', [368, 62, 202, 73])
    button('close', [595, 57, 80, 80])
  } else if (view === 'result') {
    part([0, 71, 659, 579], [32, 0, 656, 576])
    part([660, 81, 566, 346], [72, 582, 576, 345])
    part([735, 445, 410, 209], [130, 934, 460, 233])
    tools()
  }
  // Foreground samples take precedence when they magnify a small HUD target.
  const targets = view === 'play' ? regions.slice().reverse() : regions
  for (const el of document.querySelectorAll<HTMLElement>('#buttons button')) {
    if (view === 'home' && el.id.startsWith('mode')) continue
    const [x, y, w, h] = source(el),
      cx = x + w / 2,
      cy = y + h / 2
    for (const {
      src: [sx, sy, sw, sh],
      dst: [dx, dy, dw, dh],
    } of targets) {
      if (cx < sx || cx > sx + sw || cy < sy || cy > sy + sh) continue
      const bw = Math.max(45, (w * dw) / sw),
        bh = Math.max(44, (h * dh) / sh)
      place(el, [dx + ((cx - sx) * dw) / sw - bw / 2, dy + ((cy - sy) * dh) / sh - bh / 2, bw, bh])
      break
    }
  }
}
function rect(x: number, y: number, w: number, h: number, color: string | CanvasGradient) {
  g.fillStyle = color
  g.fillRect(x, y, w, h)
}
function label(s: string, x: number, y: number, size: number, color = white, arcade = false, max = 680) {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.font = size + 'px ' + (arcade ? 'Arcade' : 'Pixel')
  g.fillText(s, x, y, max)
}
function horizon(t: number) {
  const bg = g.createLinearGradient(0, 0, 0, 1320)
  bg.addColorStop(0, '#03041d')
  bg.addColorStop(0.58, '#12194a')
  bg.addColorStop(1, '#050520')
  rect(0, 0, 720, 1320, bg)
  for (let i = 0; i < 120; i++) {
    const x = (i * 197) % 720,
      y = (i * i * 23 + i * 59) % 1320
    rect(x, y, i % 4 ? 2 : 4, 2, Math.sin(t * 0.022 + i) > 0.5 ? '#a3cdff' : '#3b549d')
  }
  g.beginPath()
  for (let i = -10; i <= 10; i++) {
    g.moveTo(360 + i * 33, 974)
    g.lineTo(360 + i * 121, 1320)
  }
  for (let i = 0; i < 9; i++) {
    g.moveTo(0, 974 + i * i * 5)
    g.lineTo(720, 974 + i * i * 5)
  }
  g.strokeStyle = '#6573fd30'
  g.lineWidth = 2
  g.stroke()
}
function cover(t: number, current: number) {
  g.drawImage(keyart, 0, 0, 720, 414)
  const shade = g.createLinearGradient(0, 330, 0, 416)
  shade.addColorStop(0, '#06062200')
  shade.addColorStop(1, '#070d31')
  rect(0, 330, 720, 88, shade)
  g.drawImage(logo, 36, 348, 648, 199)
  for (let i = 0; i < 3; i++) {
    const n = 76 - 15 * i
    rect(154 - n, 542 + 7 * i, n, 4, [gold, '#ff9127', '#fb4436'][i])
    rect(566, 542 + 7 * i, n, 4, [cyan, '#0cbbff', '#525cf6'][i])
  }
  label('AGI FIGHTER', 360, 551, 32, white, true)
  for (let i = 0; i < 33; i++) {
    const u = (i * 0.173 + t * 0.005) % 1
    g.globalAlpha = Math.sin(Math.PI * u) * 0.9
    const dx = (((i * 41) % 255) + u * 67) | 0
    rect(i % 2 ? 720 - dx : dx, 389 - ((((i * 163) % 289) + 85 * u) | 0), 4, 4, i % 2 ? gold : cyan)
  }
  g.globalAlpha = 1
  for (const [x, y, n] of [
    [86, 417, 0],
    [426, 378, 2],
    [589, 484, 3],
  ]) {
    const h = 5 + Math.floor(7 * Math.sin(t * 0.055 + n) ** 2)
    rect(x - 2, y - h, 4, 2 * h, white)
    rect(x - h, y - 2, 2 * h, 4, white)
  }
  for (let i = 0; i < menus.length; i++) {
    const on = i === current,
      w = on ? 382 : 354,
      x = 640 - w / 2,
      y = rowY(i)
    const out = on ? 556 : 516,
      top = menuTop(i)
    if (on) {
      g.shadowBlur = 30
      g.shadowColor = '#ff9222'
    }
    if (on) rect(360 - out / 2 + 16, top + 7, out - 32, menuHeight - 14, gold)
    sample([x - 3, y - 1, w + 6, 64], [360 - out / 2, top, out, menuHeight], 7)
    g.shadowBlur = 0
    if (on)
      for (let d of [-1, 1]) {
        const a = 360 + d * (325 + Math.round(4 * Math.sin(t * 0.14)))
        for (let k = 0; k < 6; k++)
          rect(a - k * d * 5, top + menuHeight / 2 - (6 - k) * 5, 5, 10 * (6 - k), k === 0 ? white : gold)
      }
  }
}
function guide() {
  const touch = touchLayout.matches
  const arcade = !touch && activeMode === 'arcade'
  label('按键说明', 190, 102, 50)
  if (touch) label('CONTROLS', 188, 158, 19, cyan, true)
  else label(modeNames[activeMode], 188, 158, 30, cyan)
  rect(42, 192, 636, 3, '#697ac8')
  label(touch ? '按住防御' : labelFor('guard') + ' 防御', 161, 252, 36, cyan, false, 238)
  label(touch ? '摇杆下推可蹲防' : lowGuardHint(), 475, 252, 32, white)
  label(touch ? '摇杆走位' : moveLabels() + ' 走位', 161, 321, 34, cyan, false, 238)
  label(touch ? '推至外圈快跑' : labelFor('run') + ' 快跑', 475, 321, 32, white)
  rect(42, 372, 636, 2, '#697ac8')
  label(touch ? '直接点按' : '直接按', 139, 430, 30, cyan)
  label(touch ? '点「技能」后再点' : skillInput() + (arcade ? '（对手在右）' : ''), 471, 430, 30, gold)
  for (let i = 0; i < 5; i++) {
    const y = 509 + i * 76
    if (i % 2 === 0) rect(39, y - 33, 642, 66, '#303f76b5')
    label((touch ? '' : actionKeys[i] + '  ') + actionNames[i], 138, y, 34, white, false, 179)
    if (touch) label('→', 242, y, 28, '#b3cafc')
    else rect(242, y - 15, 2, 30, '#697ac8')
    label(skillHint(i), 339, y, 30, i === 4 ? gold : cyan, false, 137)
    label(!touch && i === 4 ? '满槽单按召唤' : skillTypes[i], 539, y, 30, i === 4 ? gold : white, false, 212)
  }
  rect(42, 878, 636, 3, '#697ac8')
  if (!touch) {
    label(arcade ? '必杀一　' + motionExample() : '方向加拳脚可打出 16 种组合。', 360, 948, 32, gold)
    label(arcade ? '中间同时按住两个方向，换边后左右对调。' : '连挨两击，按住后退或跳跃脱身。', 360, 1012, 32, white)
    label(labelFor('moves') + ' 出招表     ' + labelFor('help') + ' 开关说明', 360, 1088, 32, cyan)
    label(labelFor('mute') + ' 音效     ' + labelFor('full') + ' 全屏', 360, 1156, 32, white)
    label('右上角「键位设置」可调整按键。', 360, 1238, 29, '#ced6ff')
    return
  }
  label('也能从技能键直接滑到招式上。', 360, 948, 32, gold)
  label('点技能后，跳跃键会变成召唤键。', 360, 1012, 32, white)
  label('推着摇杆点拳脚，打出方向组合。', 360, 1076, 32, white)
  label('挨打时按住后退或跳跃，第二击后脱身。', 360, 1140, 31, cyan)
  label('点「出招表」查招式，训练场可点按试招。', 360, 1238, 29, '#ced6ff')
}
export function drawTall(tick: number, cursor: number) {
  if (!media.matches) return
  horizon(tick)
  if (view === 'home') cover(tick, cursor)
  else if (view === 'choose') {
    rect(0, 0, 720, 90, '#060920')
    rect(0, 90, 720, 3, '#697ac8')
  } else if (view === 'play') {
    g.drawImage(logo, 29, 20, 320, 102)
    rect(0, 150, 720, 5, '#82adff')
    rect(0, 590, 720, 5, '#82adff')
    label(labelFor('guard') + ' 防御，' + lowGuardHint(), 360, 641, 32, cyan)
    label(skillInput() + '，满槽单按 ' + skillHint(4) + ' 召唤', 360, 699, 30, white)
    label(
      mode === 2 ? labelFor('dummy') + ' 切换陪练模式' : '算力满槽后，可召唤模型并肩作战',
      360,
      755,
      29,
      gold,
    )
  } else if (view === 'pause' || view === 'help') {
    if (view === 'help') guide()
    else g.drawImage(logo, 123, 98, 474, 151)
  }
  for (const region of regions) sample(region.src, region.dst, region.cut)
}
