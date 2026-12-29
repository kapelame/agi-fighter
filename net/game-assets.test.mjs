import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameMediaFiles } from './game-assets.mjs'

const tag = (id, i) => '<img id="' + id + '" alt="" hidden src="./media/' + i.toString(16).padStart(64, '0') + '.webp">'
const current = ['keyart', 'cuts-atlas']
for (const family of ['f', 'm', 's', 'e']) {
  for (let i = 0; i < ('fm'.includes(family) ? 9 : 3); i++) current.push(family + i + '-atlas')
}
const html = current.map(tag).join('')

test('The current build requires its actual artwork, with no old companion sprites', () => {
  assert.equal(gameMediaFiles(html).length, 26)
  assert.equal(gameMediaFiles(html + tag('extra', 26)).length, 27)
  for (const id of current) assert.equal(gameMediaFiles(html.replace('"' + id + '"', '"other"')), null)
})

test('A duplicate layer or invalid path cannot stand in for a game image', () => {
  assert.equal(gameMediaFiles(html + tag('keyart', 26)), null)
  assert.equal(gameMediaFiles(html.replace('./media/', './other/')), null)
})
