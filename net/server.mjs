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

export async function handle(request, db) {
  if (request.method !== 'POST') return error(405, '请使用 POST')
  const origin = request.headers.get('origin')
  if (
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  )
    return error(403, '请从游戏网页发起请求')
  const body = await parse(request).catch(() => null)
  if (!body || !['create', 'join', 'sync', 'leave'].includes(body.a)) return error(400, '无效的房间请求')
  const now = Date.now()
  try {
    // Expiry is checked on every access. Opportunistic indexed GC only handles
    // storage and never scans the entire table or deletes active sessions.
    if (body.a === 'create' || randomBytes(1)[0] === 0) {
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
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
    if (!/^[A-Z2-9]{8}$/.test(code)) return error(400, '请输入 8 位房间码')
    if (body.a === 'join') return await join(db, code, now)
    return await update(db, code, now, body)
  } catch {
    return error(503, '联网服务暂时不可用，请稍后重试')
  }
}
