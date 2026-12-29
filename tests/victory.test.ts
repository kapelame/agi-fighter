import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/engine/battle.ts'
import { finishFrames, ordinaryKoFrames } from '../src/engine/finish.ts'
import { checksum } from '../src/net/rules.ts'
import { fighters } from '../src/data/fighters.ts'
import { duoWinQuotes, matchupQuotes, mirrorQuotes, victoryQuote } from '../src/data/lore.ts'
import {
  galleryVictory,
  matchVictory,
  roundVictory,
  trainingVictory,
  type RoundVictory,
} from '../src/ui/victory-data.ts'

const idle = [new Set<string>(), new Set<string>()]

test('Either side gets a round portrait across the KO → intro boundary, without an early rematch screen', () => {
  for (const mode of ['ai', 'vs'] as const) {
    const b = new Battle([3, 8], mode, 1)
    let card: RoundVictory | undefined
    for (const [round, side] of [1, 0, 1].entries()) {
      for (let i = 0; i < 70 && b.state === 'intro'; i++) b.step(idle)
      assert.equal(b.state, 'fight')
      b.players[1 - side].hp = 0
      b.step(idle)
      assert.equal(b.state, 'ko')
      const result = matchVictory(b)
      assert(!result.preview)
      assert.equal(result.lead, side ? 8 : 3)
      assert.equal(result.side, side ? (mode === 'ai' ? 'CPU' : '2P') : '1P')
      assert.equal(result.score, ['0 - 1', '1 - 1', '1 - 2'][round])
      // Let the real simulation replace the fighters and clear b.winner.
      // The overlay must retain the previous round's health and score.
      for (let frame = 0; frame <= finishFrames + 30; frame++) {
        const before = checksum(b)
        card = roundVictory(b, card)
        assert.equal(checksum(b), before)
        if (round === 2 || frame < finishFrames - 60 || frame === finishFrames + 30) {
          assert.equal(card, undefined)
        } else {
          assert.ok(card)
          assert.equal(card.round, round + 1)
          assert.equal(card.age, frame - (finishFrames - 60))
          assert.equal(card.duration, 90)
          assert.deepEqual(card.win, result)
        }
        b.step(idle)
      }
      if (round === 2) {
        assert.equal(b.state, 'end')
        assert.deepEqual(matchVictory(b), result)
      } else assert.equal(b.state, 'intro')
    }
  }
})

test('A points win gets a portrait but simultaneous KO and tied timeouts never name a winner', () => {
  for (const outcome of ['points', 'tie', 'double KO']) {
    const b = new Battle([3, 0], 'vs', 1)
    b.state = 'fight'
    if (outcome === 'points') b.players[0].hp--
    if (outcome === 'double KO') b.players[0].hp = b.players[1].hp = 0
    for (let n = 0; n < 99 * 60 && b.state === 'fight'; n++) b.step(idle)
    assert.equal(b.state, 'ko')
    assert.equal(b.finisher, undefined)
    let card: RoundVictory | undefined
    for (let frame = 0; frame < ordinaryKoFrames; frame++) {
      card = roundVictory(b, card)
      if (outcome === 'points' && frame >= 45) {
        assert.equal(card?.win.lead, 0)
        assert.equal(card?.age, frame - 45)
      } else assert.equal(card, undefined)
      b.step(idle)
    }
    assert.equal(b.state, 'intro')
  }
})

test('Training previews use the assigned opponent, even for mirror matches, and leave practice intact', () => {
  for (const dummy of [0, 1, 2]) {
    for (const rival of [3, 4]) {
      const b = new Battle([3, rival], 'training', 1)
      b.dummy = dummy
      b.players[0].hp -= 100
      const before = checksum(b)
      const card = trainingVictory(b)
      assert(card.preview)
      assert.equal(card.practice, '1P')
      assert.equal(card.lead, 3)
      assert.equal(card.rival, rival)
      assert.equal(card.quote, victoryQuote([3], [rival]))
      assert.equal(roundVictory(b), undefined)
      assert.equal(checksum(b), before)
      assert.equal(b.dummy, dummy)
    }
  }
})

test('Practice AI knockouts show the actual winner, then reset the same sparring session without a score', () => {
  for (const side of [0, 1]) {
    const b = new Battle([3, 8], 'training', 1)
    b.dummy = 2
    const [p, q] = b.players
    const loser = b.players[1 - side]
    loser.hp = 1
    p.x = q.x - 120
    q.stun = 15
    b.step(idle)
    assert.equal(loser.hp, 1)
    if (side === 0) {
      b.step([new Set(['lp']), new Set()])
      for (let t = 0; t < p.data.basics.lp.startup; t++) b.step(idle)
    } else {
      loser.hp = 0
      b.step(idle)
    }
    assert.equal(b.state, 'ko')
    assert.equal(b.finisher, undefined)
    assert.equal(b.winner, side)
    assert.deepEqual(b.wins, [0, 0])
    let card: RoundVictory | undefined
    for (let age = 0; age < ordinaryKoFrames; age++) {
      card = roundVictory(b, card)
      if (age < 25) assert.equal(card, undefined)
      else {
        assert.ok(card?.win.preview)
        assert.equal(card.win.practice, side ? 'CPU' : '1P')
        assert.equal(card.age, age - 25)
        assert.equal(card.duration, 100)
        assert.equal(card.win.lead, b.players[side].id)
        assert.equal(card.win.rival, loser.id)
        assert.equal(card.win.quote, victoryQuote([b.players[side].id], [loser.id]))
      }
      b.step(idle)
    }
    assert.equal(b.state, 'fight')
    assert.equal(roundVictory(b, card), undefined)
    assert.equal(b.dummy, 2)
    assert.equal(b.round, 1)
    assert.deepEqual(b.wins, [0, 0])
    assert.equal(b.winner, -1)
    assert(b.players.every((p) => p.hp === p.maxHp))
    assert.deepEqual(b.players.map((p) => p.meter), [100, 25])
  }
})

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

test('New gallery portraits preview a different line than practice mirrors', () => {
  for (const [id, rival] of [[10, 1], [11, 0], [12, 8]]) {
    const preview = galleryVictory(id)
    assert.ok(preview.preview)
    assert.equal(preview.rival, rival)
    const mirror = trainingVictory(new Battle([id, id], 'training', 1))
    assert.equal(mirror.quote, mirrorQuotes[id])
    assert.notEqual(mirror.quote, preview.quote)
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
