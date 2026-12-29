import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const usage = '用法：node measure-atlas.mjs <透明 PNG 或 WebP> <列数> <行数> [--xs 0,…,原宽] [--ys 0,…,原高]'

function edges(raw, count, size, axis) {
  if (!/^[1-9]\d*$/.test(count) || Number(count) > size)
    throw Error(`${axis} 轴格数须为 1 到 ${size} 的整数`)
  const n = Number(count)
  if (raw === undefined) return Array.from({ length: n + 1 }, (_, i) => Math.round(size * i / n))
  const list = raw.split(',')
  const values = list.map(Number)
  if (values.length !== n + 1 || values[0] !== 0 || values[n] !== size ||
      list.some((s, i) => !/^\d+$/.test(s) || (i > 0 && values[i] <= values[i - 1])))
    throw Error(`--${axis}s 需要 ${n + 1} 个严格递增的整数，从 0 到 ${size}，用逗号分隔`)
  return values
}

async function measure() {
  const [file, cols, rows, ...options] = process.argv.slice(2)
  if (!rows || options.length % 2) throw Error(usage)
  const cuts = new Map()
  for (let i = 0; i < options.length; i += 2) {
    const key = options[i]
    if (!['--xs', '--ys'].includes(key) || cuts.has(key)) throw Error(usage)
    cuts.set(key, options[i + 1])
  }

  if (!existsSync(file)) throw Error(`找不到图片 ${file}`)
  const require = createRequire(resolve('package.json'))
  const sharp = require('sharp')
  const image = sharp(file)
  const { format, width, height, hasAlpha, pages } = await image.metadata()
  if (!['png', 'webp'].includes(format) || !hasAlpha || pages > 1)
    throw Error('请使用带透明通道的单张 PNG 或 WebP 图集')
  const xs = edges(cuts.get('--xs'), cols, width, 'x')
  const ys = edges(cuts.get('--ys'), rows, height, 'y')
  const alpha = await image.toColourspace('srgb').extractChannel('alpha').raw().toBuffer()
  if (!alpha.some(a => a < 128)) throw Error('未找到透明背景，请检查原图')
  const frames = []
  for (let r = 0; r < ys.length - 1; r++) {
    for (let c = 0; c < xs.length - 1; c++) {
      let left = width, top = height, right = -1, bottom = -1
      for (let y = ys[r]; y < ys[r + 1]; y++) {
        for (let x = xs[c]; x < xs[c + 1]; x++) {
          if (alpha[y * width + x] < 128) continue
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y)
        }
      }
      const cell = `第 ${r + 1} 行第 ${c + 1} 列`
      if (right < 0) throw Error(`${cell} 为空，请检查分界线`)
      if (left === xs[c] || right + 1 === xs[c + 1] || top === ys[r] || bottom + 1 === ys[r + 1])
        console.error(`${cell} 碰到格边，请检查是否截断或混入相邻动作`)
      frames.push([left, top, right + 1 - left, bottom + 1 - top])
    }
  }
  console.log(JSON.stringify(frames))
}

measure().catch(error => {
  console.error('测量图集失败，' + (error.code === 'MODULE_NOT_FOUND' ? '请在游戏根目录运行 npm ci' : error.message))
  process.exitCode = 1
})
