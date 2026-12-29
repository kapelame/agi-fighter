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

const team = (t) => {
  const { db, send } = setup(t)
  const create = () => send({ a: 'teamCreate' })
  const join = (code, side, status) => send({ a: 'teamJoin', code, side }, status)
  const sync = (seat, seq, data, extra = {}, status) =>
    send({ a: 'teamSync', ...seat, seq, data, ...extra }, status)
  const leave = (seat, status) => send({ a: 'teamLeave', ...seat }, status)
  return { db, send, create, join, sync, leave }
}

test('Team code isolation, atomic allocation, authenticated snapshots and leave after kickoff', async (t) => {
  const { send, create, join, sync, leave } = team(t)
  const host = await create()
  assert.match(host.code, /^T[A-HJ-NP-Z2-9]{7}$/)
  assert.equal(host.side, 0)
  const duel = await send({ a: 'create' })
  assert.notEqual(duel.code[0], 'T')
  await send({ a: 'join', code: host.code }, 404)
  await join(duel.code, undefined, 404)
  assert.equal((await send({ a: 'join', code: duel.code })).side, 1)
  const teammate = await join(' ' + host.code.toLowerCase() + ' ', 2)
  assert.equal(teammate.side, 2)
  await join(host.code, 2, 409)
  const guests = await Promise.all([join(host.code), join(host.code)])
  const seats = [host, ...guests, teammate].sort((x, y) => x.side - y.side)
  assert.deepEqual(seats.map((x) => x.side), [0, 1, 2, 3])
  await join(host.code, undefined, 409)
  const data = ['操控', 'test\0value', '2v2\n\"\\', '🎮']
  await Promise.all(seats.map((x, i) => sync(x, 5 + i, data[i])))
  const locked = await sync(host, 10, 'start', { lock: 15 })
  assert.equal(locked.locked, true)
  assert.equal(new Set(locked.seats.map((x) => x.id)).size, 4)
  assert.deepEqual(locked.seats.map((x) => x.seq), [10, 6, 7, 8])
  assert.deepEqual(locked.seats.map((x) => x.data), ['start', ...data.slice(1)])
  for (const peer of locked.seats) assert.deepEqual(Object.keys(peer).sort(), ['data', 'id', 'seq'])
  await sync(teammate, 6, 'old')
  const late = await sync(host, 9, 'late', { lock: 0 })
  assert.equal(late.locked, true)
  assert.ok(late.revision > locked.revision)
  assert.deepEqual(late.seats, locked.seats)
  assert.deepEqual(await leave(teammate), { ok: true })
  await sync(host, 11, 'post-game', {}, 410)
  await join(host.code, undefined, 404)
})

test('Team lobby supports sparse CPU seats, roster guards, replacement and rematch', async (t) => {
  const { create, join, sync, leave } = team(t)
  const host = await create()
  const first = await join(host.code, 2)
  const lobby = await sync(host, 1, 'pick')
  assert.equal(lobby.locked, false)
  assert.equal(lobby.seats[1], null)
  assert.equal(lobby.seats[3], null)
  const lockIds = lobby.seats.map((x) => x?.id ?? null)
  await sync(host, 2, 'start', { lock: 7 }, 409)
  await leave(first)
  assert.equal((await sync(host, 3, 'pick')).seats[2], null)
  const next = await join(host.code, 2)
  await sync(first, 5, 'replay', {}, 403)
  await leave(first, 403)
  await sync(host, 4, 'start', { lock: 5, lockIds }, 409)
  const changed = await sync(host, 5, 'pick')
  assert.notEqual(changed.seats[2].id, lobby.seats[2].id)
  assert.equal(changed.seats[2].seq, -1)
  assert.equal(changed.seats[2].data, '')
  const ready = changed.seats.map((x) => x?.id ?? null)
  assert.equal((await sync(host, 6, 'start', { lock: 5, lockIds: ready })).locked, true)
  await join(host.code, undefined, 409)
  assert.equal((await sync(next, 7, 'done')).locked, true)
  assert.equal((await sync(host, 7, 'again', { lock: 0 })).locked, false)
  assert.equal((await join(host.code)).side, 1)
  assert.equal((await sync(host, 8, 'start2', { lock: 7 })).locked, true)
  await leave(host)
  await sync(next, 9, 'post', {}, 410)
})

test('Team room validates seat credentials, lock scope, request sequences and UTF-8 limits', async (t) => {
  const { create, join, sync, leave } = team(t)
  const host = await create()
  const guest = await join(host.code)
  for (const side of [-1, 0, 4, 4.5, '2', null, []]) await join(host.code, side, 400)
  await leave({ ...guest, side: 0 }, 403)
  await sync({ ...guest, side: 0 }, 1, '', { lock: 3 }, 403)
  await sync(guest, 1, '', { lock: 3 }, 403)
  await sync(guest, 1, '', { lock: 0 }, 403)
  for (const seq of [null, -1, 1.1, 1e24, '8']) await sync(guest, seq, '', {}, 400)
  for (const lock of [1, -1, 2, 4, 8, 16, '3']) await sync(host, 1, '', { lock }, 400)
  await sync(host, 1, '', { lock: 3, lockIds: [] }, 400)
  await sync(guest, 1, null, {}, 400)
  await sync(guest, 1, '猫'.repeat(5000), {}, 413)
  const max = '\u0000'.repeat(14 * 1024)
  await sync(guest, 1, max)
  assert.equal((await sync(host, 1, '')).seats[1].data, max)
})

test('Stale lobby guests can be replaced, stale match seats end the game for all peers', async (t) => {
  const { db, create, join, sync } = team(t)
  const host = await create()
  const expire = () =>
    db.prepare("UPDATE fight_rooms SET data0=json_set(data0, '$[1].seen', ?) WHERE code=?")
      .bind(Date.now() - 91_000, 'team:' + host.code).run()
  const guest = await join(host.code)
  await expire()
  await sync(guest, 2, 'late', {}, 410)
  assert.equal((await sync(host, 2, 'pick')).seats[1], null)
  const replacement = await join(host.code, 1)
  assert.equal((await sync(host, 3, 'start', { lock: 3 })).locked, true)
  await expire()
  await sync(host, 4, 'ongoing', {}, 410)
  await sync(replacement, 2, 'late', {}, 410)
  await join(host.code, 1, 409)
})
