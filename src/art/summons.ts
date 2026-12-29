import { sprite, stamp } from './atlas'
// Palette order: deep shade, shade, midtone,
// hair light, hair glint, iris, iris light, effect accent.
export const summonPalettes: string[][] = [
  ['#64548b', '#9b8ec2', '#d0c9eb', '#f0edff', '#ffffff', '#8762dc', '#e3bbff', '#88e8ff'],
  ['#6d2436', '#aa3b29', '#e56131', '#ff9952', '#ffe4aa', '#b45317', '#ffc72d', '#ff9320'],
  ['#332b88', '#5749be', '#7566e8', '#91acff', '#c5fbff', '#c33191', '#ff8be6', '#ffd557'],
  ['#191d58', '#243075', '#3356ae', '#5288e6', '#8ce4ff', '#3553bc', '#6cdcff', '#45dfef'],
  ['#444275', '#8178b4', '#c1c7f4', '#f0f0ff', '#ffffff', '#6b72d4', '#99e6ff', '#ffdf79'],
  ['#111229', '#1a1f3a', '#303256', '#515178', '#8baaf0', '#424a7f', '#83d5f2', '#7ea4ff'],
  ['#9b3540', '#d0534c', '#ff856a', '#ffb686', '#fff4c2', '#c84727', '#ffb62e', '#ff407d'],
  ['#121533', '#1c2251', '#303a62', '#496193', '#9dbff8', '#304575', '#81e1f8', '#e01038'],
  ['#694453', '#ae8e92', '#e3d3d3', '#fff1eb', '#ffffff', '#d44a08', '#ffaa16', '#ff6000'],
  ['#211621', '#39222a', '#5f3936', '#845449', '#c89175', '#412128', '#aa7450', '#56e4ff'],
]
type Ctx = CanvasRenderingContext2D
export function drawSummon(
  c: Ctx,
  id: number,
  x: number,
  y: number,
  h: number,
  dir: number,
  pose: string,
  t: number,
) {
  const k = pose === 'win' ? 2 : pose === 'cast' ? 1 : 0
  const cell = sprite('s' + Math.floor(id / 3), 3 * (id % 3) + k)
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(dir < 0 ? -1 : 1, 1)
  c.imageSmoothingEnabled = false
  let height = h
  if (k === 1 && id === 3) height *= 0.78
  const u = t + id * 11
  const offset = k === 1 && id === 3 ? 0 : -Math.round(Math.sin(u * 0.11) * (pose === 'cast' ? 5 : 3))
  stamp(c, cell, Math.sin(u * 0.041) * 2, offset, height)
  c.restore()
}
export function drawSummonFace(c: Ctx, id: number, x: number, y: number, size: number, dir = 1) {
  if (id === 9) {
    // Keep the icon's sky-blue disk behind the original bob and white collar.
    c.save()
    c.translate(Math.round(x + (dir < 0 ? size : 0)), Math.round(y))
    c.scale(dir < 0 ? -1 : 1, 1)
    c.imageSmoothingEnabled = false
    c.fillStyle = '#b4e1ff'
    c.beginPath()
    c.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
    c.fill()
    c.drawImage(sprite('pair9', 1), 0, 0, size, size)
    c.restore()
    return
  }
  const img = document.getElementById('cuts-atlas') as HTMLImageElement
  const q = img.naturalWidth / 3
  c.save()
  c.translate(Math.round(x + (dir < 0 ? size : 0)), Math.round(y))
  c.scale(dir < 0 ? -1 : 1, 1)
  c.imageSmoothingEnabled = false
  c.drawImage(
    img,
    Math.round((id % 3) * q + 3),
    Math.round(Math.floor(id / 3) * q + 3),
    q - 6,
    q - 6,
    0,
    0,
    size,
    size,
  )
  c.restore()
}
