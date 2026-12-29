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

// Approximate rendered width in full-width CJK em units (ASCII glyphs are ~0.55 em).
function visualWidth(s: string): number {
  let width = 0
  for (const ch of s) width += /[ -~]/.test(ch) ? 0.55 : 1
  return width
}

test('every fighter and summon has gallery bio, summon line, mirror quote, and victory quote', () => {
  assert.equal(fighterBios.length, fighters.length)
  assert.equal(summonLines.length, summons.length)
  assert.equal(winQuotes.length, fighters.length)
  assert.equal(mirrorQuotes.length, fighters.length)
  for (let i = 0; i < fighters.length; i++) {
    assert.ok(visualWidth(fighterBios[i]) > 0 && visualWidth(fighterBios[i]) <= 28, `bio ${i} fits gallery box`)
    assert.ok(visualWidth(summonLines[i]) > 0 && visualWidth(summonLines[i]) <= 25, `summon line ${i} fits cut-in`)
    assert.ok(visualWidth(winQuotes[i]) > 0 && visualWidth(winQuotes[i]) <= 25, `win quote ${i} fits result box`)
    assert.ok(visualWidth(mirrorQuotes[i]) > 0 && visualWidth(mirrorQuotes[i]) <= 25, `mirror quote ${i} fits result box`)
  }
})

test('matchup, mirror, and 2v2 duo victory quotes resolve deterministically and fit UI bounds', () => {
  for (const [pair, quote] of Object.entries(matchupQuotes)) {
    assert.ok(visualWidth(quote) > 0 && visualWidth(quote) <= 25, `matchup ${pair} fits result box`)
  }
  for (const [pair, quote] of Object.entries(duoWinQuotes)) {
    assert.ok(visualWidth(quote) > 0 && visualWidth(quote) <= 25, `duo ${pair} fits result box`)
  }
  // Signature rivalry trash talk
  assert.equal(victoryQuote([3], [8]), '「后悔离开 DeepSeek 了吗？」')
  assert.equal(victoryQuote([1], [0]), '「别想着上市了，钱都被我吸完了。」')
  assert.equal(victoryQuote([5], [4]), '「就这种水平，还国模一哥吗？」')
  assert.equal(victoryQuote([3], [0]), matchupQuotes['3-0'])
  assert.equal(victoryQuote([0], [1]), matchupQuotes['0-1'])
  assert.match(victoryQuote([9], [7]), /红包/)
  assert.match(victoryQuote([7], [9]), /豆包/)
  assert.match(victoryQuote([9], [9]), /A\/B/)
  // Per-fighter mirror matches
  for (let i = 0; i < fighters.length; i++) {
    assert.equal(victoryQuote([i], [i]), mirrorQuotes[i])
  }
  // Unscripted pair falls back to winner's default quote
  assert.equal(victoryQuote([6], [7]), winQuotes[6])
  // 2v2 duo order-independent lookup
  assert.equal(victoryQuote([2, 6], [0, 1]), victoryQuote([6, 2], [0, 1]))
  assert.equal(victoryQuote([2, 6], [0, 1]), duoWinQuotes['2+6'])
  assert.equal(victoryQuote([1, 3], [0, 2]), duoWinQuotes['1+3'])
  assert.match(victoryQuote([9, 3], [7, 0]), /双梁/)
  assert.equal(victoryQuote([3, 9], [0, 7]), victoryQuote([9, 3], [7, 0]))
  // Generic 2v2 fallback
  assert.ok(victoryQuote([0, 6], [1, 2]).length > 0)
})

test('Every new duo has its own line regardless of the winning seats', () => {
  const lines = new Set<string>()
  for (const [a, b] of [[10, 11], [10, 12], [11, 12]]) {
    const quote = victoryQuote([a, b], [1, 2])
    assert.ok(quote)
    assert.equal(quote, duoWinQuotes[a + '+' + b])
    assert.equal(quote, victoryQuote([b, a], [2, 1]))
    lines.add(quote)
  }
  assert.equal(lines.size, 3)
})

test('skill, summon, and partner descriptions stay within HUD rendering budgets', () => {
  for (const f of fighters) {
    assert.ok(visualWidth(f.role) <= 6, `${f.name} role fits header`)
    for (const s of f.specials) {
      assert.ok(visualWidth(s.desc) <= 29, `${f.name}/${s.name} desc fits select & movelist`)
    }
  }
  for (const a of summons) {
    assert.ok(visualWidth(a.desc) <= 50, `${a.name} desc fits select & movelist`)
  }
  for (const p of partnerSkills) {
    assert.ok(visualWidth(p.desc) <= 15, `${p.name} desc fits movelist row`)
  }
})
