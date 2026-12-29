import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { checksum } from '../src/net/rules.ts'
import { fighters } from '../src/data/fighters.ts'
import { duoWinQuotes, matchupQuotes, mirrorQuotes, victoryQuote } from '../src/data/lore.ts'
import { galleryVictory, matchVictory } from '../src/ui/victory-data.ts'

test('The gallery shows every winner with a real rivalry line, independent of match stats', () => {
  for (const { id } of fighters) {
    const demo = galleryVictory(id)
    assert(demo.preview)
    assert.equal(demo.lead, id)
    assert.equal(demo.mate, undefined)
    assert.notEqual(demo.rival, id)
    assert(demo.quote)
    assert.equal(demo.quote, matchupQuotes[id + '-' + demo.rival])
    assert(!('score' in demo || 'hp' in demo))
  }
})

test('The winning seat supplies the portrait and line, without changing the simulation', () => {
  for (const mode of ['ai', 'vs'] as const) {
    for (const side of [0, 1] as const) {
      const b = new Battle(side ? [8, 3] : [3, 8], mode, 1)
      b.state = 'end'
      b.winner = side
      b.wins[side] = 2
      b.players[side].hp = 85
      const before = checksum(b)
      const data = matchVictory(b)
      assert(!data.preview)
      assert.equal(data.lead, 3)
      assert.equal(data.side, !side ? '1P' : mode === 'ai' ? 'CPU' : '2P')
      assert.equal(data.hp, 85)
      assert.equal(data.maxHp, b.players[side].maxHp)
      assert.equal(data.score, side ? '0 - 2' : '2 - 0')
      assert.equal(data.quote, matchupQuotes['3-8'])
      assert.equal(checksum(b), before)
    }
  }
  const mirror = new Battle([3, 3], 'vs', 1)
  mirror.winner = 1
  assert.equal(matchVictory(mirror).quote, mirrorQuotes[3])
})

test('2v2 retains both portraits, including eliminated teammates and duplicate picks', () => {
  for (const side of [0, 1] as const) {
    const ids: [number, number] = side ? [0, 3] : [3, 0]
    for (const partner of [3, 7]) {
      const mates: [number, number] = side ? [4, partner] : [partner, 4]
      const b = new Battle(ids, 'vs', 1, undefined, mates, 'rival', [true, true, true, true])
      b.winner = side
      const a = b.players[side]
      const ally = b.mates![side]
      a.hp = 0
      a.fallen = true
      ally.hp = 137
      const win = matchVictory(b)
      assert(!win.preview)
      assert.equal(win.side, side ? '红队' : '蓝队')
      assert.equal(win.lead, partner)
      assert.equal(win.mate, 3)
      assert.equal(win.hp, 137)
      assert.equal(win.maxHp, a.maxHp + ally.maxHp)
      assert.equal(win.quote, partner === 7 ? duoWinQuotes['3+7'] : victoryQuote([3, 3], [0, 4]))
    }
  }
})
