// Take the same build as the offline copy, but cache the art independently
// so returning players only download images that actually changed.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import sharp from 'sharp'
import { gameMediaFiles } from '../net/game-assets.mjs'

const dir = 'dist/web'
const page = readFileSync('index.html', 'utf8')
const image = /<img [^>]*?id="([^"]+)"[^>]*?src="data:image\/(?:webp|png);base64,([a-zA-Z0-9+/=]+)"/g
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir + '/media', { recursive: true })
let html = '', cursor = 0, count = 0, total = 0
for (const match of page.matchAll(image)) {
  const id = match[1]
  const width = id === 'keyart' ? 1600 : ({ m: 1160, r: 900, s: 946 })[id[0]] ?? 1280
  // The indexed victory portraits are already at native pixel resolution.
  const source = Buffer.from(match[2], 'base64')
  const data = id === 'victory-atlas' ? source : await sharp(source)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: id === 'keyart' ? 88 : 80, alphaQuality: 92 }).toBuffer()
  const name = createHash('sha256').update(data).digest('hex') + '.webp'
  writeFileSync(dir + '/media/' + name, data)
  html += page.slice(cursor, match.index) + match[0].split('src="')[0] + 'src="./media/' + name + '"'
  cursor = match.index + match[0].length
  total += data.length
  count++
}
html += page.slice(cursor)
if (!gameMediaFiles(html) || /data:image\/(webp|png);base64,/.test(html)) throw Error('Incomplete sprite extraction')
writeFileSync(dir + '/index.html', html)
console.log('Prepared', count, 'images,', (total / 1048576).toFixed(2), 'MiB for web')
