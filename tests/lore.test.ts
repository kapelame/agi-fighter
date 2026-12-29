import assert from 'node:assert/strict'
import test from 'node:test'
import { fighters } from '../src/data/fighters.ts'
import { summons } from '../src/data/summons.ts'
import {
  duoWinQuotes,
  fighterBios,
  matchupQuotes,
  mirrorQuotes,
  summonLines,
  victoryQuote,
  winQuotes,
} from '../src/data/lore.ts'
import { partnerSkills } from '../src/engine/partner-skills.ts'

test('every fighter and summon has gallery bio, summon line, mirror quote, and victory quote', () => {
  assert.equal(fighterBios.length, fighters.length)
  assert.equal(summonLines.length, summons.length)
  assert.equal(winQuotes.length, fighters.length)
  assert.equal(mirrorQuotes.length, fighters.length)
  for (let i = 0; i < fighters.length; i++) {
    assert.ok(fighterBios[i].length > 0 && fighterBios[i].length <= 32, `bio ${i} fits gallery box`)
    assert.ok(summonLines[i].length > 0 && summonLines[i].length <= 26, `summon line ${i} fits cut-in`)
    assert.ok(winQuotes[i].length > 0 && winQuotes[i].length <= 26, `win quote ${i} fits result box`)
    assert.ok(mirrorQuotes[i].length > 0 && mirrorQuotes[i].length <= 26, `mirror quote ${i} fits result box`)
  }
})

test('matchup, mirror, and 2v2 duo victory quotes resolve deterministically and fit UI bounds', () => {
  for (const [pair, quote] of Object.entries(matchupQuotes)) {
    assert.ok(quote.length > 0 && quote.length <= 26, `matchup ${pair} fits result box`)
  }
  for (const [pair, quote] of Object.entries(duoWinQuotes)) {
    assert.ok(quote.length > 0 && quote.length <= 26, `duo ${pair} fits result box`)
  }
  // Rivalry matchup
  assert.equal(victoryQuote([3], [0]), matchupQuotes['3-0'])
  assert.equal(victoryQuote([0], [1]), matchupQuotes['0-1'])
  assert.equal(victoryQuote([4], [0]), matchupQuotes['4-0'])
  // Per-fighter mirror matches
  for (let i = 0; i < fighters.length; i++) {
    assert.equal(victoryQuote([i], [i]), mirrorQuotes[i])
  }
  // Unscripted pair falls back to winner's default quote
  assert.equal(victoryQuote([6], [7]), winQuotes[6])
  // 2v2 duo order-independent lookup
  assert.equal(victoryQuote([2, 6], [0, 1]), victoryQuote([6, 2], [0, 1]))
  assert.equal(victoryQuote([2, 6], [0, 1]), duoWinQuotes['2+6'])
  assert.equal(victoryQuote([3, 4], [0, 1]), duoWinQuotes['3+4'])
  // Generic 2v2 fallback
  assert.ok(victoryQuote([0, 6], [1, 2]).length > 0)
})

test('skill, summon, and partner descriptions stay within HUD rendering budgets', () => {
  for (const f of fighters) {
    assert.ok(f.role.length <= 6, `${f.name} role fits header`)
    for (const s of f.specials) {
      assert.ok(s.desc.length <= 32, `${f.name}/${s.name} desc fits select & movelist`)
    }
  }
  for (const a of summons) {
    assert.ok(a.desc.length <= 52, `${a.name} desc fits select & movelist`)
  }
  for (const p of partnerSkills) {
    assert.ok(p.desc.length <= 16, `${p.name} desc fits movelist row`)
  }
})
