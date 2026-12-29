import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameMediaFiles } from './game-assets.mjs'

const tag = (id, i) => '<img id="' + id + '" alt="" hidden src="./media/' + i.toString(16).padStart(64, '0') + '.webp">'
const current = ['keyart', 'cuts-atlas', 'victory-atlas', 'pair9-atlas']
for (const family of ['f', 'm', 'r', 's', 'e']) {
  for (let i = 0; i < ('fmr'.includes(family) ? 13 : family === 's' ? 5 : 4); i++)
    current.push(family + i + '-atlas')
}
for (const id of [10, 11, 12]) current.push('e' + id + '-atlas', 'pair' + id + '-atlas')
const html = current.map(tag).join('')

test('The current build includes every fighter, companion and effect layer', () => {
  assert.equal(gameMediaFiles(html).length, current.length)
  assert.equal(gameMediaFiles(html + tag('extra', current.length)).length, current.length + 1)
  for (const id of current) assert.equal(gameMediaFiles(html.replace('"' + id + '"', '"other"')), null)
})

test('A duplicate layer or invalid path cannot stand in for a game image', () => {
  assert.equal(gameMediaFiles(html + tag('keyart', current.length)), null)
  assert.equal(gameMediaFiles(html.replace('./media/', './other/')), null)
})
