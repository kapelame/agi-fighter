import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Link } from '../src/net/link.ts'

// Exercise the real Link scheduler without sleeping or using a live room.
async function room(t: TestContext, direct = false) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 10000 })
  t.mock.method(performance, 'now', () => Date.now())
  const received: string[] = [],
    errors: string[] = [],
    messages: string[] = []
  const requests: {
    seq: number
    payload: string
    reply: (seq: number, data?: string, status?: number) => void
  }[] = []
  t.mock.method(globalThis, 'fetch', async (_: string, { body }: { body: string }) => {
    const req = JSON.parse(body)
    if (req.a === 'create') return Response.json({ code: 'ABCD2345', side: 0, token: 'seat0' })
    if (req.a === 'leave') return Response.json({ ok: true })
    return new Promise<Response>((resolve) =>
      requests.push({
        seq: req.seq,
        payload: atob(JSON.parse(req.data).d),
        reply(seq, data = 'snapshot' + seq, status = 200) {
          resolve(
            Response.json({ peer: 'here', seq, data: JSON.stringify({ n: seq, d: btoa(data) }) }, { status }),
          )
        },
      }),
    )
  })
  const dc = {
    label: 'game',
    readyState: 'open',
    send(s: string) {
      messages.push(s)
    },
    close() {},
  } as unknown as RTCDataChannel
  const oldWindow = globalThis.window
  const oldLocation = globalThis.location
  const oldRTC = globalThis.RTCPeerConnection
  Object.assign(globalThis, {
    window: globalThis,
    location: { hostname: 'localhost' },
    RTCPeerConnection: direct
      ? class {
          createDataChannel() {
            return dc
          }
          async createOffer() {
            return {}
          }
          async setLocalDescription() {}
          close() {}
        }
      : undefined,
  })
  const link = new Link(
    (data) => received.push(data),
    (s) => errors.push(s),
  )
  t.after(() => {
    link.close()
    Object.assign(globalThis, { window: oldWindow, location: oldLocation, RTCPeerConnection: oldRTC })
    assert.deepEqual(errors, [])
  })
  async function tick(n = 0) {
    t.mock.timers.tick(n)
    await new Promise<void>((resolve) => setImmediate(resolve))
  }
  await link.connect()
  link.send('initial')
  await tick()
  requests[0].reply(1)
  await tick()
  assert.equal(link.route, 'relay')
  const packet = (s: string) => dc.onmessage!.call(dc, { data: s } as MessageEvent)
  const pong = () => {
    const ping = messages.findLast((s) => s.startsWith('?'))
    assert.ok(ping)
    packet('!' + ping.slice(1))
  }
  if (direct) {
    dc.onopen!.call(dc, {} as Event)
    pong()
    assert.equal(link.route, 'direct')
  }
  return { link, requests, tick, received, packet, pong, dc }
}

test('Relay snapshots overtake slow requests with two slots and no stale delivery', async (t) => {
  const { link, requests, tick, received } = await room(t)
  link.send('older')
  await tick(75)
  link.send('latest')
  await tick(75)
  assert.deepEqual(
    requests.map((r) => r.payload),
    ['initial', 'older', 'latest'],
  )
  await tick(150)
  assert.equal(requests.length, 3)
  requests[2].reply(3)
  await tick()
  assert.equal(link.ping, 150)
  await tick(1)
  assert.equal(requests.length, 4)
  requests[1].reply(2)
  await tick()
  assert.deepEqual(received, ['snapshot1', 'snapshot3'])
  assert.equal(link.ping, 150)
  link.close()
  requests[3].reply(4)
  await tick(1500)
  assert.equal(requests.length, 4)
  assert.equal(received.length, 2)
})

test('Only current relay failures slow down fresh input, idle polling returns to low frequency', async (t) => {
  const { requests, tick, link } = await room(t)
  await tick(75)
  await tick(75)
  requests[2].reply(3)
  await tick(20)
  requests[1].reply(2, '', 503)
  await tick()
  await tick(55)
  assert.equal(requests.length, 4)
  requests[3].reply(4, '', 503)
  await tick()
  await tick(419)
  assert.equal(requests.length, 4)
  await tick(1)
  assert.equal(requests.length, 5)
  requests[4].reply(5)
  await tick()
  await tick(210)
  assert.equal(requests.length, 5)
  link.send('first new input')
  await tick(1)
  assert.equal(requests[5].payload, 'first new input')
})

test('RTC silence wakes the relay in less than half a second, fresh round trips restore direct play', async (t) => {
  const { link, requests, tick, received, packet, pong } = await room(t, true)
  await tick(300)
  assert.equal(requests.length, 1)
  await tick(100)
  await tick(1)
  assert.equal(link.route, 'relay')
  assert.equal(requests.length, 2)
  packet('4:late')
  assert.equal(link.route, 'relay')
  pong()
  assert.equal(link.route, 'direct')
  requests[1].reply(3)
  await tick()
  assert.deepEqual(received, ['snapshot1', 'late'])
  for (let i = 0; i < 6; i++) {
    await tick(200)
    pong()
  }
  assert.equal(requests.length, 2)
})

test('A one-way data stream cannot keep a broken RTC uplink in direct mode', async (t) => {
  const { link, requests, tick, packet } = await room(t, true)
  for (let i = 0; i < 10; i++) {
    packet(i + 2 + ':peer')
    await tick(100)
  }
  await tick(1)
  assert.equal(link.route, 'relay')
  assert.equal(requests.length, 2)
})

test('Slow relay requests stay staggered instead of a burst followed by a long gap', async (t) => {
  const { link, requests, tick } = await room(t)
  await tick(75)
  await tick(75)
  await tick(225)
  link.send('still playing')
  requests[1].reply(2)
  await tick()
  await tick(1)
  assert.equal(link.ping, 300)
  assert.equal(requests.length, 4)
  await tick(74)
  requests[2].reply(3)
  await tick()
  await tick(60)
  assert.equal(requests.length, 4)
  await tick(16)
  assert.equal(requests.length, 5)
})
