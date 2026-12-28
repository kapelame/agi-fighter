import { atlasSizes, frames } from './frames'
type Ctx = CanvasRenderingContext2D
const cache = new Map<string, HTMLCanvasElement>()

// Centre of Luo Fuli's beauty mark in each cropped, full-size cel.
// Skip the two frames with eyes squeezed shut.
const beautyMarks: Record<string, Record<number, [number, number]>> = {
  f8: {
    0: [113, 81], 1: [104, 83], 2: [132, 82], 3: [221, 82],
    4: [127, 76], 5: [202, 75], 6: [89, 80], 7: [86, 78],
    8: [136, 88], 10: [108, 79], 11: [119, 77],
  },
  m8: {
    0: [87, 74], 1: [94, 77], 2: [142, 76], 3: [225, 79],
    4: [130, 77], 5: [159, 78], 6: [232, 71], 7: [165, 78],
    8: [91, 78], 9: [111, 72], 10: [257, 86], 11: [233, 77],
  },
  e2: { 8: [127, 85], 9: [85, 85], 10: [140, 86] },
}

// Round the two ends of each interval independently to keep adjacent crops
// consistent. Cache at the decoded resolution so mobile uses less memory.
export function sprite(name: string, idx: number) {
  const key = name + '-' + idx
  const cached = cache.get(key)
  if (cached) return cached
  const [x, y, w, h] = frames[name][idx]
  const [sourceWidth, sourceHeight] = atlasSizes[name]
  const img = document.getElementById(name + '-atlas') as HTMLImageElement
  const sx = img.naturalWidth / sourceWidth
  const sy = img.naturalHeight / sourceHeight
  const left = Math.round(x * sx)
  const top = Math.round(y * sy)
  const width = Math.round((x + w) * sx) - left
  const height = Math.round((y + h) * sy) - top
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  const c = layer.getContext('2d')!
  c.imageSmoothingEnabled = false
  c.drawImage(img, left, top, width, height, 0, 0, width, height)
  const mark = beautyMarks[name]?.[idx]
  if (mark) {
    const size = Math.max(1, Math.round(4 * sx))
    c.fillStyle = '#3e1826'
    c.fillRect(
      Math.round((x + mark[0]) * sx - size / 2) - left,
      Math.round((y + mark[1]) * sy - size / 2) - top,
      size,
      size,
    )
  }
  cache.set(key, layer)
  return layer
}
export function stamp(c: Ctx, cel: HTMLCanvasElement, x: number, y: number, h: number, anchor = 0.5) {
  const w = Math.round((h * cel.width) / cel.height)
  c.drawImage(cel, Math.round(x - w * anchor), Math.round(y - h), w, Math.round(h))
}
export function portrait(
  c: Ctx,
  cel: HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
  dir: number,
  ax: number,
  r: number,
  ay = 0,
) {
  const scale = cel.height * r
  c.save()
  c.translate(Math.round(x + (dir < 0 ? size : 0)), Math.round(y))
  c.scale(dir < 0 ? -1 : 1, 1)
  c.imageSmoothingEnabled = false
  c.beginPath()
  c.rect(0, 0, size, size)
  c.clip()
  const offX = cel.width * ax - scale * 0.5
  c.drawImage(
    cel,
    Math.round((-offX * size) / scale),
    Math.round((-ay * cel.height * size) / scale),
    Math.round((cel.width * size) / scale),
    Math.round((cel.height * size) / scale),
  )
  c.restore()
}
