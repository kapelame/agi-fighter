import {
  c,
  rect,
  poly,
  en,
  txt,
  panel,
  ice,
  rose,
  yellow,
  white,
  ink,
  grad,
  key,
  keySpan,
  directionHint,
  touchLayout,
  actionKeys,
  actionNames,
  skillHint,
  box,
  shadow,
  lines,
  star,
  vignette,
} from './draw'
import { styleNames } from '../art/choreography'
import { drawFighter } from '../art/fighters'
import { drawModelFighter, tones } from '../art/model-fighter'
import { drawBanFields, drawPartnerFx } from '../art/partner-fx'
import { partnerCharge, partnerSkills } from '../engine/partner-skills'
import { directionKeys } from '../engine/directions'
import { labelFor } from '../engine/bindings'
import { hud } from './fight-hud'
import { chargeFlow, chargeLabel, chargeTag } from './charge'
import { drawSummonFace, drawSummon } from '../art/summons'
import { actorHeight, gaugeGap, gaugeHalf, pilotOffset } from '../art/battle-layout'
import { drawStage } from '../art/stages'
import { drawEffects } from '../art/effects'
import { showFinishCard, drawFinishCard, drawStrike, frameStrike } from '../art/finish'
import { finishAction, finishFrames } from '../engine/finish'
import type { Battle, Player } from '../engine/battle'
import { summons } from '../data/summons'
import { summonLines, victoryQuote } from '../data/lore'
import { levels, stages } from './select'
export const dummyNames = ['待机', '防御', 'AI 对练']
export const sideName = (b: Battle, i: number) =>
  b.mates ? (i ? '红队' : '蓝队') : i === 0 ? '1P' : b.mode === 'vs' ? '2P' : 'CPU'

type Correction = { x: number; y: number; z?: number }
type Offsets = Correction | readonly Correction[]
type Actor = { p: Player; x: number; y: number; ground: number; h: number; local: boolean }

// Depth determines contact with the floor. Airborne height and network
// interpolation must never change the order in which feet meet the floor.
function project(b: Battle, seat?: number, offsets?: Offsets): Actor[] {
  const actors: Actor[] = []
  for (const [slot, fighter] of b.roster.entries()) {
    if (fighter.fallen) continue
    // Squad corrections track the fighter's slot even after control changes.
    // Duels send a single correction for the remote pilot.
    const correction =
      offsets && 'x' in offsets
        ? seat !== undefined && fighter.pilot === 1 - seat
          ? offsets
          : undefined
        : offsets?.[slot]
    for (const p of fighter.ally ? [fighter, fighter.ally] : [fighter]) {
      const delta = p.model ? undefined : correction
      const ground = Math.round(526 + p.z + (delta?.z ?? 0))
      actors.push({
        p,
        ground,
        x: Math.round(p.x + (delta?.x ?? 0)),
        y: Math.round(ground + p.y - 590 + (delta?.y ?? 0)),
        h: actorHeight(b, p),
        local: p.pilot !== undefined && (seat === undefined || p.pilot === seat),
      })
    }
  }
  return actors.sort((a, b) => a.ground - b.ground || Number(!!a.p.move) - Number(!!b.p.move))
}

function footprint({ p, x, y, ground, h, local }: Actor) {
  const width = Math.round(h * 0.36 - Math.min(35, Math.max(0, ground - y) * 0.16))
  shadow(x, ground, width)
  if (!p.hp) return
  const col = p.index ? rose : ice
  c.save()
  c.translate(x, ground)
  c.beginPath()
  c.ellipse(0, 0, width, Math.round(width * 0.19), 0, 0, 2 * Math.PI)
  c.strokeStyle = '#070625a8'
  c.lineWidth = local ? 6 : 4
  c.stroke()
  if (p.model) c.setLineDash([10, 6])
  c.strokeStyle = col + (local ? 'ff' : 'c0')
  c.lineWidth = local ? 3 : 2
  c.stroke()
  if (local) {
    const y = Math.round(width * 0.19)
    poly([-9, y + 6, 0, y - 2, 9, y + 6], ink)
    poly([-6, y + 5, 0, y, 6, y + 5], white)
  }
  c.restore()
}

// Give pilot arrows priority. When two partners cross or a gauge would cover
// a face, place the second gauge at its actor's feet instead.
function markers(actors: Actor[], b: Battle, showPilots: boolean) {
  const occupied = actors.map(({ x, y, h }) => ({
    x,
    y: y - 0.77 * h,
    w: 0.21 * h + 4,
    h: 0.23 * h + 5,
  }))
  const free = (x: number, y: number, w: number, h: number) =>
    !occupied.some((r) => Math.abs(r.x - x) < r.w + w && Math.abs(r.y - y) < r.h + h)
  for (const { p, x, y, h } of actors) {
    if (p.model || !p.hp) continue
    const label = chargeLabel(p)
    if (!label) continue
    const anchor = y - h - pilotOffset - 6
    const minY = b.mode === 'training' && Math.abs(x - 640) < 210 ? 245 : 206
    const top = [anchor, anchor - 54, anchor - 108, Math.min(596, y + 41), minY]
      .find((v) => v >= minY && free(x, v, 53, 25)) ?? Math.max(minY, anchor)
    chargeTag(p, x, top, label, top > y)
    occupied.push({ x, y: top, w: 53, h: 26 })
  }
  if (showPilots) {
    for (const { p, x, y, h, local } of actors) {
      if (p.model || !p.hp || chargeLabel(p)) continue
      const col = p.index ? rose : ice
      const anchor = y - h - pilotOffset
      if (anchor < 147) continue
      const top =
        [anchor, anchor - 38, anchor - 76].find((t) => t >= 147 && free(x, t, 28, 17)) ??
        (p.pilot !== undefined ? anchor : undefined)
      if (top === undefined) continue
      const pilot = p.pilot === undefined ? 'CPU' : p.pilot + 1 + 'P'
      box(x - 28, top - 14, 56, 26, ink, 5)
      if (local) box(x - 25, top - 11, 50, 20, col, 3)
      en(pilot, x, top, 13, local ? ink : col, 'center', 44)
      poly([x - 9, top + 12, x + 9, top + 12, x, top + 21], col)
      occupied.push({ x, y: top, w: 28, h: 20 })
    }
  }
  const barHalf = gaugeHalf(b)
  const titleHalf = barHalf + 8
  const barWidth = 2 * barHalf - 8
  for (const { p, x, y, h } of actors) {
    if (!p.model || !p.hp) continue
    const col = p.index ? rose : ice
    const skill = partnerSkills[p.id]
    const ready = p.cooldowns[0]
      ? 1 - p.cooldowns[0] / skill.cooldown
      : Math.min(1, p.partnerAge / partnerCharge(p.id))
    const casting = b.effects.some(
      (e) =>
        (e.kind === 'partnerCast' || e.kind === 'partnerBlast') && e.owner === p.index && e.mate === p.mate,
    )
    // A small sideways nudge keeps a gauge near its owner when a pilot
    // arrow is in the way. Try the feet before dropping the title.
    const place = (height: number, half: number) => {
      const above = y - h - height - gaugeGap
      for (const top of [above, above - 30, Math.min(622 - height, y + 4), y - height - 9]) {
        if (top < (b.mode === 'training' ? 178 : 146)) continue
        for (const dx of [0, 24, -24]) {
          const center = Math.max(half + 6, Math.min(1274 - half, x + dx))
          if (free(center, top + height / 2, half + 2, height / 2 + 1)) return { center, top }
        }
      }
    }
    const named = casting ? place(45, titleHalf) : undefined
    const slot = named ?? place(20, barHalf)
    if (!slot) continue
    const center = slot.center
    const left = center - barHalf
    const title = named?.top
    const top = title === undefined ? slot.top : title + 25
    if (title !== undefined) {
      box(center - titleHalf, title, titleHalf * 2, 28, ink, 4)
      txt(
        skill.name,
        center,
        title + 14,
        b.mates ? 19 : 21,
        tones[p.id][0],
        'center',
        titleHalf * 2 - 10,
        false,
        1,
      )
      occupied.push({ x: center, y: title + 13, w: titleHalf + 1, h: 14 })
    }
    occupied.push({ x: center, y: top + 10, w: barHalf, h: 11 })
    const fill = Math.round((barWidth * p.hp) / p.maxHp)
    box(left, top, barHalf * 2, 20, ink, 3)
    rect(left + 4, top + 4, barWidth, 6, '#464064')
    rect(left + 4, top + 4, fill, 6, col)
    rect(left + 4, top + 4, fill, 2, '#fff8')
    for (let i = 1; i < 4; i++) rect(left + 3 + i * (barWidth / 4), top + 4, 2, 6, '#0909266c')
    rect(left + 4, top + 13, barWidth, 3, '#464064')
    rect(left + 4, top + 13, barWidth * ready, 3, ready >= 1 ? white : yellow)
  }
}

function banner(label: string, y: number, size: number, theme: string[]) {
  c.save()
  c.translate(640, y)
  c.transform(1, -0.04, -0.16, 1, 0, 0)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = size + 'px Arcade'
  c.strokeStyle = ink
  c.lineJoin = 'bevel'
  c.lineWidth = 17
  c.strokeText(label, 0, 8, 1110)
  c.strokeText(label, 0, 0, 1110)
  en(label, 0, 10, size, '#aa1f2f', 'center', 1110)
  en(label, 0, 0, size, grad(-size * 0.48, size, ...theme), 'center', 1110)
  c.restore()
}
function cutin(b: Battle) {
  const p = b.caster,
    a = summons[p.id],
    t = b.age
  const d = Math.max(0, 1 - t / 11, 1 - (72 - t) / 10),
    right = !!p.index,
    sign = right ? -1 : 1
  rect(0, 0, 1280, 720, '#010114e8')
  c.save()
  c.translate(640, 360)
  c.transform(1, -0.065, 0, 1, 0, 0)
  c.translate(-640, -360)
  c.translate(-Math.round(1360 * d * d * sign), 0)
  rect(-50, 167, 1380, 386, a.color)
  rect(-50, 177, 1380, 366, grad(177, 366, ink, a.color, '#241552'))
  rect(-50, 187, 1380, 345, '#11093388')
  lines(0, 187, 1280, 345, '#fff1')
  c.save()
  c.beginPath()
  c.rect(-50, 182, 1380, 356)
  c.clip()
  for (let j = 0; j < 72; j++) {
    let y = ((j * j * 5 + 3 * j) % 357) + 182,
      x = ((t * 47 + j * j * 777) % 1710) - 320
    rect(right ? 1280 - x : x, y, 120 + (j % 5) * 50, 1 + (j % 5), '#fffa')
  }
  c.save()
  if (right) {
    c.translate(1280, 0)
    c.scale(-1, 1)
  }
  poly([-10, 172, 679, 172, 535, 548, -10, 548], a.color)
  poly([-10, 172, 662, 172, 518, 548, -10, 548], ink)
  c.beginPath()
  c.moveTo(-10, 172)
  c.lineTo(653, 172)
  c.lineTo(509, 548)
  c.lineTo(-10, 548)
  c.closePath()
  c.clip()
  drawSummonFace(c, p.id, -79 + t * 0.49, 6, 716, 1)
  c.restore()
  c.restore()
  let x = right ? 367 : 913
  poly([x - 284, 219, x + 313, 219, x + 288, 268, x - 310, 268], ink)
  en('SUMMON ASSIST', x, 244, 24, a.color, 'center')
  c.save()
  c.translate(x, 326)
  c.transform(1, 0, -0.12, 1, 0, 0)
  txt(a.name, 0, 0, 68, white, 'center', 614, false, 3, 7)
  c.restore()
  box(x - 311, 388, 622, 64, ink, 9)
  txt(a.title, x, 420, 34, yellow, 'center', 591, false, 2)
  box(x - 302, 464, 604, 44, '#080724dc', 6)
  txt(summonLines[p.id], x, 486, 22, '#fffce6', 'center', 576, false, 0, 2)
  for (let i = 0; i < 8; i++) star((237 * i + t * 6) % 1260, 190 + i * 41, 4 + (i % 6), white)
  rect(0, 143, 1280, 6, a.color)
  rect(0, 564, 1280, 6, a.color)
  c.restore()
  if (t < 5 || t > 68) rect(0, 0, 1280, 720, '#fff7')
}
export function fight(
  b: Battle,
  stage: number,
  difficulty: number,
  t: number,
  seat?: number,
  remoteOffset?: Offsets,
) {
  const [a, d] = b.players,
    ko = b.state === 'ko'
  const finisher = b.finisher
  if (finisher && showFinishCard(b)) {
    drawFinishCard(b, finisher, b.state === 'end' ? finishFrames - 1 : b.age)
    return
  }
  c.save()
  const s = b.shake
  // Zoom the finish around the pair, easing off for long-distance knockouts.
  // At a wall, leave enough space for the full airborne and prone silhouettes.
  const left = Math.min(a.x, d.x),
    right = Math.max(a.x, d.x)
  const ease = finisher ? 1 - (1 - Math.min(1, b.age / 73)) ** 2 : ko && !b.mates ? Math.min(1, b.age / 32) : 0
  const size = ease * Math.max(0, Math.min(finisher ? 0.59 : 0.32, 1280 / (right - left + 322) - 1))
  const focus = (left + right) / 2
  const shift = Math.round(
    ease * (right < 880 ? Math.max(0, 160 - left) : left > 400 ? Math.min(0, 1120 - right) : 0),
  )
  if (s) {
    c.translate(-16, -9)
    c.scale(1.025, 1.025)
  }
  c.translate(
    Math.round(Math.sin(t * 2.03) * s) -
      Math.round(Math.max(0, Math.min(1280 * size, focus * (1 + size) - 640))),
    Math.round(Math.cos(t * 3) * s * 0.76) - Math.round(559 * size),
  )
  c.scale(1 + size, 1 + size)
  const combo = Math.max(...b.roster.map((p) => p.combo))
  drawStage(c, stage, b.tick, b.teamHealth(0), b.teamHealth(1), combo, !!b.mates)
  c.translate(shift, 0)
  const actors = project(b, seat, remoteOffset)
  const loser = finisher ? b.players[1 - finisher.index] : undefined
  const direction = finisher && loser && loser.x < finisher.x ? -1 : 1
  const handoff = Math.max(0, Math.min(1, (b.age - finishAction + 22) / 29))
  let point
  if (finisher) {
    c.save()
    c.globalAlpha = 0.24 * ease + 0.53 * handoff
    rect(-600, -600, 2480, 1920, ink)
    c.restore()
    const target = actors.find(({ p }) => p === loser)!
    point = frameStrike(b.age, target.x, target.y - target.h * 0.51, direction)
  }
  if (!ko) drawBanFields(c, b)
  c.save()
  if (finisher) c.globalAlpha = 1 - handoff
  for (const actor of actors) footprint(actor)
  c.restore()
  drawEffects(c, b, false)
  const mobile = document.body.classList.contains('mobile-fight')
  const aspect = mobile
    ? Math.max(
        0.79,
        Math.min(1.25, ((16 / 9) * Math.min(innerHeight, innerWidth)) / Math.max(innerHeight, innerWidth)),
      )
    : 1
  if (!finisher) drawPartnerFx(c, b, false, aspect)
  for (const { p, x, y, h } of actors)
    if (!ko && p.charging) chargeFlow(p, x, y, h, b.tick)
  for (const [i, actor] of actors.entries()) {
    const { p, x, y, h, local } = actor
    if (finisher && p !== loser && handoff === 1) continue
    c.save()
    if (finisher && p !== loser) c.globalAlpha = 1 - handoff
    if (aspect !== 1) {
      c.translate(x, y)
      c.scale(aspect, 1)
      c.translate(-x, -y)
    }
    // A friendly CPU or a model crossing the player's lane must leave
    // their silhouette readable, especially when all eight actors are out.
    if (!local && (p.model || b.mates) && !ko) {
      for (let j = 0; j < i; j++) {
        const back = actors[j]
        if (!back.local || (!p.model && back.p.index !== p.index)) continue
        const d = Math.max(Math.abs(back.x - x), Math.abs(back.y - y) * 0.68)
        c.globalAlpha = Math.min(c.globalAlpha, 0.57 + Math.max(0, d - 26) * 0.008)
      }
    }
    if (p.flash === 4 && b.hitstop === p.freezeAtHit) c.filter = 'brightness(0) invert(1)'
    else if (p.flash > 1) c.filter = 'brightness(' + (1 + 0.15 * p.flash) + ') saturate(1.3)'
    if (p.throwAge) {
      c.translate(x, y - h * 0.43)
      c.rotate(((-p.dir * (14 - p.throwAge)) / 14) * Math.PI * 2)
      c.translate(-x, -y + h * 0.43)
    }
    if (p.model && ko && !finisher && p.hp && p.index === b.winner) {
      drawSummon(c, p.id, x, y, h, p.dir, 'win', b.tick)
    } else if (p.model) {
      if (ko && (!finisher || !p.hp || p.index !== b.winner)) c.globalAlpha *= Math.max(0, 1 - b.age / 24)
      drawModelFighter(c, p, x, y, h, b.tick)
    } else drawFighter(c, p.id, x, y, h, p.look, p.pose, p.frame, p.phase, shift, p)
    c.restore()
  }
  if (!finisher) drawPartnerFx(c, b, true, aspect)
  if (!ko) markers(actors, b, !!b.mates || a.id === d.id || b.tick < 160)
  drawEffects(c, b, true)
  c.restore()
  if (finisher && point && loser) {
    drawStrike(finisher, loser.id, b.age, point.x, point.y, direction)
    return
  }
  hud(b, t, stage, seat)
  if (b.mode === 'training') {
    box(366, 133, 548, 41, '#090823e6')
    txt('训练场', 388, 153, 21, yellow)
    if (!touchLayout.matches) key(labelFor('dummy'), 473, 154, 55)
    txt('陪练 · ' + dummyNames[b.dummy], 538, 154, 21, white, 'left', 125)
    if (!touchLayout.matches) key(labelFor('reset'), 679, 154, 54)
    txt('重置', 742, 154, 21)
    txt(b.dummy === 2 ? '1P 无限' : '算力无限', 809, 154, 20, ice)
    if (a.move && a.attack) {
      const m = a.attack
      const { startup, active, recovery } = m
      const u = a.moveAge
      const state = u < startup ? 0 : u < startup + active ? 1 : 2
      const charge = chargeLabel(a)
      const col = charge ? yellow : [ice, yellow, '#c6b6ff'][state]
      const normal = directionKeys.findIndex((k) => k === a.move)
      const bind = a.skill
        ? skillHint(a.lastSpecial, a.dir)
        : touchLayout.matches
          ? actionNames[normal]
          : a.directional
            ? directionHint(a.directional.direction, normal, a.dir > 0)
            : actionKeys[normal]
      const action = a.directional?.name ?? a.skill?.name ?? styleNames[a.id][normal]
      box(484, 179, 312, 40, '#070922eb', 4)
      const w = touchLayout.matches ? 80 : keySpan(bind, a.skill ? 54 : 32)
      key(bind, 495, 197, w, col)
      txt(action, 505 + w, 197, 20, white, 'left', 218 - w)
      txt(
        charge || (state === 0 ? '起手' : state === 1 ? (a.connected ? '命中' : '出招') : '收招'),
        775,
        197,
        20,
        col,
        'right',
      )
      const width = 296 / (startup + active + recovery)
      rect(492, 214, 296, 3, '#34345a')
      const elapsed = a.charging ? startup * a.chargeProgress : u + 1
      rect(492, 214, Math.ceil(width * elapsed), 3, col)
      for (const split of [startup, startup + active]) rect(492 + width * split, 213, 2, 5, '#fff')
    }
  }
  const go = b.state === 'fight' && b.mode !== 'training' && b.tick >= 66 && b.tick < 96
  if (b.state === 'intro' || go) {
    c.save()
    c.globalAlpha = Math.min(1, b.tick * 0.14, ((go ? 96 : 71) - b.tick) * 0.1)
    if (!go) {
      const mode = seat !== undefined ? '联机对战' : b.teamMode ? '电脑队友' : 'AI ' + levels[difficulty]
      const message = stages[stage] + '   /   ' + (b.mates ? '2v2 ' : '') + mode
      box(407, 370, 466, 48, '#060724e8')
      txt(message, 640, 394, 26, white, 'center', 419)
    }
    banner(
      go ? 'FIGHT!' : 'ROUND ' + b.round,
      go ? 267 - (b.tick - 66) * 2 : 302,
      go ? 79 - (b.tick - 66) * 0.45 : 77,
      go ? ['#fffdbc', yellow, '#ff582e'] : ['#fff', '#94f9ff', '#44a6ff'],
    )
    c.restore()
  }
  if (ko) {
    vignette()
    if (b.age < 6) rect(0, 0, 1280, 720, '#ffd8d8a0')
    c.save()
    if (b.time !== 0 && b.winner >= 0) c.translate(ease * (right < 450 ? 248 : left > 830 ? -248 : 0), 0)
    banner(b.winner < 0 ? 'DRAW' : b.time === 0 ? 'TIME UP!' : 'K.O.!', 309, Math.min(116, 80 + b.age * 3), [
      '#fff',
      yellow,
      '#ff4d1d',
    ])
    c.restore()
  }
  if (b.state === 'cutin') cutin(b)
}
export function victory(b: Battle, stage: number, t: number) {
  const squad = b.roster.filter((p) => p.index === b.winner)
  const p = squad.find((fighter) => !fighter.fallen) ?? squad[0]
  const f = p.data
  drawStage(c, stage, t, 0, 0)
  rect(0, 0, 1280, 720, '#030221a9')
  const x = 353
  const g = c.createRadialGradient(x, 380, 0, x, 380, 386)
  g.addColorStop(0, f.color + 'b7')
  g.addColorStop(1, f.color + '00')
  rect(0, 0, 780, 720, g)
  for (let j = 0; j < 75; j++) {
    const x = (j * 273 + Math.sin(t * 0.03 + j) * 51) % 1280
    const y = (j * 197 + t * (2 + (j % 4))) % 740
    rect(x, y, 8, Math.round(9 * Math.cos(t * 0.11 + j)), [ice, yellow, rose, white][j % 4])
  }
  shadow(338, 607, 266)
  if (b.mates) {
    const teammate = squad.find((other) => other !== p)!
    drawFighter(c, teammate.id, 465, 585, 338, -1, 'win', t + 8)
    drawFighter(c, p.id, 207, 613, 373, 1, 'win', t)
  } else {
    drawSummon(c, p.id, 458, 572, 432, -1, 'win', t)
    drawFighter(c, p.id, 217, 613, 373, 1, 'win', t)
  }
  c.save()
  c.translate(307, 0)
  banner('VICTORY', 158, 73, ['#fff799', yellow, '#ff741a'])
  c.restore()
  const names = b.mates ? squad.map((p) => p.data.short).join(' & ') : f.name
  txt(sideName(b, b.winner) + '  ' + names, 940, 246, 41, white, 'center', 521, false, 2, 4)
  en(b.wins[0] + ' - ' + b.wins[1], 940, 294, 25, b.winner ? rose : ice, 'center', 309, 3)
  const life = squad.reduce((sum, fighter) => sum + Math.max(0, fighter.hp), 0)
  const hp = squad.reduce((sum, fighter) => sum + fighter.maxHp, 0)
  txt('剩余生命  ' + life + ' / ' + hp, 940, 330, 21, '#c3d5fa', 'center', 520)
  const losers = b.roster.filter((fighter) => fighter.index !== b.winner)
  const quote = victoryQuote(
    squad.map((fighter) => fighter.id),
    losers.map((fighter) => fighter.id),
  )
  panel(664, 350, 552, 52, f.color, '#0a0c2ee6', 6, 2)
  rect(670, 356, 4, 40, f.color)
  txt(quote, 942, 376, 22, '#fff8d4', 'center', 520, false, 0, 2)
}
