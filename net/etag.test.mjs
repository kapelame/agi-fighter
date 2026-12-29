import test from 'node:test'
import assert from 'node:assert/strict'
import { isFresh, pageTag } from './etag.mjs'

test('Only an unchanged page revalidates, including through a compressing proxy', () => {
  const tag = pageTag(Buffer.from('one'))
  assert.match(tag, /^"[\w-]{43}"$/)
  assert.notEqual(tag, pageTag(Buffer.from('two')))
  for (const header of [tag, 'W/' + tag, '"old", ' + tag, '*']) assert.ok(isFresh(header, tag), header)
  for (const header of [undefined, '', '"old"', pageTag(Buffer.from('two'))]) assert.ok(!isFresh(header, tag))
})

test('Only a standalone wildcard matches every page', () => {
  const tag = pageTag(Buffer.from('one'))
  assert.ok(isFresh('  *  ', tag))
  assert.ok(!isFresh('"a,*,b"', tag))
  assert.ok(!isFresh('"old", *', tag))
  assert.ok(isFresh('"a,*,b", W/' + tag, tag))
})
