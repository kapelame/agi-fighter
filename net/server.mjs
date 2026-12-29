// Each participant owns one mailbox. A snapshot contains all unacknowledged
// inputs, so overwriting an older snapshot cannot drop outstanding inputs.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const TTL = 90_000
const MAX_DATA = 14 * 1024
const MAX_JSON = MAX_DATA * 6 + 1024
const encoder = new TextEncoder()

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}
const error = (status, message) => reply({ error: message }, status)
const hex = (bytes) => Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n))
const hash = async (token) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))))
const first = async (db, sql, ...args) =>
  (
    await db
      .prepare(sql)
      .bind(...args)
      .all()
  ).results[0]

async function parse(request) {
  if (Number(request.headers.get('content-length')) > MAX_JSON) return
  const reader = request.body?.getReader()
  if (!reader) return
  let n = 0,
    json = ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.byteLength
    if (n > MAX_JSON) {
      await reader.cancel()
      return
    }
    json += decoder.decode(value, { stream: true })
  }
  return JSON.parse(json + decoder.decode())
}

async function create(db, now) {
  const token = hex(randomBytes(16))
  const auth = await hash(token)
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = Array.from(randomBytes(8), (x) => LETTERS[x & 31]).join('')
    if (code.startsWith('T')) continue
    const row = await first(
      db,
      'INSERT OR IGNORE INTO fight_rooms(code, auth0, seen0) VALUES (?, ?, ?) RETURNING code',
      code,
      auth,
      now,
    )
    if (row) return reply({ code, side: 0, token })
  }
  return error(503, '创建房间失败，请重试')
}

async function join(db, code, now) {
  const token = hex(randomBytes(16))
  // Claim the guest seat atomically, even for simultaneous joins.
  const seat = await first(
    db,
    `UPDATE fight_rooms SET auth1 = ?, seen1 = ?
    WHERE code = ? AND closed = 0 AND auth1 IS NULL AND seen0 > ? RETURNING code`,
    await hash(token),
    now,
    code,
    now - TTL,
  )
  if (seat) return reply({ code, side: 1, token })
  const full = await first(
    db,
    `SELECT 1 FROM fight_rooms WHERE code = ? AND closed = 0
    AND seen0 > ? AND seen1 > ?`,
    code,
    now - TTL,
    now - TTL,
  )
  return full ? error(409, '房间已满') : error(404, '房间不存在或已过期')
}

async function update(db, code, now, body) {
  const { side, token, seq, data, a } = body
  if ((side !== 0 && side !== 1) || typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token))
    return error(403, '无效的房间凭证')
  const auth = await hash(token)
  // Only validated integer sides appear in column names. All values are bound.
  const where = `code = ? AND auth${side} = ?`
  if (a === 'leave') {
    const row = await first(
      db,
      `UPDATE fight_rooms SET closed = 1, data0 = '', data1 = ''
      WHERE ${where} RETURNING code`,
      code,
      auth,
    )
    return row ? reply({ ok: true }) : error(403, '房间已失效')
  }
  if (!Number.isSafeInteger(seq) || seq < 0 || typeof data !== 'string') return error(400, '同步数据格式错误')
  if (encoder.encode(data).length > MAX_DATA) return error(413, '同步数据过大')

  // A late or duplicate request refreshes presence but never rolls back state.
  // Use one statement for the conditional write and the peer snapshot.
  const other = 1 - side
  const result = await first(
    db,
    `UPDATE fight_rooms SET
    data${side} = CASE WHEN seq${side} < ? THEN ? ELSE data${side} END,
    seq${side} = max(seq${side}, ?), seen${side} = max(seen${side}, ?)
    WHERE ${where} AND closed = 0 AND seen0 > ? AND (seen1 IS NULL OR seen1 > ?)
    RETURNING CASE WHEN seen${other} IS NULL THEN 'waiting' ELSE 'here' END AS peer,
      seq${other} AS seq, data${other} AS data`,
    seq,
    data,
    seq,
    now,
    code,
    auth,
    now - TTL,
    now - TTL,
  )
  if (result) return reply(result)
  const member = await first(db, 'SELECT 1 FROM fight_rooms WHERE ' + where, code, auth)
  return member ? reply({ peer: 'left', seq: -1, data: '' }) : error(403, '房间已失效')
}

// Team rooms use a separate key space in the existing room table. This keeps
// old duel clients and existing deployments working without a schema migration.
// data0 is a four-seat JSON array, seen0 is the host heartbeat (also used by
// the expiry index), seq0 is the room revision, and seq1 is the locked mask.
// All joins and all mailbox updates are atomic, including the returned snapshot.
const teamActions = new Set(['teamCreate', 'teamJoin', 'teamSync', 'teamLeave'])
const teamSeats = [0, 1, 2, 3]
const seatField = (side, field) => `json_extract(data0, '$[${side}].${field}')`
const activeSeat = (side) => `coalesce(${seatField(side, 'seen')}, 0) > ?`
const activeMask = teamSeats.map((i) => `(CASE WHEN ${activeSeat(i)} THEN ${1 << i} ELSE 0 END)`).join(' + ')
const teamKey = (code) => 'team:' + code
const newSeat = async (token, now) => ({
  auth: await hash(token),
  id: hex(randomBytes(8)),
  seen: now,
  seq: -1,
  data: '',
})

async function teamCreate(db, now) {
  const token = hex(randomBytes(16))
  const host = await newSeat(token, now)
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = 'T' + Array.from(randomBytes(7), (x) => LETTERS[x & 31]).join('')
    const row = await first(
      db,
      `INSERT OR IGNORE INTO fight_rooms(code, auth0, seen0, seq0, seq1, data0)
      VALUES (?, ?, ?, 0, 0, ?) RETURNING code`,
      teamKey(code),
      host.auth,
      now,
      JSON.stringify([host, null, null, null]),
    )
    if (row) return reply({ code, side: 0, token })
  }
  return error(503, '创建组队房间失败，请重试')
}

async function teamJoin(db, code, now, side) {
  if (side !== undefined && (!Number.isInteger(side) || side < 1 || side > 3))
    return error(400, '请选择有效的组队席位')
  const token = hex(randomBytes(16))
  const guest = await newSeat(token, now)
  // Only use validated numeric indexes in SQLite paths. Resolve the first
  // available seat inside UPDATE, so even concurrent joins never collide.
  const candidates = side === undefined ? [1, 2, 3] : [side]
  const choose = candidates.map((i) => `WHEN NOT (${activeSeat(i)}) THEN '$[${i}]'`).join(' ')
  const cutoff = now - TTL
  const row = await first(
    db,
    `UPDATE fight_rooms SET seq0 = seq0 + 1,
      data0 = json_set(data0, CASE ${choose} END, json(?))
     WHERE code = ? AND closed = 0 AND seq1 = 0 AND seen0 > ?
       AND NOT (${candidates.map(activeSeat).join(' AND ')}) RETURNING data0`,
    ...candidates.map(() => cutoff),
    JSON.stringify(guest),
    teamKey(code),
    cutoff,
    ...candidates.map(() => cutoff),
  )
  if (row) {
    const index = JSON.parse(row.data0).findIndex((s) => s?.auth === guest.auth)
    return reply({ code, side: index, token })
  }
  const live = await first(
    db,
    'SELECT seq1 FROM fight_rooms WHERE code = ? AND closed = 0 AND seen0 > ?',
    teamKey(code),
    cutoff,
  )
  if (!live) return error(404, '组队房间不存在或已过期')
  return error(409, live.seq1 ? '对战已开始' : side === undefined ? '房间已满' : '这个位置已有人')
}

async function teamUpdate(db, code, now, body) {
  const { side, token, seq, data, lock, lockIds } = body
  if (!teamSeats.includes(side) || typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token))
    return error(403, '无效的房间凭证')
  const where = `code = ? AND closed = 0 AND ${seatField(side, 'auth')} = ?`
  const identity = [teamKey(code), await hash(token)]
  if (body.a === 'teamLeave') {
    // A lobby guest can free up one seat. A locked match cannot safely
    // continue after losing a player, so all peers see the same termination.
    const close = side === 0 ? '1' : 'seq1 > 0'
    const row = await first(
      db,
      `UPDATE fight_rooms SET closed = ${close}, seq0 = seq0 + 1,
       data0 = CASE WHEN ${close} THEN '[]' ELSE json_set(data0,'$[${side}]',NULL) END
       WHERE ${where} RETURNING code`,
      ...identity,
    )
    return row ? reply({ ok: true }) : error(403, '房间已失效')
  }

  if (!Number.isSafeInteger(seq) || seq < 0 || typeof data !== 'string')
    return error(400, '同步数据格式错误')
  if (encoder.encode(data).length > MAX_DATA) return error(413, '同步数据过大')
  if (lock !== undefined) {
    if (side !== 0) return error(403, '只有房主可以开局')
    if (!Number.isInteger(lock) || (lock !== 0 && (lock < 3 || lock > 15 || !(lock & 1))))
      return error(400, '至少需要两位玩家')
  }
  const oldSeq = seatField(side, 'seq')
  const cutoff = now - TTL
  const cutoffs = teamSeats.map(() => cutoff)
  const isLive = `seen0 > ? AND ${activeSeat(side)} AND (seq1 = 0 OR seq1 = (${activeMask}))`
  const member = [...identity, cutoff, cutoff, ...cutoffs]
  const checks = []
  const args = []
  if (lock) {
    // Starting must never silently displace a new join or a replacement.
    checks.push(`(${activeMask}) = ?`)
    args.push(...cutoffs, lock)
    if (lockIds !== undefined) {
      if (!Array.isArray(lockIds) || lockIds.length !== 4) return error(400, '无效的组队名单')
      for (const i of teamSeats) {
        if (!(lock & (1 << i))) continue
        if (typeof lockIds[i] !== 'string') return error(400, '无效的组队名单')
        checks.push(`${seatField(i, 'id')} = ?`)
        args.push(lockIds[i])
      }
    }
  }
  const guard = lock ? `AND (${oldSeq} >= ? OR (${checks.join(' AND ')}))` : ''
  const heartbeat = `max(${seatField(side, 'seen')}, ?)`
  const row = await first(
    db,
    `UPDATE fight_rooms SET seq0 = seq0 + 1,
      seen0 = ${side === 0 ? 'max(seen0, ?)' : 'seen0'},
      seq1 = ${lock !== undefined ? `CASE WHEN ${oldSeq} < ? THEN ? ELSE seq1 END` : 'seq1'},
      data0 = CASE WHEN ${oldSeq} < ? THEN json_set(data0, '$[${side}].seq', ?,
        '$[${side}].data', json(?), '$[${side}].seen', ${heartbeat})
        ELSE json_set(data0,'$[${side}].seen',${heartbeat}) END
     WHERE ${where} AND ${isLive} ${guard} RETURNING seq0, seq1, data0`,
    ...(side === 0 ? [now] : []),
    ...(lock !== undefined ? [seq, lock] : []),
    seq,
    seq,
    JSON.stringify(data),
    now,
    now,
    ...member,
    ...(lock ? [seq, ...args] : []),
  )
  if (!row) {
    if (lock && (await first(db, `SELECT 1 FROM fight_rooms WHERE ${where} AND ${isLive}`, ...member)))
      return error(409, '组队名单有变，请重新确认')
    const room = await first(db, 'SELECT closed FROM fight_rooms WHERE code = ?', teamKey(code))
    if (room && !room.closed && !(await first(db, `SELECT 1 FROM fight_rooms WHERE ${where}`, ...identity)))
      return error(403, '房间凭证已失效')
    return error(410, '玩家已离开或房间已过期')
  }
  // Do not expose the private credential digests in a response or invite.
  const seats = JSON.parse(row.data0).map((s) =>
    s && s.seen > cutoff ? { id: s.id, seq: s.seq, data: s.data } : null,
  )
  return reply({ revision: row.seq0, locked: !!row.seq1, seats })
}

export async function handle(request, db) {
  if (request.method !== 'POST') return error(405, '请使用 POST')
  const origin = request.headers.get('origin')
  if (
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  )
    return error(403, '请从游戏网页发起请求')
  const body = await parse(request).catch(() => null)
  if (!body || (!teamActions.has(body.a) && !['create', 'join', 'sync', 'leave'].includes(body.a))) return error(400, '无效的房间请求')
  const now = Date.now()
  try {
    // Expiry is checked on every access. Opportunistic indexed GC only handles
    // storage and never scans the entire table or deletes active sessions.
    if (body.a === 'create' || body.a === 'teamCreate' || randomBytes(1)[0] === 0) {
      await db
        .prepare(
          `DELETE FROM fight_rooms WHERE code IN (
        SELECT code FROM fight_rooms WHERE min(seen0, coalesce(seen1, seen0)) < ? LIMIT 16
      )`,
        )
        .bind(now - TTL - 60_000)
        .run()
    }
    if (body.a === 'create') return await create(db, now)
    if (body.a === 'teamCreate') return await teamCreate(db, now)
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
    if (!/^[A-Z2-9]{8}$/.test(code)) return error(400, '请输入 8 位房间码')
    if (body.a === 'teamJoin') return await teamJoin(db, code, now, body.side)
    if (teamActions.has(body.a)) return await teamUpdate(db, code, now, body)
    if (body.a === 'join') return await join(db, code, now)
    return await update(db, code, now, body)
  } catch {
    return error(503, '联网服务暂时不可用，请稍后重试')
  }
}
