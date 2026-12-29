import { activeMode, comboLabel, keyMap, skillLabels, actionLabels, labelFor } from '../engine/bindings'
import type { CommandDirection } from '../engine/directions'

// Match the actual touch controls, including a phone rotated into landscape.
export const touchLayout = matchMedia('(pointer:coarse),(max-width:740px)')
export const actionNames = ['轻拳', '重拳', '轻脚', '重脚', '跳跃']
export const skillTypes = ['专属必杀一', '专属必杀二', '模型技能一', '模型技能二', '满槽召唤伙伴']
export { actionLabels as actionKeys } from '../engine/bindings'
const padSkills = ['技+轻拳', '技+重拳', '技+轻脚', '技+重脚', '技+召唤']
export function keyboardSkill(i: number, facing = 1) {
  return activeMode === 'arcade' && facing < 0 ? comboLabel(keyMap, i, activeMode, facing) : skillLabels[i]
}
export const skillHint = (i: number, facing = 1) => touchLayout.matches ? padSkills[i] : keyboardSkill(i, facing)
export const skillInput = () => activeMode === 'arcade' ? '搓方向后按拳脚'
  : activeMode === 'simple' ? '单按技能键' : '拳脚两键同时按'
export const previewInput = () => activeMode === 'arcade' ? '单按 ' + actionLabels.slice(0, 4).join('/') : skillInput()
export const lowGuardHint = () => (activeMode === 'simple' ? labelFor('down') : '加 ' + labelFor('south')) + ' 蹲防'
export function motionExample(facing = 1) {
  const down = labelFor('south')
  const forward = labelFor(facing > 0 ? 'right' : 'left')
  return [down, down + '+' + forward, forward + '+' + labelFor('lp')].join(' → ')
}
export function directionHint(direction: CommandDirection, key: number, faceRight: boolean) {
  const axis = direction === 'forward' || direction === 'back'
    ? (direction === 'forward') === faceRight ? 'right' : 'left'
    : direction
  return labelFor(axis) + '+' + actionLabels[key]
}

// All user interface coordinates are in 1280 × 720 game space.
export const canvas = document.querySelector('canvas')!
export const c = canvas.getContext('2d', { alpha: false })!
c.imageSmoothingEnabled = false
export const W = 1280,
  H = 720,
  ink = '#070625',
  yellow = '#ffdc46',
  ice = '#64edff',
  rose = '#ff7769',
  white = '#fffef6'
export const keyart = document.getElementById('keyart') as HTMLImageElement
export const rect = (x: number, y: number, w: number, h: number, col: string | CanvasGradient) => {
  c.fillStyle = col
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}
export function grad(y: number, h: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col))
  return g
}
export function poly(points: number[], color: string | CanvasGradient) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.closePath()
  c.fillStyle = color
  c.fill()
}
export function cut(x: number, y: number, w: number, h: number, d = 6) {
  c.beginPath()
  c.moveTo(x + d, y)
  c.lineTo(x + w - d, y)
  c.lineTo(x + w - d, y + d)
  c.lineTo(x + w, y + d)
  c.lineTo(x + w, y + h - d)
  c.lineTo(x + w - d, y + h - d)
  c.lineTo(x + w - d, y + h)
  c.lineTo(x + d, y + h)
  c.lineTo(x + d, y + h - d)
  c.lineTo(x, y + h - d)
  c.lineTo(x, y + d)
  c.lineTo(x + d, y + d)
  c.closePath()
}
export function box(x: number, y: number, w: number, h: number, col: string | CanvasGradient, d = 5) {
  cut(x, y, w, h, d)
  c.fillStyle = col
  c.fill()
}
export function panel(
  x: number,
  y: number,
  w: number,
  h: number,
  rim = '#5669b0',
  bg: string | CanvasGradient = '#11163a',
  d = 6,
  border = 3,
) {
  box(x - 3, y - 3, w + 6, h + 9, '#04031b', d + 2)
  box(x, y, w, h, rim, d)
  box(x + border, y + border, w - border * 2, h - border * 2, bg, d - 1)
}
export function bevel(x: number, y: number, w: number, h: number, on = false, hover = false) {
  const rim = on ? '#fff89b' : hover ? '#bcf7ff' : '#7f93d0'
  panel(
    x,
    y,
    w,
    h,
    rim,
    on ? grad(y, h, '#fff068', '#ffce24', '#ffae12') : grad(y, h, '#303b72', '#171d4a', '#101433'),
    7,
    3,
  )
  rect(x + 8, y + 3, w - 16, 3, on ? '#fffbc0' : '#ffffff18')
  rect(x + 6, y + h - 7, w - 12, 5, on ? '#e96b08' : '#0c0b2c')
  rect(x + 9, y + h - 3, w - 18, 3, on ? '#ff9621' : '#445589')
}
type Align = 'left' | 'right' | 'center'
export function txt(
  s: string,
  x: number,
  y: number,
  size = 24,
  col: string | CanvasGradient = white,
  align: Align = 'left',
  max = 1300,
  arcade = false,
  bold = 0,
  shadow = 0,
) {
  c.font = size + 'px ' + (arcade ? 'Arcade' : 'Pixel') + ', sans-serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  x = Math.round(x)
  y = Math.round(y) + (arcade ? 1 : 0)
  if (shadow) {
    c.fillStyle = ink
    c.fillText(s, x + shadow, y + shadow, max)
  }
  c.fillStyle = col
  c.fillText(s, x, y, max)
  if (bold > 0) c.fillText(s, x + bold, y, max)
}
export function en(
  s: string,
  x: number,
  y: number,
  size = 16,
  col: string | CanvasGradient = white,
  align: Align = 'left',
  max = 1300,
  shadow = 0,
) {
  txt(s, x, y, size, col, align, max, true, 0, shadow)
}
export function para(
  s: string,
  x: number,
  y: number,
  w: number,
  line = 24,
  size = 20,
  col = '#cddcf8',
  limit = 3,
) {
  c.font = size + 'px Pixel, sans-serif'
  const lines: string[] = []
  let prev = ''
  for (const ch of s) {
    if (c.measureText(prev + ch).width > w && lines.length < limit - 1 && !/[、，。！）]/.test(ch)) {
      lines.push(prev)
      prev = ''
    }
    prev += ch
  }
  if (prev) lines.push(prev)
  lines.forEach((l, i) => txt(l, x, y + i * line, size, col, 'left', w))
}
export function star(x: number, y: number, size: number, col: string) {
  for (let i = -size; i <= size; i++) {
    const w = Math.round((size - Math.abs(i)) ** 3 / size ** 2)
    rect(x - w * 2, y + i * 2, 2 + w * 4, 2, col)
  }
}
export function arrow(x: number, y: number, dir = 1, n = 5, col = yellow) {
  for (let k = 0; k < n; k++) rect(x + dir * k * 4, y - (n - k) * 4 + 2, 4, (n - k) * 8 - 4, col)
}
// Keycaps also take punctuation, arrows and mixed labels like Shift+空格.
// The condensed font keeps long names legible in a fixed-width HUD slot.
export function keyFace(s: string, x: number, y: number, w: number, color: string, size = 12) {
  if (/^[a-zA-Z0-9+]+$/.test(s) && s.length * size <= w + 2)
    en(s, x, y, size, color, 'center', w)
  else txt(s, x, y - 1, size + 8, color, 'center', w)
}
export function keySpan(label: string, min = 36, max = 90) {
  const ideal = /^[a-zA-Z0-9+]+$/.test(label) ? label.length * 12 : label.replace(/[^ -~]/g, 'xx').length * 10
  return Math.min(max, Math.max(min, ideal + 12))
}
export function key(s: string, x: number, y: number, w: number, color = '#d5e2ff') {
  box(x, y - 13, w, 27, '#7080ac', 3)
  box(x, y - 13, w, 24, color, 3)
  box(x + 2, y - 11, w - 4, 20, '#131739', 2)
  keyFace(s, x + w / 2, y, w - 6, color)
}
export function lines(x: number, y: number, w: number, h: number, color: string) {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  for (let j = x - h; j < x + w; j += 12)
    poly([j, y + h, j + 6, y + h, j + 6 + h * 0.68, y, j + h * 0.68, y], color)
  c.restore()
}
export function vignette() {
  const g = c.createRadialGradient(640, 340, 260, 640, 340, 780)
  g.addColorStop(0, '#08052600')
  g.addColorStop(1, '#030218bd')
  rect(0, 0, W, H, g)
}
export function sky(t: number) {
  rect(0, 0, 1280, 720, grad(0, 720, '#06062a', '#172469', '#37257d', '#07052b'))
  for (let i = 0; i < 86; i++) {
    const x = Math.floor(((i * 217 + t * 0.13) % 1280) / 2) * 2,
      y = 4 + ((i * i * 27 + 13 * i) % 700)
    rect(x, y, 2 + (i % 2) * 2, 2, i % 3 === 0 ? '#6277f8' : '#616cb7')
  }
  for (let i = 0; i < 24; i++)
    poly([i * 98 - 840, 720, i * 98 - 786, 720, i * 98 - 100, 0, i * 98 - 154, 0], '#06082c26')
  for (let i = -16; i <= 16; i++)
    poly([635 + i * 30, 435, 636 + i * 30, 435, 644 + i * 160, 720, 640 + i * 160, 720], '#7287fd57')
  for (let j = 0; j < 13; j++) rect(0, 435 + ((j + t * 0.008) % 13) ** 2 * 1.67, 1280, 2, '#7287fd57')
  vignette()
}
export function shadow(x: number, y: number, w: number) {
  c.fillStyle = '#04021882'
  c.beginPath()
  c.ellipse(Math.round(x), Math.round(y), w, Math.round(w * 0.16), 0, 0, 7)
  c.fill()
}
