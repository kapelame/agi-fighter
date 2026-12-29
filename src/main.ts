import { initMobile, layoutMobile, drawMobile, wireActions } from './ui/mobile'
import { showStarCard } from './ui/star'
import { Lobby } from './net/lobby'
import { Duel } from './net/duel'
import { moveList, moveRect, moveTabRect, comboRect, comboLabel } from './ui/movelist'
import { initTall, layoutTall, drawTall } from './ui/tall'
import { ArcadeAudio } from './audio'
import { Squad } from './net/squad'
import { Battle } from './engine/battle'
import { keySettings } from './ui/key-settings'
import { actionCodes, skillCode, keyMap, keyAction, labelFor } from './engine/bindings'
import { Controls } from './engine/control'
import { title, rowY, menus, modeIds } from './ui/title'
import { Selection, previewTicks, galleryButtons, drawSelect, stages, gridX, gridY, stageX } from './ui/select'
import { c, rect, key, txt, ink, box, white, canvas, touchLayout } from './ui/draw'
import { help, options, tool, pauseItems, endItems, previewItems } from './ui/menus'
import { activePair } from './ui/active-pair'
import { fight } from './ui/combat'
import { intermission, victory } from './ui/victory'
import {
  galleryVictory,
  matchVictory,
  roundVictory,
  trainingVictory,
  type RoundVictory,
  type Victory,
} from './ui/victory-data'
import { fighters } from './data/fighters'

type Scene = 'home' | 'choose' | 'play' | 'result'
const sound = new ArcadeAudio()
const controls = new Controls()
const layer = document.querySelector('#buttons')!
const select: Selection = { mode: 0, id: 0, step: 0, first: 0, stage: 0, level: 1, perform: 0, skill: 4 }
let scene: Scene = 'home',
  paused = false,
  manual = false,
  cursor = 0,
  hover = '',
  b: Battle,
  tick = 0,
  toast = '',
  toastTime = 0
let listing = false,
  directional = false,
  menu = 0,
  opponent = 8,
  returnToGallery = false
let previewKO: Battle | undefined
let result: Victory
let victoryStart = 0
let roundCut: RoundVictory | undefined
let trainingCut: RoundVictory | undefined
const resultDelay = 60
const resultReady = () => result.preview || tick - victoryStart >= resultDelay
const unlock = () => sound.unlock()
const play = (name: string) => sound.play(name)
const show = (s: string) => {
  toast = s
  toastTime = 115
}
const settings = keySettings((notice) => {
  controls.clear()
  if (notice) show(notice)
  play(notice ? 'confirm' : 'back')
  wire()
})
function editKeys() {
  controls.clear()
  settings.show(online())
}
const choose = (i: number) => {
  if (cursor !== i) {
    play('select')
    cursor = i
  }
}

let duel: Duel | undefined
function onlineHome() {
  duel = undefined
  menu = modeIds.indexOf(4)
  listing = false
  home()
}
function onlineRun(battle: Battle, stage: number) {
  roundCut = trainingCut = undefined
  b = battle
  select.stage = stage
  select.mode = 4
  manual = paused = listing = false
  cursor = 0
  scene = 'play'
  controls.clear()
  play('confirm')
  wire()
}
function onlineDone() {
  showVictory(matchVictory(b))
}
function resultItems() {
  return result.preview ? previewItems : endItems
}
function showVictory(win: Victory) {
  roundCut = trainingCut = undefined
  result = win
  victoryStart = tick
  manual = paused = listing = false
  cursor = 0
  scene = 'result'
  controls.clear()
  play('win')
  wire()
}
const squad = new Squad({ play, home: onlineHome, run: onlineRun, done: onlineDone })
const online = () => !!duel || squad.active
const localSeat = () => duel?.link.side ?? (squad.active ? squad.seat : undefined)
const lobby = new Lobby({
  play,
  home: onlineHome,
  squad: (invite) => (invite ? squad.entry('', invite) : squad.create()),
  connected(link) {
    const resetPick = (id: number, stage: number) => {
      manual = paused = listing = false
      controls.clear()
      Object.assign(select, { mode: 4, id, first: id, step: link.side, stage, skill: 4, perform: 0 })
      scene = 'choose'
      wire()
    }
    duel = new Duel(link, {
      play,
      choose: resetPick,
      run: onlineRun,
      done() {
        lobby.finish()
        onlineDone()
      },
      error(reason) {
        lobby.entry(reason)
      },
    })
    resetPick(duel.me.pick, duel.me.stage)
  },
  data(s) {
    duel?.receive(s)
  },
})
function peek(id: number) {
  if (duel?.me.ready) return
  duel?.pick(id, select.stage)

  if (id !== select.id) {
    play('select')
    select.id = id
    select.perform = 0
    select.skill = 4
  }
}
function start() {
  roundCut = trainingCut = undefined
  controls.clear()
  cursor = 0
  manual = paused = false
  scene = 'play'
  b = new Battle([select.first, opponent], select.mode === 2 ? 'training' : 'ai', select.level, play)
  wire()
}
function chooseMode(i: number, reset = true) {
  if (i === 4) {
    lobby.entry()
    return
  }
  scene = 'choose'
  manual = paused = false
  if (reset) {
    select.first = 0
    opponent = 8
    returnToGallery = false
    menu = modeIds.indexOf(i)
  }
  select.mode = i
  select.id = select.first
  select.step = 0
  select.perform = 0
  select.skill = 4
  wire()
}
function inspectSkill(i: number, explicit = false) {
  if (i !== select.skill || explicit) {
    select.skill = i
    select.perform = i === 4 ? 82 : previewTicks
    play(explicit ? 'special' : 'select')
  }
}
function confirmFighter() {
  if (duel) {
    if (!duel.me.ready) {
      play('confirm')
      duel.pick(select.id, select.stage, true)
      wire()
    }
    return
  }

  play('confirm')
  if (select.mode === 3) {
    select.perform = select.skill === 4 ? 109 : previewTicks
    return
  }
  if (!select.step) {
    select.first = select.id
    if (opponent === select.first) opponent = (opponent + 1) % 9
    select.id = opponent
    select.step = 1
    select.skill = 4
    select.perform = 0
    wire()
  } else {
    opponent = select.id
    start()
  }
}
// A disposable round uses the selected fighter's real punch, KO clock and
// sound. Never borrow the live match or change a saved training setup.
function previewFinish() {
  select.perform = 0
  const demo = new Battle([select.id, select.id === 0 ? 1 : 0], 'vs', 1, play)
  demo.state = 'fight'
  demo.tick = 180
  demo.players[0].x = 568
  demo.players[1].x = 688
  demo.players[1].hp = 1
  demo.step([new Set(['lp']), new Set()])
  previewKO = demo
}
function previewVictory(offset = 0) {
  select.perform = 0
  select.id = (select.id + offset + fighters.length) % fighters.length
  showVictory(galleryVictory(select.id))
}
function previewTrainingVictory() {
  if (b.state !== 'fight') return
  controls.clear()
  trainingCut = { win: trainingVictory(b), age: 0, round: b.round, duration: 150 }
  play('win')
}
function returnFromVictory() {
  scene = 'choose'
  cursor = 0
  wire()
}
function home() {
  roundCut = trainingCut = undefined
  scene = 'home'
  cursor = menu
  paused = manual = false
  controls.clear()
  wire()
}
function pause() {
  if (online()) {
    controls.clear()
    if (duel) lobby.leave()
    else squad.leave()
    return
  }
  trainingCut = undefined
  paused = !paused
  cursor = 0
  controls.clear()
  play('pause')
  wire()
}
function toggleHelp() {
  manual = !manual
  controls.clear()
  play(manual ? 'confirm' : 'back')
  wire()
}
function toggleList() {
  listing = !listing
  if (listing) directional = false
  controls.clear()
  play(listing ? 'confirm' : 'back')
  wire()
}
function listPage(combos: boolean) {
  if (directional === combos) return
  directional = combos
  play('select')
  wire()
}
function tryDirection(i: number) {
  // Start in striking range. Simulate the same two press edges as the pad.
  b.resetTraining()
  const [p, q] = b.players
  p.x = 565
  q.x = 715
  toggleList()
  const axis = [p.dir === 1 ? keyMap.right : keyMap.left, p.dir === 1 ? keyMap.left : keyMap.right, keyMap.north, keyMap.south][i >> 2]
  const attack = actionCodes[i % 4]
  for (const code of [axis, attack]) {
    controls.set(code, true)
    controls.set(code, false)
  }
}
function tryMove(i: number) {
  const p = b.players[0]
  if (
    b.state !== 'fight' ||
    p.stun ||
    p.root ||
    p.meal ||
    p.silence ||
    p.banned ||
    p.cast ||
    p.move ||
    p.attackRest ||
    p.assist ||
    (p.ally && i === 4) ||
    b.hitstop
  )
    b.resetTraining()
  toggleList()
  const k = skillCode(i)
  controls.set(k, true)
  controls.set(k, false)
}
function back() {
  if (listing) {
    toggleList()
    return
  }
  if (manual) {
    toggleHelp()
    return
  }
  if (online()) {
    controls.clear()
    if (duel) lobby.leave()
    else squad.leave()
    return
  }
  if (scene === 'play') {
    pause()
    return
  }
  if (scene === 'home') return
  play('back')
  if (scene === 'result' && result.preview) return returnFromVictory()
  if (scene === 'choose' && select.step) {
    select.id = select.first
    select.step = 0
    wire()
  } else home()
}
function act() {
  if (manual) {
    toggleHelp()
    return
  }
  if (paused && cursor === 0) {
    pause()
    return
  }
  if (paused && cursor === 1) {
    toggleHelp()
    return
  }
  if (scene === 'choose') {
    confirmFighter()
    return
  }
  // A last flurry of J / Space should never vote for an immediate rematch.
  if (scene === 'result' && !resultReady()) return
  play('confirm')
  if (scene === 'home') {
    chooseMode(modeIds[cursor])
    return
  }
  if (scene === 'result' || paused) {
    const i = paused ? cursor - 2 : cursor
    if (scene === 'result' && result.preview) {
      if (i === 2) returnFromVictory()
      else previewVictory(i === 0 ? 1 : 0)
      return
    }
    if (squad.active) {
      if (i === 2) squad.exit()
      else squad.vote(i === 1)
      return
    }
    if (duel) {
      if (i === 2) lobby.exit()
      else duel.vote(i === 1)
      return
    }
    if (i === 0) start()
    else if (i === 1) chooseMode(returnToGallery ? 3 : select.mode, false)
    else home()
  }
}
function cycleLevel() {
  select.level = (select.level + 1) % 3
  play('select')
}
function stage(i: number) {
  if (duel && (duel.link.side === 1 || duel.me.ready)) return
  select.stage = (3 + i) % 3
  duel?.pick(select.id, select.stage)
  play('select')
}
function dummy() {
  if (b.state === 'ko') return
  b.dummy = (b.dummy + 1) % 3
  play('select')
}
function reset() {
  roundCut = trainingCut = undefined
  controls.clear()
  b.resetTraining()
  play('confirm')
}
// Some browsers support orientation lock only in fullscreen. Request it on
// a real gesture, then retry if the player explicitly enters fullscreen.
// The rotated layout is already active while waiting or if lock is denied.
async function preferLandscape() {
  if (!touchLayout.matches || !navigator.maxTouchPoints) return
  const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }
  try { await orientation?.lock?.('landscape') } catch { /* CSS handles portrait lock. */ }
}

function full() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => show('可使用浏览器的全屏快捷键'))
  else if (document.documentElement.requestFullscreen)
    document.documentElement.requestFullscreen().catch(() => show('请使用浏览器的全屏快捷键'))
  else show('请使用浏览器的全屏快捷键')
}
function mute() {
  sound.enabled = !sound.enabled
  if (sound.enabled) play('confirm')
  show(sound.enabled ? '音效已开启' : '音效已关闭')
  wire()
}
function enter() {
  play('confirm')
  chooseMode(modeIds[cursor])
}
let promo = false
function events(e: KeyboardEvent) {
  if (promo || settings.open || lobby.open || squad.open) return
  if (e.altKey || e.metaKey || e.ctrlKey) return
  const k = e.code
  if (k === 'Tab') return
  if (k === 'Space' || k === 'Enter' || k.startsWith('Arrow') || k.startsWith('Numpad')) e.preventDefault()
  if (e.repeat) return
  unlock()
  if (trainingCut) {
    if (k === 'Escape') trainingCut = undefined
    else if (keyAction(k) === 'mute') mute()
    return
  }
  if (previewKO) {
    if (k === 'Escape') previewKO = undefined
    else if (keyAction(k) === 'mute') mute()
    return
  }
  if (k === 'Escape') {
    e.preventDefault()
    back()
    return
  }
  const binding = keyAction(k)
  // Remapped attacks must not steal the menu's fixed navigation keys.
  const reserved = k === 'Space' || k === 'KeyQ' || k === 'KeyE' || k.startsWith('Arrow') ||
    (scene === 'choose' && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR'].includes(k))
  if (!manual && !reserved && (listing || scene === 'choose')) {
    const slot = controls.shortcut(k)
    if (slot >= 0) {
      if (!listing) return inspectSkill(slot, true)
      if (!directional && b.mode === 'training') return tryMove(slot)
    }
  }
  if (listing) {
    if (['KeyQ', 'KeyE', 'ArrowRight', 'ArrowLeft'].includes(k)) return listPage(!directional)
    if (binding === 'moves' || k === 'Enter' || k === 'Space') toggleList()
    else if (binding === 'mute') mute()
    return
  }
  const active = scene === 'play' && !manual && !paused
  const menuNav = !active && (k.startsWith('Arrow') || ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ',
    'Numpad1', 'KeyQ', 'KeyE', 'KeyR'].includes(k))
  if (!menuNav) {
    if (binding === 'mute') return mute()
    if (binding === 'help' || (!binding && k === 'Slash')) return toggleHelp()
    if (binding === 'full') return full()
    if (binding === 'pause' && !manual && scene === 'play') return pause()
  }
  if (active) {
    if (binding === 'moves') return toggleList()
    if (b.mode === 'training') {
      if (binding === 'dummy') return dummy()
      if (binding === 'reset') return reset()
    }
    const seat = localSeat()
    const me = activePair(b, seat)[(seat ?? 0) % 2]
    controls.set(k, true, me.dir)
    return
  }
  const isGo = ['Enter', 'Space', 'NumpadEnter'].includes(k) || (scene !== 'choose' && k === 'KeyJ')
  if (manual) {
    if (isGo) toggleHelp()
    return
  }
  if (isGo) {
    if (
      document.activeElement instanceof HTMLButtonElement &&
      layer.contains(document.activeElement) &&
      document.activeElement.matches(':focus-visible') &&
      k !== 'KeyJ'
    ) {
      document.activeElement.click()
      return
    }
    act()
    return
  }
  if (scene === 'result' && !resultReady()) return
  const dx = ['KeyA', 'ArrowLeft'].includes(k) ? -1 : ['KeyD', 'ArrowRight'].includes(k) ? 1 : 0
  const dy = ['KeyW', 'ArrowUp'].includes(k) ? -1 : ['KeyS', 'ArrowDown'].includes(k) ? 1 : 0
  if ((dx || dy) && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  if (scene === 'choose') {
    if (dx || dy) peek((select.id + 9 + 3 * dy + dx) % 9)
    if (select.mode !== 3) {
      if (k === 'KeyQ') stage(select.stage - 1)
      if (k === 'KeyE') stage(select.stage + 1)
      if (k === 'KeyR' && !duel) cycleLevel()
    }
    return
  }
  if (scene === 'result' && result.preview && dx) return previewVictory(dx)
  if (dx || dy) {
    const n = paused ? pauseItems.length : scene === 'result' ? resultItems().length : menus.length
    choose((cursor + dx + dy + n) % n)
  }
}
let mobileLayout = false
function wire() {
  buttons()
  const playing = scene === 'play'
  // Keep menus and gameplay in the same coordinate system. Only a live
  // fight needs the virtual stick and action buttons.
  mobileLayout = layoutMobile(playing && !manual && !listing && !paused, sound.enabled, online())
  if (mobileLayout) {
    canvas.parentElement!.classList.remove('upright')
    return
  }
  layoutTall(listing ? 'list' : scene, manual, paused, select.mode)
}
function buttons() {
  layer.replaceChildren()
  document.getElementById('github-star')!.hidden = scene !== 'home' || manual || promo
  hover = ''
  document.body.classList.toggle('in-match', scene === 'play' && !paused && !manual && !listing)
  canvas.setAttribute(
    'aria-label',
    listing
      ? '出招表'
      : manual
        ? '按键说明'
        : paused
          ? '已暂停'
          : { home: 'AGI 格斗', choose: '选择角色', play: '对战中', result: '比赛结果' }[scene],
  )
  const button = (
    id: string,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    activate: () => void,
    over = () => {},
  ) => {
    const el = document.createElement('button')
    el.id = id
    el.setAttribute('aria-label', label)
    if (id === 'sound') el.setAttribute('aria-pressed', String(sound.enabled))
    if (id === 'list0' || id === 'list1')
      el.setAttribute('aria-pressed', String(directional === (id === 'list1')))
    if (['full', 'sound', 'pause'].includes(id)) el.title = label
    el.style.cssText =
      'left:' + x / 12.8 + '%;top:' + y / 7.2 + '%;width:' + w / 12.8 + '%;height:' + h / 7.2 + '%'
    el.onpointermove = (ev) => {
      if (hover !== id && ev.pointerType !== 'touch') {
        hover = id
        over()
      }
    }
    el.onfocus = () => {
      if (el.matches(':focus-visible')) {
        hover = id
        over()
      }
    }
    el.onpointerleave = () => {
      if (hover === id) hover = ''
    }
    el.onclick = () => {
      unlock()
      el.blur()
      activate()
    }
    layer.appendChild(el)
  }
  if (listing) {
    button('close', '关闭出招表', 1160, 46, 46, 44, toggleList)
    button('list0', '角色技能', ...moveTabRect(0), () => listPage(false))
    button('list1', '方向组合', ...moveTabRect(1), () => listPage(true))
    if (b.mode === 'training' && directional) {
      for (let i = 0; i < 16; i++)
        button('combo' + i, '试招 ' + comboLabel(i), ...comboRect(i), () => tryDirection(i))
    } else if (b.mode === 'training')
      for (let i = 0; i < 5; i++)
        button('move' + i, '试招 ' + (b.players[0].data.specials[i]?.name || '召唤'), ...moveRect(i), () =>
          tryMove(i),
        )
    return
  }
  if (manual) {
    if (!touchLayout.matches) button('key-settings', '键位设置', 864, 83, 152, 44, editKeys)
    button('close', '关闭按键说明', 1043, 83, 46, 44, toggleHelp)
    return
  }
  function item(i: number) {
    cursor = i
    act()
  }
  if (paused) {
    pauseItems.forEach((name, i) =>
      button(
        'p' + i,
        name,
        474,
        218 + i * 73,
        332,
        54,
        () => item(i),
        () => choose(i),
      ),
    )
    return
  }
  if (scene === 'home') {
    menus.forEach(([name], i) =>
      button(
        'mode' + modeIds[i],
        name,
        462,
        rowY(i),
        356,
        63,
        () => {
          cursor = i
          enter()
        },
        () => choose(i),
      ),
    )
  } else if (scene === 'choose') {
    button('back', '返回', 38, 19, 46, 44, back)
    for (let i = 0; i < 5; i++)
      button(
        'move' + i,
        i === 4 ? '查看召唤能力' : '查看必杀 ' + (i + 1),
        875,
        110 + i * 47,
        359,
        46,
        () => inspectSkill(i, true),
        () => inspectSkill(i),
      )
    fighters.forEach((f, i) =>
      button(
        'f' + i,
        f.name,
        gridX(i),
        gridY(i),
        145,
        134,
        () => {
          if (duel) {
            peek(i)
            return
          }
          if (matchMedia('(pointer:coarse)').matches && select.mode !== 3) {
            peek(i)
            return
          }
          select.id = i
          confirmFighter()
        },
        () => peek(i),
      ),
    )
    if (select.mode !== 3) {
      if (!duel?.link.side)
        stages.forEach((name, i) => button('s' + i, name, stageX(i), 570, 205, 100, () => stage(i)))
      if (!duel) button('level', '切换 AI 难度', 706, 574, 204, 92, cycleLevel)
      button(
        'confirm',
        duel ? '确认出战' : !select.step ? '确认 1P' : select.mode === 2 ? '开始训练' : '开始对战',
        936,
        574,
        305,
        92,
        confirmFighter,
      )
    } else {
      const train = () => {
        select.first = select.id
        select.mode = 2
        opponent = select.first === 8 ? 0 : 8
        returnToGallery = true
        play('confirm')
        start()
      }
      const actions = {
        demo: confirmFighter,
        'finish-demo': previewFinish,
        'victory-demo': previewVictory,
        try: train,
      }
      for (const { id, name, x, w } of galleryButtons) {
        button(id, id === 'demo' ? '演示出招或召唤' : name, x, 575, w, 73, actions[id])
      }
    }
  } else if (scene === 'result') {
    if (resultReady()) {
      resultItems().forEach((name, i) =>
        button(
          'r' + i,
          name,
          780,
          456 + i * 66,
          320,
          54,
          () => item(i),
          () => choose(i),
        ),
      )
    }
  } else {
    button('moves', '出招表', 558, 612, 164, 43, toggleList)
    button('pause', online() ? '离开房间' : '暂停', 616, 652, 48, 47, pause)
    button('help', '按键说明', 553, 652, 46, 47, toggleHelp)
    button('sound', sound.enabled ? '关闭音效' : '开启音效', 680, 652, 46, 47, mute)
    if (b.mode === 'training') {
      button('dummy', '切换陪练', 469, 132, 201, 44, dummy)
      button('reset', '重置训练', 675, 132, 117, 44, reset)
      button('train-victory', '胜利预览', 925, 132, 137, 44, previewTrainingVictory)
    }
    return
  }
  if (scene === 'home' && !touchLayout.matches) button('key-settings', '键位设置', 186, 19, 260, 44, editKeys)
  const x = scene === 'home' ? 24 : 982
  button('help', '按键说明', x, 19, 146, 44, toggleHelp)
  button(
    'sound',
    sound.enabled ? '关闭音效' : '开启音效',
    scene === 'home' ? 1040 : 1145,
    19,
    scene === 'home' ? 151 : 46,
    44,
    mute,
  )
  button('full', '切换全屏', 1207, 19, 46, 44, full)
}
function draw() {
  c.save()
  const cut = scene === 'play' ? trainingCut ?? roundCut : undefined
  const finishing = !!previewKO || !!cut || (scene === 'play' && !!b.finisher)
  const fullFrame = finishing && !manual && !listing && !paused
  document.body.classList.toggle('finishing', fullFrame)
  if (previewKO) fight(previewKO, select.stage, select.level, tick)
  else if (cut && fullFrame) intermission(cut, select.stage, !!trainingCut, !!duel?.waiting || squad.waiting)
  else if (scene === 'home') title(tick, cursor, hover)
  else if (scene === 'choose') {
    if (duel?.link.side && duel.other) select.stage = duel.other.stage
    drawSelect(select, tick, hover, duel)
    tool('back', 38, 19, hover === 'back')
  } else if (scene === 'play') {
    rect(0, 0, 1280, 720, ink)
    const seat = localSeat()
    fight(b, select.stage, select.level, tick, seat, duel?.remoteOffset ?? squad.offsets)
    if (seat !== undefined && b.state !== 'cutin' && (!finishing || duel?.waiting)) {
      const { route, ping } = duel?.link ?? squad
      const side = seat % 2
      const who = (duel ? '' : side ? '红队 ' : '蓝队 ') + (seat + 1) + 'P'
      const col = side ? '#ffac91' : '#72f5ff'
      box(508, 139, 264, 30, ink + 'bf', 4)
      txt(
        who + ' · ' + (route === 'direct' ? '直连' : '中继') + ' · ' + ping + ' ms',
        640,
        154,
        19,
        col,
        'center',
        246,
      )
      if (duel?.waiting || squad.waiting) {
        box(447, 269, 386, 66, ink + 'ea', 6)
        txt('等待玩家同步…', 640, 302, 28, white, 'center')
      }
    }
    if (!mobileLayout && b.state !== 'cutin' && !finishing) {
      box(558, 612, 164, 42, hover === 'moves' ? '#313979' : '#050620d9', 5)
      key(labelFor('moves'), 565, 634, 61)
      txt('出招表', 635, 633, 23, white)
    }
    if (!mobileLayout && !finishing) {
      tool('pad', 553, 652, hover === 'help')
      tool(online() ? 'back' : 'pause', 617, 652, hover === 'pause')
      tool(sound.enabled ? 'volume' : 'mute', 680, 652, hover === 'sound')
    } else if (mobileLayout && !finishing) drawMobile(b, seat)
    if (paused) options(cursor, true, tick)
  } else {
    const age = tick - victoryStart
    victory(result, select.stage, age)
    if (resultReady()) options(cursor, false, age, resultItems())
    if (squad.active && squad.voteText) {
      box(721, 406, 438, 43, ink + 'ee', 5)
      txt(squad.voteText, 940, 427, 22, '#ffde56', 'center', 424)
    }
    if (duel && resultReady() && (duel.me.vote || duel.other?.vote)) {
      box(728, 451, 421, 128, ink + 'f0', 7)
      if (duel.me.vote) {
        txt(duel.me.vote === 2 ? '已申请重选角色' : '已申请再战', 940, 489, 28, '#ffde56', 'center')
        txt('等待对手确认…', 940, 537, 24, white, 'center')
      } else {
        options(cursor, false, tick)
        txt(duel.other?.vote === 2 ? '对手希望重选角色' : '对手想再战一局', 940, 433, 20, '#ffde56', 'center')
      }
    }
  }
  if (scene !== 'play' && !previewKO) {
    tool('pad', scene === 'home' ? 24 : 982, 19, hover === 'help', 146, '按键说明')
    if (scene === 'home')
      tool(
        sound.enabled ? 'volume' : 'mute',
        1040,
        19,
        hover === 'sound',
        151,
        sound.enabled ? '音效 开' : '音效 关',
      )
    else tool(sound.enabled ? 'volume' : 'mute', 1145, 19, hover === 'sound')
    tool('full', 1207, 19, hover === 'full')
  }
  if (listing) moveList(b, hover, localSeat(), directional)
  if (manual) help(hover, localSeat())
  if (toastTime > 0) {
    box(431, 12, 418, 39, ink)
    txt(toast, 640, 32, 21, white, 'center')
  }
  c.restore()
  if (!mobileLayout) drawTall(tick, cursor, fullFrame)
}
function step() {
  tick++
  if (toastTime > 0) toastTime--
  if (scene === 'result' && !result.preview && tick - victoryStart === resultDelay) wire()
  if (previewKO) {
    previewKO.step([new Set(), new Set()])
    // Also release the menu if a future change to punch reach makes the demo miss.
    if (previewKO.state !== 'ko' && (previewKO.state !== 'fight' || previewKO.age > 60)) previewKO = undefined
    return
  }
  if (online() && scene === 'play') {
    const match = duel ?? squad
    match.step(() =>
      lobby.open || squad.open || manual || listing
        ? [new Set<string>(), new Set<string>()]
        : controls.frame(),
    )
    // Online callbacks may have switched scenes while confirming this step.
    if (scene === 'play') {
      roundCut = roundVictory(b, roundCut)
      if (roundCut && (listing || manual)) {
        listing = manual = false
        wire()
      }
    }
    return
  }
  if (manual || paused || listing) return
  if (trainingCut) {
    if (++trainingCut.age >= trainingCut.duration) trainingCut = undefined
    return
  }
  if (scene === 'choose' && select.perform > 0) select.perform--
  if (scene === 'play') {
    const [primary, alternate] = controls.frame()
    for (const key of alternate) primary.add(key)
    b.step([primary, new Set<string>()])
    roundCut = roundVictory(b, roundCut)
    if (b.state === 'end') showVictory(matchVictory(b))
  }
}
let last = 0,
  acc = 0
const stepMs = 1000 / 60
function animate(now: number) {
  acc += Math.min(Math.max(0, now - last), 100)
  last = now
  while (acc + 1e-6 >= stepMs) {
    acc -= stepMs
    step()
  }
  draw()
  requestAnimationFrame(animate)
}
// The web build streams its art as separate files. One dropped request must
// not leave the player on the loading screen forever.
async function loadImage(img: HTMLImageElement) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await img.decode()
    } catch (err) {
      if (attempt === 4) throw err
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
      img.src = img.src
    }
  }
}
async function boot() {
  // Keep old bookmarks and room fragments usable on self-hosted copies.
  if (/^https?:$/.test(location.protocol)) {
    const url = new URL(location.href)
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v')
      history.replaceState(history.state, '', url)
    }
  }
  await Promise.all([
    ...Array.from(document.images, loadImage),
    document.fonts.load('24px Pixel', 'AGI格斗'),
    document.fonts.load('16px Arcade'),
  ])
  document.querySelector('#loading')?.remove()
  window.addEventListener('keydown', events)
  window.addEventListener('keyup', (e) => controls.set(e.code, false))
  window.addEventListener('blur', () => {
    controls.clear()
    if (!online() && scene === 'play' && !paused && !manual && !listing) pause()
  })
  document.addEventListener('contextmenu', (e) => e.preventDefault())
  document.addEventListener('click', preferLandscape, { once: true, capture: true })
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) void preferLandscape()
  })
  initMobile(() => controls.clear(), wire)
  controls.touch(unlock, wireActions)
  initTall(wire)
  wire()
  if (!squad.invite() && !lobby.invite()) {
    promo = true
    showStarCard(() => {
      promo = false
      wire()
    })
  }
  window.addEventListener('hashchange', () => {
    if (!online() && !squad.open && !lobby.open && scene === 'home') {
      if (!squad.invite()) lobby.invite()
    }
  })
  draw()
  requestAnimationFrame(animate)
}
boot().catch((err) => {
  console.error(err)
  const loading = document.querySelector<HTMLElement>('#loading')
  if (!loading) return
  loading.textContent = '素材加载失败，点此重试'
  loading.setAttribute('role', 'button')
  loading.style.cursor = 'pointer'
  loading.onclick = () => location.reload()
})
