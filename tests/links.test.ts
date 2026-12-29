import test from 'node:test'
import assert from 'node:assert/strict'
import { hostedGame, inviteUrl } from '../src/net/rules.ts'

test('Permanent game link and invites never include a build tag or a previous room', () => {
  assert.equal(hostedGame, 'https://kpae.ai/agi-fighter/')
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location')
  try {
    for (const path of ['/', '/agi-fighter/', '/games/demo/']) {
      const base = 'https://example.com' + path
      for (const file of ['', 'index.html']) {
        Object.defineProperty(globalThis, 'location', {
          configurable: true, value: new URL(base + file + '?v=16#team=T222AAAA'),
        })
        assert.equal(inviteUrl('room', 'BB222222'), base + '#room=BB222222')
        assert.equal(inviteUrl('team', 'T3333333'), base + '#team=T3333333')
      }
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, 'location', previous)
    else Reflect.deleteProperty(globalThis, 'location')
  }
})
