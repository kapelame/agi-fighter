import test from 'node:test'
import assert from 'node:assert/strict'
import { openDB } from './local.mjs'
import { handle } from './server.mjs'

function setup(t) {
  const db = openDB()
  t.after(() => db.close())
  const send = async (body, status = 200, origin = 'https://game.test') => {
    const request = new Request('https://game.test/api/room', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    const response = await handle(request, db)
    const data = await response.json()
    assert.equal(response.status, status, data.error)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (status !== 200) assert.ok(data.error)
    return data
  }
  const sync = (seat, seq, data = '', status) => send({ a: 'sync', ...seat, seq, data }, status)
  return { db, send, sync }
}

test('Room codes, exclusive seats, synchronized mailboxes and explicit leave', async (t) => {
  const { send, sync } = setup(t)
  const host = await send({ a: 'create' })
  assert.match(host.code, /^[A-HJ-NP-Z2-9]{8}$/)
  assert.equal(host.side, 0)
  assert.deepEqual(await sync(host, 0, 'rtc'), { peer: 'waiting', seq: -1, data: '' })
  const guest = await send({ a: 'join', code: ' ' + host.code.toLowerCase() + ' ' })
  assert.equal(guest.side, 1)
  assert.notEqual(guest.token, host.token)
  await send({ a: 'join', code: host.code }, 409)
  assert.deepEqual(await sync(host, 7, 'snapshot'), { peer: 'here', seq: -1, data: '' })
  await sync(host, 6, 'late')
  await sync(host, 7, 'duplicate')
  assert.deepEqual(await sync(guest, 2, '1P'), { peer: 'here', seq: 7, data: 'snapshot' })
  assert.deepEqual(await sync(host, 8), { peer: 'here', seq: 2, data: '1P' })
  assert.deepEqual(await send({ a: 'leave', ...guest }), { ok: true })
  assert.deepEqual(await sync(host, 9), { peer: 'left', seq: -1, data: '' })
  await send({ a: 'join', code: host.code }, 404)
})

test('Reject invalid inputs, foreign requests, swapped credentials and oversized UTF-8 payloads', async (t) => {
  const { send, sync } = setup(t)
  await send('not JSON', 400)
  await send({ a: 'create' }, 403, 'https://other.test')
  await send({ a: 'join', code: 'OOPS' }, 400)
  const host = await send({ a: 'create' })
  const guest = await send({ a: 'join', code: host.code })
  await sync({ ...guest, side: 0 }, 1, '', 403)
  await send({ ...host, side: 1, a: 'leave' }, 403)
  for (const seq of [null, '1', -1, 4.2, 1e20]) await sync(host, seq, '', 400)
  await sync(host, 0, null, 400)
  await sync(host, 1, '猫'.repeat(5000), 413)
  const data = '\u0000'.repeat(14 * 1024)
  await sync(host, 2, data)
  assert.equal((await sync(guest, 2)).data, data)
})

test('Liveness expires for either seat, while recent snapshots remain usable', async (t) => {
  const { db, send, sync } = setup(t)
  const host = await send({ a: 'create' })
  const guest = await send({ a: 'join', code: host.code })
  const seenAt = (n) =>
    db
      .prepare('UPDATE fight_rooms SET seen1 = ? WHERE code = ?')
      .bind(Date.now() - n, host.code)
      .run()
  await seenAt(40_000)
  assert.equal((await sync(host, 1)).peer, 'here')
  await seenAt(91_000)
  assert.equal((await sync(host, 2)).peer, 'left')
  assert.equal((await sync(guest, 2)).peer, 'left')
  await seenAt(180_000)
  const fresh = await send({ a: 'create' })
  await sync(host, 3, '', 403)
  assert.equal((await sync(fresh, 0)).peer, 'waiting')
})
