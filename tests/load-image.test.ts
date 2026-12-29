import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { loadImage } from '../src/ui/load-image.ts'

const art = 'https://game.test/agi-fighter/media/art.webp?v=42'

test('A cached decode failure retries only the failed resource with a fresh URL', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const seen: string[] = []
  const img = {
    src: art,
    async decode() {
      seen.push(this.src)
      if (seen.length < 4) throw new Error('corrupt')
    },
  }
  const ready = loadImage(img)
  for (const delay of [500, 1000, 1500]) {
    await setImmediate()
    t.mock.timers.tick(delay)
  }
  await ready
  assert.equal(seen[0], art)
  assert.equal(new Set(seen).size, 4)
  for (const src of seen) {
    const url = new URL(src)
    assert.equal(url.origin + url.pathname, art.split('?')[0])
    assert.equal(url.searchParams.get('v'), '42')
  }
})

test('Four failed downloads surface the last error to the retry button', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let attempts = 0
  const failed = assert.rejects(loadImage({
    src: art,
    async decode() { throw new Error('failure ' + ++attempts) },
  }), /failure 4/)
  for (const delay of [500, 1000, 1500]) {
    await setImmediate()
    t.mock.timers.tick(delay)
  }
  await failed
  assert.equal(attempts, 4)
})

test('Offline artwork never gets an HTTP retry parameter', async () => {
  const src = 'data:image/webp;base64,AAAA'
  const img = { src, async decode() { throw new Error('broken inline image') } }
  await assert.rejects(loadImage(img), /broken inline image/)
  assert.equal(img.src, src)
})

test('The full roster decodes within a bounded pool, even with uneven frame sizes', async () => {
  const { loadAtlasImages } = await import('../src/ui/load-image.ts')
  const seen = new Set<number>()
  let active = 0
  const art = Array.from({ length: 58 }, (_, i) => ({
    src: 'data:image/webp;base64,abcd',
    async decode() {
      assert(!seen.has(i))
      seen.add(i)
      assert(++active <= 4)
      if (i % 3) await setImmediate()
      active--
    },
  }))
  await loadAtlasImages(art)
  assert.equal(seen.size, art.length)
  assert.equal(active, 0)
  await assert.rejects(loadAtlasImages([{ src: 'data:,', async decode() { throw Error('broken inline') } }]), /broken inline/)
})
