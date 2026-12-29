import test from 'node:test'
import assert from 'node:assert/strict'
import { gameMount } from './mount.mjs'

test('Canonical mount preserves query strings and isolates rooms from the parent site', () => {
  for (const prefix of ['/agi-fighter', '/agi-fighter/']) {
    const lookup = gameMount(prefix)
    assert.equal(lookup('/agi-fighter?v=13').redirect, '/agi-fighter/?v=13')
    assert.ok(lookup('/agi-fighter/?v=13').page)
    assert.ok(lookup('/agi-fighter/index.html').page)
    assert.ok(lookup('/agi-fighter/api/room').room)
    for (const path of ['/', '/api/room', '/agi-fighter-site/', '/agi-fighter/src/main.ts']) {
      assert.deepEqual(lookup(path), {})
    }
  }
  assert.throws(() => gameMount('//example.com'))
  assert.ok(gameMount()('/api/room').room)
  assert.ok(gameMount('/')('/').page)
})
