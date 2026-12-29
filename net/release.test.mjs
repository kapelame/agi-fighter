import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { gameClient, gameMedia, publishGame } from './release.mjs'

const base = 'https://example.com/agi-fighter/'
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const digest = data => createHash('sha256').update(data).digest('hex')
const image = 'test bytes'
const media = 'media/' + digest(image) + '.webp'
const page = '<main id="cab">' + ('<img src="./' + media + '">').repeat(35) + '</main>'

function environment() {
  const objects = new Map()
  return {
    AGI_GAME_VERIFY_KEY: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    BUCKET: {
      head: async k => objects.get(k),
      get: async k => objects.get(k),
      async put(k, body, { customMetadata, onlyIf }) {
        if (objects.has(k) ? onlyIf.etagMatches !== objects.get(k).etag : onlyIf.etagDoesNotMatch !== '*') return null
        const object = { body, customMetadata, etag: digest(Buffer.from(body)) }
        objects.set(k, object)
        return object
      },
    },
  }
}

function send(env, file, bytes, run = 1, age = 0, body = bytes) {
  const sha = String(run).padStart(40, '0')
  const time = Date.now() - age
  const hash = digest(bytes)
  const payload = Buffer.from([file, run, sha, time, hash].join('\n'))
  const signature = sign('sha256', payload, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64')
  return publishGame(new Request(base + 'api/publish/' + file, {
    method: 'POST', body,
    headers: {
      'content-length': String(Buffer.byteLength(body)),
      'x-game-time': String(time), 'x-game-sha': sha, 'x-game-run': String(run),
      'x-game-signature': signature, 'x-game-digest': hash,
    },
  }), env, file)
}

test('Only complete builds replace the previous game, without changing the entry URL', async () => {
  const env = environment()
  const read = () => gameClient(new Request(base), env, 'bundled copy')
  assert.equal((await send(env, 'index.html', page)).status, 422)
  assert.equal(await (await read()).text(), 'bundled copy')
  assert.equal((await send(env, media, image)).status, 204)
  assert.equal((await send(env, 'index.html', page, 2)).status, 204)
  assert.equal((await send(env, 'index.html', page + 'out of order', 1)).status, 409)
  assert.equal((await send(env, 'index.html', 'missing images', 3)).status, 422)
  assert.equal(await (await read()).text(), page)
  const head = await gameClient(new Request(base, { method: 'HEAD' }), env, 'unused')
  assert.equal(head.headers.get('x-agi-revision'), '2'.padStart(40, '0'))
  assert.equal(head.headers.get('cache-control'), 'no-store')
  assert.equal(head.body, null)
  const art = await gameMedia(new Request(base + media), env, media)
  assert.equal(await art.text(), image)
  assert.match(art.headers.get('cache-control'), /immutable/)
  env.BUCKET.get = async () => { throw Error('storage unavailable') }
  assert.equal(await (await read()).text(), 'bundled copy')
})

test('Unsigned, stale or corrupted updates are rejected and writes are scoped to game files', async () => {
  const env = environment()
  const empty = new Request(base, { method: 'POST' })
  assert.equal((await publishGame(empty, env, 'index.html')).status, 403)
  assert.equal((await send(env, 'index.html', page, 1, 360000)).status, 403)
  assert.equal((await send(env, media, image, 1, 0, 'different')).status, 400)
  assert.equal((await send(env, '../index.html', page)).status, 404)
  assert.equal((await send(env, 'api/room', image)).status, 404)
  assert.equal((await send(env, media, 'changed')).status, 403)
  assert.equal(await env.BUCKET.head('agi-fighter/index.html'), undefined)
})
