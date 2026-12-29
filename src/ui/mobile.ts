import { icon, skills, badge } from './fight-hud'
import type { Battle, Player } from '../engine/battle'
import { directionMoves, directionKeys, readDirection } from '../engine/directions'
import { actorHeight } from '../art/battle-layout'
import { padIcon } from './pad-icons'
import { touchLayout as mobile } from './draw'
import { skillCooldowns } from '../engine/battle'
import { actionCodes, skillCode } from '../engine/bindings'
import { activePair } from './active-pair'
import { chargeHint, chargeLabel } from './charge'

const cab = document.getElementById('cab')!
const pad = document.getElementById('pad')!
const sprites = new Map<string, string>()
// Every skill is a straight slide out from the central key. Guard has
// its own thumb-sized target and stays in place on both layers.
const layout: [string, string, string, number, number, number][] = [
  ['KeyJ', '轻拳', 'basic main', 82, 47, 82],
  ['KeyK', '重拳', 'basic fierce', 42, 120, 68],
  ['KeyN', '轻脚', 'basic', 84, 193, 68],
  ['KeyM', '重脚', 'basic fierce', 168, 193, 68],
  ['KeyL', '跳跃', 'mobility', 210, 120, 68],
  ['Space', '防御', 'mobility defense', 170, 47, 78],
  ['KeyF', '技能', 'modifier', 126, 120, 70],
]
const tools: Record<string, string> = {
  help: '<path d="M8 9a4 4 0 1 1 6 3.5c-2 1-2 2-2 3M12 19h.1"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  back: '<path d="M19 12H5l6-6m-6 6 6 6"/>',
  sound: '<path d="M4 10v4h3l5 4V6l-5 4zM16 9q3 3 0 6m3-9q6 6 0 12"/>',
  mute: '<path d="M4 10v4h3l5 4V6l-5 4zM16 10l5 5m-5 0 5-5"/>',
}
const arenaKeys = new Map<string, HTMLButtonElement>()
const setText = (el: Element, str: string) => {
  if (el.textContent !== str) el.textContent = str
}
export function initMobile(reset: () => void, wire: () => void) {
  pad.innerHTML =
    '<div class="field"><div class="stick" role="group" aria-label="八向摇杆，推向外圈快跑"><em></em><i></i></div></div><div class="actions"></div><div class="gauges"><div><i></i><span></span></div><div><i></i><span></span></div></div>'
  const area = pad.querySelector('.actions')!
  for (const [i, [code, label, kind, x, y, r]] of layout.entries()) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.tabIndex = -1
    btn.dataset.code = code
    btn.setAttribute('aria-label', label)
    btn.className = kind
    btn.style.cssText = '--x:' + x + ';--y:' + y + ';--d:' + r
    btn.innerHTML = '<i>' + padIcon(code) + '</i><span>' + label + '</span>'
    if (i < actionCodes.length) {
      btn.dataset.skill = skillCode(i)
      btn.classList.add(i === 4 ? 'summon' : 's' + i)
      btn.insertAdjacentHTML('beforeend', '<span class="skill-name"></span><b></b>')
    }
    arenaKeys.set(code, btn)
    area.append(btn)
  }
  const resize = () => {
    reset()
    wire()
  }
  let previousPortrait = innerHeight > innerWidth
  window.addEventListener('resize', () => {
    const portrait = innerHeight > innerWidth
    if (portrait !== previousPortrait) {
      previousPortrait = portrait
      resize()
    }
  })
  mobile.addEventListener('change', resize)
}

type Press = (code: string, on: boolean, source: string, cancel?: boolean) => void
let skillsOpen = false
function showSkills(open: boolean) {
  if (skillsOpen === open) return
  skillsOpen = open
  pad.classList.toggle('skills-open', open)
  const trigger = arenaKeys.get('KeyF')!
  trigger.setAttribute('aria-pressed', String(open))
  trigger.setAttribute('aria-label', open ? '取消技能' : '技能，点按切换或滑向招式')
  setText(trigger.querySelector('span')!, open ? '取消' : '技能')
  for (const [code, label] of layout.slice(0, actionCodes.length)) {
    const btn = arenaKeys.get(code)!
    const name = open ? btn.dataset.skillName || '召唤' : btn.dataset.basicName || label
    btn.setAttribute('aria-label', name)
  }
}

// Capture on the original button. Once a slide enters a skill, latch its
// action until lift, even if a charging finger drifts back across the ring.
export function wireActions(press: Press, unlock: () => void): () => void {
  const held = new Map<number, { button: HTMLButtonElement; code: string }>()
  const trigger = arenaKeys.get('KeyF')!
  let slide: number | undefined
  trigger.setAttribute('aria-label', '技能，点按切换或滑向招式')
  trigger.setAttribute('aria-pressed', 'false')
  function begin(id: number, button: HTMLButtonElement) {
    if (button === trigger) {
      if (slide !== undefined) return
      showSkills(!skillsOpen)
      if (skillsOpen) slide = id
      return
    }
    const skill = skillsOpen && button.dataset.skill
    if (skillsOpen) {
      slide = undefined
      if (!skill) showSkills(false)
    }
    const code = skill || button.dataset.code!
    held.set(id, { button, code })
    button.classList.add('pressed')
    press(code, true, 'touch' + id)
  }
  function point(e: PointerEvent) {
    return document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('#pad button')
  }
  trigger.onpointermove = (e) => {
    if (slide !== e.pointerId) return
    const target = point(e)
    if (target && target !== trigger) begin(e.pointerId, target)
  }
  for (const button of arenaKeys.values()) {
    button.onpointerdown = (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      unlock()
      button.setPointerCapture(e.pointerId)
      begin(e.pointerId, button)
    }
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        (e) => {
          const id = e.pointerId
          const cancel = e.type !== 'pointerup'
          if (id === slide) {
            slide = undefined
            // A very quick flick can arrive without an intermediate move.
            const target = cancel ? null : point(e)
            if (!target) showSkills(false)
            else if (target !== trigger) begin(id, target)
          }
          const action = held.get(id)
          if (!action) return
          held.delete(id)
          press(action.code, false, 'touch' + id, cancel)
          if (![...held.values()].some((v) => v.button === action.button))
            action.button.classList.remove('pressed')
          if (action.code.startsWith('Skill')) showSkills(false)
        }
  }
  return () => {
    slide = undefined
    held.clear()
    showSkills(false)
    for (const button of arenaKeys.values()) button.classList.remove('pressed')
  }
}

export function layoutMobile(inGame: boolean, active: boolean, sound: boolean, online: boolean) {
  const touch = mobile.matches && inGame
  const live = touch && active
  document.body.classList.toggle('mobile-fight', live)
  cab.classList.toggle('mobile-arena', touch)
  cab.classList.toggle('turned', touch && innerHeight > innerWidth)
  if (live) {
    hitAreas = []
    for (const id of ['moves', 'help', 'pause', 'sound']) {
      const button = document.getElementById(id)!
      const key = id === 'pause' && online ? 'back' : id === 'sound' && !sound ? 'mute' : id
      button.classList.add('round-tool')
      button.innerHTML =
        id === 'moves'
          ? '出招表'
          : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
            tools[key] +
            '</svg>'
    }
  }
  return touch
}
function face(button: HTMLButtonElement, key: string, draw: () => HTMLCanvasElement) {
  if (button.dataset.art === key) return
  let url = sprites.get(key)
  if (!url) {
    url = 'url(' + draw().toDataURL() + ')'
    sprites.set(key, url)
  }
  button.dataset.art = key
  button.style.setProperty('--skill-art', url)
}
function status(btn: HTMLButtonElement, name: string, amount: number, text: string, unavailable: boolean) {
  const progress = Math.round(amount * 360) + 'deg'
  if (btn.dataset.value !== progress) {
    btn.style.setProperty('--skill-fill', progress)
    btn.dataset.value = progress
  }
  btn.classList.toggle('dim', unavailable)
  btn.classList.toggle('timed', !!text)
  setText(btn.querySelector('b')!, text)
  setText(btn.querySelector('.skill-name')!, name)
}
function specials(p: Player) {
  const shield = arenaKeys.get('Space')!
  const low = p.guard && p.crouch
  shield.classList.toggle('low', low)
  setText(shield.querySelector('span')!, low ? '蹲防' : '防御')
  const axis = p.grounded && readDirection(p.held, p.dir)
  directionKeys.forEach((key, i) => {
    const [code, normal] = layout[i]
    const btn = arenaKeys.get(code)!
    const label = axis ? directionMoves[axis][key].name : normal
    if (btn.dataset.basicName !== label) {
      btn.dataset.basicName = label
      if (!skillsOpen) btn.setAttribute('aria-label', label)
      btn.classList.toggle('directional', !!axis)
      setText(btn.querySelector('span')!, label)
    }
  })
  p.data.specials.forEach((move, i) => {
    const button = arenaKeys.get(actionCodes[i])!
    const [name, shape] = skills[move.technique]
    face(button, shape + i, () => icon(shape, i))
    if (button.dataset.move !== move.name) {
      button.dataset.move = move.name
      button.dataset.skillName = (move.name + ' ' + move.cost + '% ' + chargeHint(move)).trim()
      if (skillsOpen) button.setAttribute('aria-label', button.dataset.skillName)
    }
    const cd = p.cooldowns[i]
    const charge = p.skill === move && chargeLabel(p)
    button.classList.toggle('charging', !!charge)
    if (charge) {
      status(button, name, p.chargeProgress, charge, false)
      return
    }
    status(
      button,
      name,
      cd ? 1 - cd / (move.cooldown ?? skillCooldowns[i]) : 1,
      p.banned || p.silence ? '封' : cd ? (Math.ceil(cd / 6) / 10).toFixed(1) : '',
      p.meter < move.cost || !!cd || !!p.silence || p.banned,
    )
  })
  const summon = arenaKeys.get('KeyL')!
  face(summon, 'model' + p.id, () => badge(p.id))
  const ally = p.ally
  const ready = !ally && p.meter >= 100 && !p.silence && !p.banned && !p.assist
  summon.classList.toggle('ready', ready)
  arenaKeys.get('KeyF')!.classList.toggle('ready', ready)
  status(
    summon,
    ally ? '协战中' : ready ? '召唤' : Math.floor(p.meter) + '%',
    ally ? ally.hp / ally.maxHp : p.meter / 100,
    !ally && (p.banned || p.silence) ? '封' : '',
    !ready && !ally,
  )
}
let hitAreas: { btn: HTMLElement; x: number; y: number }[] = []
function avoidActors(b: Battle) {
  // De-emphasise only the buttons a fighter is actually passing behind.
  if (!hitAreas.length || cab.clientWidth !== padWidth || cab.clientHeight !== padHeight) {
    padWidth = cab.clientWidth
    padHeight = cab.clientHeight
    const turned = cab.classList.contains('turned')
    const box = cab.getBoundingClientRect()
    hitAreas = [...arenaKeys.values(), pad.querySelector<HTMLElement>('.stick')!].map((btn) => {
      const r = btn.getBoundingClientRect()
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2
      return {
        btn,
        x: (1280 * (turned ? y - box.top : x - box.left)) / padWidth,
        y: (720 * (turned ? box.right - x : y - box.top)) / padHeight,
      }
    })
  }
  for (const { btn, x, y } of hitAreas) {
    const dim = b.roster.some(
      (p) =>
        !p.fallen &&
        Math.abs(x - p.x) < (x < 480 ? 162 : 113) &&
        y > p.y - 64 + p.z - actorHeight(b, p) - (p.charging ? 92 : 18) &&
        y < p.y - 64 + p.z + 26,
    )
    btn.classList.toggle('covered', dim)
  }
}
let padWidth = 0,
  padHeight = 0
export function drawMobile(b: Battle, seat?: number) {
  if (!document.body.classList.contains('mobile-fight')) return
  const players = activePair(b, seat)
  const me = players[(seat ?? 0) % 2]
  const spectator = seat !== undefined && me.pilot !== seat
  pad.classList.toggle('spectator', spectator)
  // The amber ring is stick intent. Show the run text only when moving,
  // so blocking or finishing a strike never looks like a running guard.
  pad.classList.toggle('sprinting', !spectator && me.sprinting)
  if (!spectator) {
    avoidActors(b)
    specials(me)
  }
  pad.classList.toggle('cinematic', b.state === 'cutin' || b.state === 'ko')
  for (let i = 0; i < 2; i++) {
    const p = players[i]
    const gauge = pad.querySelector('.gauges')!.children[i]
    const percent = p.fallen ? 0 : Math.floor(p.meter)
    const name = p.fallen ? 'KO' : (p.pilot !== undefined ? p.pilot + 1 + 'P' : 'CPU') + ' ' + percent + '%'
    if (gauge.getAttribute('data-label') === name) continue
    gauge.setAttribute('data-label', name)
    setText(gauge.querySelector('span')!, name)
    gauge.querySelector('i')!.style.transform = 'scaleX(' + percent / 100 + ')'
  }
}
