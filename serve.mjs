import { gameMount } from './net/mount.mjs'
// Single-process server for self-hosted games. No build tools are required
// when index.html has already been generated. The source tree is never served.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { handle } from './net/server.mjs'
import { openDB } from './net/local.mjs'
import { isFresh, pageTag } from './net/etag.mjs'
const page = readFileSync(new URL('./index.html', import.meta.url))
const etag = pageTag(page)
const db = openDB()
const lookup = gameMount(process.env.BASE_PATH)
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT) || 5173
const origin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : null
const server = createServer(async (req, res) => {
  const target = lookup(req.url)
  if (target.redirect) {
    res.writeHead(308, { Location: target.redirect })
    return res.end()
  }
  if (target.page) {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405)
      res.end()
      return
    }
    const headers = { 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'private, no-cache', ETag: etag }
    if (isFresh(req.headers['if-none-match'], etag)) {
      res.writeHead(304, headers)
      res.end()
      return
    }
    res.writeHead(200, {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': page.length,
    })
    res.end(req.method === 'HEAD' ? null : page)
    return
  }
  if (!target.room) {
    res.writeHead(404)
    res.end()
    return
  }
  if (req.method !== 'POST') {
    res.writeHead(405)
    res.end()
    return
  }
  try {
    const parts = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 90 * 1024) {
        res.writeHead(413)
        res.end()
        return
      }
      parts.push(chunk)
    }
    const route = origin || 'http://' + req.headers.host
    const reply = await handle(
      new Request(route + '/api/room', { method: 'POST', headers: req.headers, body: Buffer.concat(parts) }),
      db,
    )
    res.writeHead(reply.status, Object.fromEntries(reply.headers))
    res.end(await reply.text())
  } catch {
    res.writeHead(400)
    res.end()
  }
})
server.on('close', () => db.close())
server.listen(port, host, () => console.log('AGI FIGHTER · ' + (origin || 'http://' + host + ':' + port) + (process.env.BASE_PATH || '/')))
