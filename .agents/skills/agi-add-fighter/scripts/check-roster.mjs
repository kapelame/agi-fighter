// Run from the game root. Use its installed dependencies even for a user-level skill.
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { strict as assert } from 'node:assert'

const { values: { web, expect } } = parseArgs({ options: {
  web: { type: 'boolean' }, expect: { type: 'string' },
} })
const manifest = resolve('package.json')
const local = createRequire(manifest)
if (!existsSync('src/data/fighters.ts') || local(manifest).name !== 'agi-fighter')
  throw Error('请在 AGI 格斗源码根目录执行')
if (expect !== undefined && !/^[1-9]\d*$/.test(expect)) throw Error('--expect 需要正整数总人数')
if (!existsSync('node_modules/tsx') || !existsSync('node_modules/sharp'))
  throw Error('请先在游戏根目录运行 npm ci 安装项目依赖')
const sharp = local('sharp')
const { require: load } = local('tsx/cjs/api')
const src = file => load('./src/' + file + '.ts', manifest)
const { fighters } = src('data/fighters')
const { summons } = src('data/summons')
const { passives } = src('data/passives')
const { actions } = src('data/finishers')
const { fighterBios, summonLines, winQuotes, mirrorQuotes } = src('data/lore')
const { galleryVictory } = src('ui/victory-data')
const { Battle, partnerHP } = src('engine/battle')
const { partnerSkills } = src('engine/partner-skills')
const { validFighter, validLineup, rulesVersion, checksum } = src('net/rules')
const { styleNames } = src('art/choreography')
const { drawFighter, drawFace } = src('art/fighters')
const { drawSummon, drawSummonFace } = src('art/summons')
const { tones, mark, drawPartnerCel } = src('art/model-fighter')
const { frames, atlasSizes } = src('art/frames')
const errors = []
async function check(label, fn) {
  try { await fn() }
  catch (error) { errors.push(label + ' · ' + error.message) }
}

const n = fighters.length
console.log('格斗家 ' + n + ' 位，下一空闲 ID ' + n + '，联机规则 v' + rulesVersion)
if (expect && n !== Number(expect)) errors.push('预期 ' + expect + ' 位，实际 ' + n + ' 位')
const tables = { summons, passives, actions, partnerHP, partnerSkills, styleNames, tones,
  fighterBios, summonLines, winQuotes, mirrorQuotes }
for (const [key, list] of Object.entries(tables)) {
  if (list.length !== n) errors.push(key + ' 有 ' + list.length + ' 行，预期 ' + n)
}
if (!n || validFighter(n) || validFighter(-1)) errors.push('请核对 src/net/rules.ts 的编号边界')

// Use real draw functions to resolve packed e/s rows, portraits and feet.
// This stub checks coordinate math only. It does not assess the artwork.
const sizes = new Map()
for (const name of [...Object.keys(frames), 'cuts', 'victory']) {
  await check(name + '.webp', async () => {
    const { width, height, hasAlpha } = await sharp('assets/atlases/' + name + '.webp').metadata()
    sizes.set(name + '-atlas', { naturalWidth: width, naturalHeight: height })
    if (!frames[name]) return
    assert.deepEqual(atlasSizes[name], [width, height], 'atlasSizes 与原图尺寸不符')
    if (!name.startsWith('pair')) assert(hasAlpha, '动作图集缺少透明通道')
    for (const [i, rect] of frames[name].entries()) {
      const [x, y, w, h] = rect
      assert(rect.length === 4 && rect.every(Number.isInteger) && x >= 0 && y >= 0 &&
        w > 0 && h > 0 && x + w <= width && y + h <= height, '裁切框越界 #' + i)
    }
  })
}
const coords = (...args) => assert(args.every(Number.isFinite), '绘制坐标缺失或非有限数')
const ctx = {
  save() {}, restore() {}, beginPath() {}, clip() {}, fill() {},
  rect: coords, arc: coords, translate: coords, scale: coords, rotate: coords, fillRect: coords,
  drawImage(image, ...args) {
    assert(image, '找不到图集')
    coords(...args)
    if (args.length === 8 && image.naturalWidth) {
      const [x, y, w, h] = args
      assert(x >= 0 && y >= 0 && x + w <= image.naturalWidth && y + h <= image.naturalHeight,
        '裁切超出图集，请核对头像和分组索引')
    }
  },
}
globalThis.document = { getElementById: id => sizes.get(id), createElement: () => ({ getContext: () => ctx }) }

for (const [id, f] of fighters.entries()) {
  const s = summons[id]
  const label = id + ' ' + f.name + ' / ' + (s?.name || '缺伙伴')
  console.log([label, passives[id]?.name || '缺被动', partnerSkills[id]?.name || '缺自动技'].join(' / '))
  await check(label, () => {
    assert(f.id === id && s?.id === id && s.name && typeof s.onCast === 'function', '人物与伙伴未配对')
    assert(validLineup([id, 0, 0, id]) && validFighter(galleryVictory(id).rival), '阵容或图鉴对手无效')
    assert(partnerHP[id] > 0 && partnerSkills[id]?.name && passives[id]?.name && actions[id]?.keys.length,
      '缺少伙伴血量、技能、被动或斩杀')
    assert(['lp', 'hp', 'lk', 'hk'].every(key => f.basics[key]) && styleNames[id]?.length === 4, '缺少普攻或拳路')
    assert(f.specials.length === 4 && new Set(f.specials.map(m => m.technique)).size === 4, '四个招式槽未配齐')
    assert(['skin', 'trousers', 'hair', 'coat'].every(k => f.palette?.[k]?.length === 6)
      && s.palette?.length === 8 && tones[id]?.length === 3, '人物或伙伴调色板不完整')
  })
  await check(label + ' · 图集', () => {
    for (const prefix of ['f', 'm', 'r']) assert(frames[prefix + id]?.length === 12, prefix + id + ' 应有 12 格')
    drawFace(ctx, id, 0, 0, 80)
    drawSummonFace(ctx, id, 0, 0, 80)
    for (const pose of ['idle', 'walk', 'guard', 'ko', 'crouch', 'hp', 'lk', 'hk', 'win'])
      drawFighter(ctx, id, 640, 590, 248, 1, pose, 3, pose === 'ko' ? 1 : 0.5)
    for (const pose of ['idle', 'cast', 'win']) drawSummon(ctx, id, 0, 0, 200, 1, pose, 1)
    for (let k = 0; k < 12; k++) drawPartnerCel(ctx, id, k, 0, 0, 200, 1)
    mark(ctx, id, 0, 0, 2)
  })
  await check(label + ' · 召唤重算', () => {
    const b = new Battle([id, 0], 'vs', 1)
    b.state = 'fight'
    const p = b.players[0]
    p.meter = 100
    function play() {
      b.step([new Set(['summon']), new Set()])
      for (let t = 0; t < 180; t++) b.step([new Set(), new Set()])
      assert(p.ally?.model && p.ally.id === id && p.ally.maxHp === partnerHP[id], '出场后找不到预期伙伴')
      return checksum(b)
    }
    const restore = b.checkpoint()
    const first = play()
    restore()
    assert.equal(play(), first, '回滚后校验值改变')
  })
}

if (web) await check('网页版', () => {
  const { gameMediaFiles } = local('./net/game-assets.mjs')
  const html = readFileSync('dist/web/index.html', 'utf8')
  const files = gameMediaFiles(html)
  assert(files, '网页图片清单不完整')
  for (const file of files) assert(existsSync('dist/web/' + file), '缺失 ' + file)
  for (const name of Object.keys(frames)) {
    const id = 'id="' + name + '-atlas"'
    assert(html.includes(id), 'build.mjs 未打包 ' + name)
    assert(gameMediaFiles(html.replace(id, 'id="omitted"')) === null, 'net/game-assets.mjs 未要求 ' + name)
  }
})
if (errors.length) {
  for (const error of errors) console.error('✗ ' + error)
  process.exitCode = 1
} else console.log('通过名册、图集、召唤重算' + (web ? '和网页图片清单' : '') + '检查')
