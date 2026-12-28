import { initMobile, layoutMobile, drawMobile } from './ui/mobile'
import { showStarCard } from './ui/star'
import { Lobby } from './net/lobby'
import { Duel } from './net/duel'
import { moveList, moveRect } from './ui/movelist'
import { initTall, layoutTall, drawTall } from './ui/tall'
import { ArcadeAudio } from './audio'
import { TeamSelect } from './ui/teams'
import { BattleVoices } from './voices'
import { Battle, type TeamMode } from './engine/battle'
import { Controls } from './engine/control'
import { title, rowY, menus } from './ui/title'
import { Selection, previewTicks, drawSelect, stages, gridX, gridY, stageX } from './ui/select'
import { c, rect, key, txt, ink, box, white, canvas } from './ui/draw'
import { help, options, tool, pauseItems, endItems } from './ui/menus'
import { fight, victory } from './ui/combat'
import { fighters } from './data/fighters'

type Scene = 'teams' | 'home' | 'choose' | 'play' | 'result'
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
  menu = 0,
  opponent = 8,
  returnToGallery = false
const voices = new BattleVoices()
let voiceEnabled = true
const unlock = () => {
  sound.unlock()
  voices.unlock()
}
const play = (name: string) => {
  if (name.startsWith('voice:')) {
    const [, actor, line, side] = name.split(':')
    voices.say(Number(actor), Number(line), Number(side))
  } else sound.play(name)
}
let teamIds: [number, number, number, number] = [0, 8, 3, 4]
let teamMode: TeamMode = 'solo'
const teams = new TeamSelect(
  (ids, mode, stage, level) => {
    teamIds = ids
    teamMode = mode
    Object.assign(select, { first: ids[0], stage, level })
    opponent = ids[1]
    start()
  },
  back,
  play,
)
const show = (s: string) => {
  toast = s
  toastTime = 115
}
const choose = (i: number) => {
  if (cursor !== i) {
    play('select')
    cursor = i
  }
}

let duel: Duel | undefined
const lobby = new Lobby({
  play,
  home() {
    duel = undefined
    menu = 4
    listing = false
    home()
  },
  connected(link) {
    const resetPick = (id: number, stage: number) => {
      manual = paused = listing = false
      controls.clear()
      voices.clear()
      Object.assign(select, { mode: 4, id, first: id, step: link.side, stage, skill: 4, perform: 0 })
      scene = 'choose'
      wire()
    }
    duel = new Duel(link, {
      play,
      choose: resetPick,
      run(battle, stage) {
        voices.clear()
        b = battle
        select.stage = stage
        manual = paused = listing = false
        cursor = 0
        scene = 'play'
        controls.clear()
        play('confirm')
        wire()
      },
      done() {
        lobby.finish()
        manual = paused = listing = false
        cursor = 0
        scene = 'result'
        controls.clear()
        play('win')
        wire()
      },
      error(reason) {
        lobby.entry(reason)
      },
    })
    resetPick(duel.me.pick, duel.me.stage)
  },
  data(s) {
    const prev = duel?.me.team
    duel?.receive(s)
    if (scene === 'choose' && prev !== duel?.me.team) wire()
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
  controls.clear()
  cursor = 0
  manual = paused = false
  scene = 'play'
  voices.clear()
  b =
    select.mode === 5
      ? new Battle([teamIds[0], teamIds[1]], 'vs', select.level, play, [teamIds[2], teamIds[3]], teamMode)
      : new Battle(
          [select.first, opponent],
          (['ai', 'vs', 'training'] as const)[select.mode],
          select.level,
          play,
        )
  wire()
}
function chooseMode(i: number, reset = true) {
  if (i === 4) {
    lobby.entry()
    return
  }
  voices.clear()
  scene = i === 5 ? 'teams' : 'choose'
  manual = paused = false
  if (reset) {
    select.first = 0
    opponent = 8
    returnToGallery = false
    menu = i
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
function home() {
  voices.clear()
  scene = 'home'
  cursor = menu
  paused = manual = false
  controls.clear()
  wire()
}
function pause() {
  if (duel) {
    controls.clear()
    lobby.leave()
    return
  }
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
  controls.clear()
  play(listing ? 'confirm' : 'back')
  wire()
}
function tryMove(i: number) {
  const p = b.players[0]
  if (
    b.state !== 'fight' ||
    p.stun ||
    p.root ||
    p.meal ||
    p.silence ||
    p.cast ||
    p.move ||
    p.attackRest ||
    p.assist ||
    (p.ally && i === 4) ||
    b.hitstop
  )
    b.resetTraining()
  toggleList()
  const k = ['KeyU', 'KeyI', 'KeyY', 'KeyL', 'KeyO'][i]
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
  if (duel) {
    controls.clear()
    lobby.leave()
    return
  }
  if (scene === 'play') {
    pause()
    return
  }
  if (scene === 'home') return
  play('back')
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
  play('confirm')
  if (scene === 'home') {
    chooseMode(cursor)
    return
  }
  if (scene === 'result' || paused) {
    const i = paused ? cursor - 2 : cursor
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
  b.dummy = (b.dummy + 1) % 3
  play('select')
}
function reset() {
  voices.clear()
  controls.clear()
  b.resetTraining()
  play('confirm')
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => show('可使用浏览器的全屏快捷键'))
  else if (document.documentElement.requestFullscreen)
    document.documentElement.requestFullscreen().catch(() => show('请使用浏览器的全屏快捷键'))
  else show('请使用浏览器的全屏快捷键')
}
function mute() {
  sound.enabled = !sound.enabled
  voices.setEnabled(voiceEnabled && sound.enabled)
  if (sound.enabled) play('confirm')
  wire()
}
function enter() {
  play('confirm')
  chooseMode(cursor)
}
let promo = false
function events(e: KeyboardEvent) {
  if (promo || lobby.open) return
  if (e.altKey || e.metaKey || e.ctrlKey) return
  const k = e.code
  if (k === 'Tab') return
  if (k === 'Space' || k === 'Enter' || k.startsWith('Arrow') || k.startsWith('Numpad')) e.preventDefault()
  if (e.repeat) return
  unlock()
  if (k === 'KeyV') {
    voiceEnabled = !voiceEnabled
    voices.setEnabled(voiceEnabled && sound.enabled)
    show(voiceEnabled ? (sound.enabled ? '战斗语音已开启' : '请先打开总音量') : '战斗语音已关闭 · 保留字幕')
    return
  }
  if (k === 'Escape') {
    e.preventDefault()
    back()
    return
  }
  if (scene === 'play' && !paused && !manual && k === 'KeyC') {
    toggleList()
    return
  }
  if (listing) {
    const i = ['KeyU', 'KeyI', 'KeyY', 'KeyL', 'KeyO'].indexOf(k)
    if (i >= 0 && b.mode === 'training') tryMove(i)
    else if (k === 'Enter' || k === 'Space') toggleList()
    return
  }
  if (k === 'KeyH' || k === 'Slash') {
    toggleHelp()
    return
  }
  if (k === 'KeyF') {
    full()
    return
  }
  if (k === 'KeyP' && !manual && scene === 'play') {
    pause()
    return
  }
  if (scene === 'play' && !manual && !paused) {
    if (b.mode === 'training') {
      if (k === 'KeyT') return dummy()
      if (k === 'KeyR') return reset()
    }
    controls.set(k, true)
    return
  }
  const isGo = ['Enter', 'Space', 'NumpadEnter', 'KeyJ'].includes(k)
  if (manual) {
    if (isGo) toggleHelp()
    return
  }
  if (scene === 'teams') {
    teams.key(k)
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
  const dx = ['KeyA', 'ArrowLeft'].includes(k) ? -1 : ['KeyD', 'ArrowRight'].includes(k) ? 1 : 0
  const dy = ['KeyW', 'ArrowUp'].includes(k) ? -1 : ['KeyS', 'ArrowDown'].includes(k) ? 1 : 0
  if ((dx || dy) && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  if (scene === 'choose') {
    if (dx || dy) peek((select.id + 9 + 3 * dy + dx) % 9)
    const move = ['KeyU', 'KeyI', 'KeyY', 'KeyL', 'KeyO'].indexOf(k)
    if (move >= 0) inspectSkill(move, true)
    if (select.step && select.mode === 1) {
      const digit = ['4', '5', '3', '9', '6'].indexOf(k.replace(/^(Numpad|Digit)/, ''))
      if (digit >= 0) inspectSkill(digit, true)
    }
    if (select.mode !== 3) {
      if (k === 'KeyQ') stage(select.stage - 1)
      if (k === 'KeyE') stage(select.stage + 1)
      if (k === 'KeyR' && select.mode !== 1 && !duel) cycleLevel()
      if (k === 'Numpad1') confirmFighter()
    }
    return
  }
  if (dx || dy) {
    const n = paused ? pauseItems.length : scene === 'result' ? endItems.length : menus.length
    choose((cursor + dx + dy + n) % n)
  }
}
let mobileArena = false
function wire() {
  buttons()
  const playing = scene === 'play'
  mobileArena = layoutMobile(playing, playing && !manual && !listing && !paused, sound.enabled, !!duel)
  if (mobileArena) {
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
          : { teams: '组队对战', home: 'AGI 格斗', choose: '选择角色', play: '对战中', result: '比赛结果' }[
              scene
            ],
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
    if (b.mode === 'training')
      for (let i = 0; i < 5; i++)
        button('move' + i, '试招 ' + (b.players[0].data.specials[i]?.name || '召唤'), ...moveRect(i), () =>
          tryMove(i),
        )
    return
  }
  if (manual) {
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
        'mode' + i,
        name,
        450,
        rowY(i),
        380,
        63,
        () => {
          cursor = i
          enter()
        },
        () => choose(i),
      ),
    )
  } else if (scene === 'teams') {
    teams.wire(button)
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
      if (duel && !duel.me.ready) {
        const net = duel
        if (!net.link.side)
          button('team', '切换 1v1 和 2v2', 696, 570, 228, 46, () => {
            net.team(!net.me.team, net.me.mate)
            play('select')
            wire()
          })
        if (net.me.team)
          button('mate', '切换电脑队友', 696, 624, 228, 46, () => {
            const { mate, pick } = net.me
            let next = ((mate < 0 ? (pick + 1) % 9 : mate) + 1) % 9
            if (next === pick) next = (next + 1) % 9
            net.team(true, next)
            play('select')
          })
      }
      if (select.mode !== 1 && !duel) button('level', '切换 AI 难度', 706, 574, 204, 92, cycleLevel)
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
      button('demo', '演示召唤动作', 530, 575, 337, 73, confirmFighter)
      button('try', '进入训练场', 892, 575, 349, 73, () => {
        select.first = select.id
        select.mode = 2
        opponent = select.first === 8 ? 0 : 8
        returnToGallery = true
        play('confirm')
        start()
      })
    }
  } else if (scene === 'result') {
    endItems.forEach((name, i) =>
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
  } else {
    button('moves', '出招表', 558, 612, 164, 43, toggleList)
    button('pause', duel ? '离开房间' : '暂停', 616, 652, 48, 47, pause)
    button('help', '按键说明', 553, 652, 46, 47, toggleHelp)
    button('sound', sound.enabled ? '关闭音效' : '开启音效', 680, 652, 46, 47, mute)
    if (b.mode === 'training') {
      button('dummy', '切换陪练', 469, 132, 201, 44, dummy)
      button('reset', '重置训练', 675, 132, 117, 44, reset)
    }
    return
  }
  const x = scene === 'home' ? 24 : 982
  button('help', '按键说明', x, 19, 146, 44, toggleHelp)
  button('sound', sound.enabled ? '关闭音效' : '开启音效', 1145, 19, 46, 44, mute)
  button('full', '切换全屏', 1207, 19, 46, 44, full)
}
function draw() {
  c.save()
  if (scene === 'home') title(tick, cursor)
  else if (scene === 'teams') teams.draw(tick, hover)
  else if (scene === 'choose') {
    if (duel?.link.side && duel.other) select.stage = duel.other.stage
    drawSelect(select, tick, hover, duel)
    tool('back', 38, 19, hover === 'back')
  } else if (scene === 'play') {
    rect(0, 0, 1280, 720, ink)
    fight(b, select.stage, select.level, tick, duel?.link.side, duel?.remoteOffset)
    if (duel && b.state !== 'cutin') {
      const { route, ping, side } = duel.link
      const col = side ? '#ffac91' : '#72f5ff'
      box(508, 139, 264, 30, ink + 'bf', 4)
      txt(
        (side ? '2P' : '1P') + '  ·  ' + (route === 'direct' ? '直连' : '中继') + '  ·  ' + ping + ' ms',
        640,
        154,
        19,
        col,
        'center',
        246,
      )
      if (duel.waiting) {
        box(447, 269, 386, 66, ink + 'ea', 6)
        txt('等待对手同步…', 640, 302, 28, white, 'center')
      }
    }
    if (!mobileArena && b.state !== 'cutin') {
      box(558, 612, 164, 42, hover === 'moves' ? '#313979' : '#050620d9', 5)
      key('C', 577, 634, 32)
      txt('出招表', 623, 633, 23, white)
    }
    if (!mobileArena) {
      tool('pad', 553, 652, hover === 'help')
      tool(duel ? 'back' : 'pause', 617, 652, hover === 'pause')
      tool(sound.enabled ? 'volume' : 'mute', 680, 652, hover === 'sound')
    } else drawMobile(b, duel?.link.side)
    voices.draw(c)
    if (paused) options(cursor, true, tick)
  } else {
    victory(b, select.stage, tick)
    voices.draw(c)
    options(cursor, false, tick)
    if (duel && (duel.me.vote || duel.other?.vote)) {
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
  if (scene !== 'play') {
    tool('pad', scene === 'home' ? 24 : 982, 19, hover === 'help', 146, '按键说明')
    tool(sound.enabled ? 'volume' : 'mute', 1145, 19, hover === 'sound')
    tool('full', 1207, 19, hover === 'full')
  }
  if (listing) moveList(b, hover, duel?.link.side)
  if (manual) help(hover, duel?.link.side)
  if (toastTime > 0) {
    box(431, 12, 418, 39, ink)
    txt(toast, 640, 32, 21, white, 'center')
  }
  c.restore()
  if (!mobileArena) drawTall(tick, cursor)
}
function step() {
  tick++
  if (toastTime > 0) toastTime--
  if (duel && scene === 'play') {
    duel.step(() =>
      lobby.open || manual || listing ? [new Set<string>(), new Set<string>()] : controls.frame(),
    )
    return
  }
  if (manual || paused || listing) return
  if (scene === 'choose' && select.perform > 0) select.perform--
  if (scene === 'play') {
    b.step(controls.frame())
    if (b.state === 'end') {
      play('win')
      scene = 'result'
      cursor = 0
      controls.clear()
      wire()
    }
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
async function boot() {
  await Promise.all([
    ...Array.from(document.images, (img) => img.decode()),
    document.fonts.load('24px Pixel', 'AGI格斗'),
    document.fonts.load('16px Arcade'),
  ])
  document.querySelector('#loading')?.remove()
  window.addEventListener('keydown', events)
  window.addEventListener('keyup', (e) => controls.set(e.code, false))
  window.addEventListener('blur', () => {
    controls.clear()
    if (!duel && scene === 'play' && !paused && !manual && !listing) pause()
  })
  document.addEventListener('contextmenu', (e) => e.preventDefault())
  initMobile(() => controls.clear(), wire)
  controls.touch(unlock)
  initTall(wire)
  wire()
  if (!lobby.invite() && !location.hash.startsWith('#room=')) {
    promo = true
    showStarCard(() => {
      promo = false
      wire()
    })
  }
  window.addEventListener('hashchange', () => {
    if (!duel && scene === 'home') lobby.invite()
  })
  draw()
  requestAnimationFrame(animate)
}
boot()
