import {
  activeMode, defaultsFor, modes, modeNames, draftProfiles, saveProfiles, keyLabel, rebind, comboLabel,
  type ControlMode, type Profiles,
  type Binding, type KeyMap,
} from '../engine/bindings'

const labels: Record<Binding, string> = {
  north: '向上', south: '向下', left: '向左', right: '向右', guard: '防御', run: '快跑',
  lp: '轻拳', hp: '重拳', lk: '轻脚', hk: '重脚', up: '跳跃', summon: '召唤技',
  a: '必杀一', b: '必杀二', c: '模型技一', d: '模型技二', down: '蹲防',
  moves: '出招表', help: '按键说明', mute: '音效', full: '全屏', pause: '暂停 / 离房',
  dummy: '切换陪练', reset: '重置训练',
}
const tabs = ['战斗按键', '系统快捷键']
const groups: [string, Binding[]][][] = [
  [
    ['移动与防御', ['run', 'north', 'guard', 'left', 'south', 'right']],
    ['拳脚、跳跃与召唤技', ['lk', 'hk', 'summon', 'lp', 'hp', 'up']],
  ],
  [['通用', ['help', 'moves', 'pause', 'mute', 'full']], ['训练场', ['dummy', 'reset']]],
]
const direct: Binding[] = ['a', 'b', 'c', 'd', 'down']
const modeCaptions = { simple: '单键出招', combo: '双键同按', arcade: '方向搓招' }
const modeIcons = {
  simple: '<path d="M3 5h18v15H3z" fill="#080d28"/><path d="M3 3h18v13H3z"/><path fill="#172046" d="M8 9h3V6h2v3h3v2h-3v3h-2v-3H8z"/>',
  combo: '<path d="M0 8h10v10H0zm14-3h10v10H14z"/><path fill="#090f2d" d="M0 16h10v3H0zm14-3h10v3H14z"/><path fill="#fff" d="M2 10h4v2H2zm14-3h4v2h-4z"/>',
  arcade: '<path d="M6 1h6v2h2v6h-2v2h-2v5H8v-5H6V9H4V3h2zm10 12h4v3h-4zM3 16h18v2h2v4H1v-4h2z"/><path fill="#fff" d="M6 4h4v2H6z"/><path fill="#11183e" d="M4 19h16v1H4z"/>',
}
function modeTip(mode: ControlMode, map: KeyMap) {
  if (mode === 'simple') return '每招一个键。点选下方任意动作可改键，重复键会互换。'
  if (mode === 'combo') return '同时按两个拳脚键出招。点选动作可改键，组合会自动更新。'
  const [s, d, j] = [map.south, map.right, map.lp].map(keyLabel)
  return '对手在右侧时按 ' + s + ' → ' + s + '+' + d + ' → ' + d + '+' + j + '，换边后左右对调。'
}
const keyboard = '<svg viewBox="0 0 36 24" width="42" aria-hidden="true" fill="currentColor">' +
  '<path fill-rule="evenodd" d="M0 3h3V0h30v3h3v18h-3v3H3v-3H0zM3 3v18h30V3z"/>' +
  '<path d="M6 6h3v3H6zm5 0h3v3h-3zm5 0h3v3h-3zm5 0h3v3h-3zm5 0h4v3h-4zM6 11h4v3H6zm6 0h3v3h-3zm5 0h3v3h-3zm5 0h3v3h-3zm5 0h3v3h-3zM10 16h16v2H10z"/></svg>'

export function keySettings(done: (notice?: string) => void) {
  const modal = document.createElement('dialog')
  modal.id = 'key-config'
  modal.setAttribute('aria-labelledby', 'key-heading')
  modal.innerHTML = `
    <header>${keyboard}<h2 id="key-heading">键位设置</h2><small>KEY CONFIG</small>
    <button type="button" id="keys-close" aria-label="关闭键位设置">×</button></header>
    <div class="mode-picker" role="group" aria-label="操作模式">${modes.map((id) =>
      '<button type="button" data-mode="' + id + '"><svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">' +
      modeIcons[id] + '</svg><span>' + modeNames[id] + '<em>' + modeCaptions[id] + '</em></span></button>').join('')}</div>
    <nav aria-label="键位分类">${tabs.map((tab, i) => '<button type="button" data-tab="' + i + '">' + tab + '</button>').join('')}</nav>
    <section class="keys-content"></section>
    <div class="key-message" role="status" aria-live="polite"></div>
    <footer><button id="keys-default">本模式恢复默认</button><button id="keys-cancel">取消</button>
    <button id="keys-save">保存</button></footer>`
  document.body.append(modal)
  const content = modal.querySelector<HTMLElement>('.keys-content')!
  const info = modal.querySelector<HTMLElement>('.key-message')!
  const save = modal.querySelector<HTMLButtonElement>('#keys-save')!
  let edits: Profiles
  let mode: ControlMode
  let draft: KeyMap
  let waiting: Binding | undefined
  let tab = 0
  let online = false
  const name = (id: Binding) => keyLabel(draft[id])
  function message(value: string, highlight = false) {
    info.classList.toggle('highlight', highlight)
    info.textContent = value
  }
  function render(text?: string) {
    waiting = undefined
    save.disabled = false
    draft = edits[mode]
    modal.dataset.page = String(tab)
    for (const b of modal.querySelectorAll<HTMLButtonElement>('[data-mode]'))
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
    for (const b of modal.querySelectorAll<HTMLButtonElement>('[data-tab]'))
      b.setAttribute('aria-pressed', String(b.dataset.tab === String(tab)))
    const base = defaultsFor(mode)
    const field = (id: Binding) => '<button type="button" data-bind="' + id + '"' +
      (draft[id] === base[id] ? '' : ' class="changed"') + '><kbd>' + name(id) +
      '</kbd><span>' + labels[id] + '</span></button>'
    const fields = groups[tab].map(([title, keys]) =>
      '<div class="keys-group"><h3>' + title + '</h3><div class="keys-grid">' +
      keys.map(field).join('') + '</div></div>',
    ).join('')
    const preview = tab === 1
      ? '<div class="keys-note">按 Esc 返回上一级　·　选人时用 Q / E 切换舞台</div>'
      : mode === 'simple' ? '<div class="keys-grid direct">' + direct.map(field).join('') + '</div>'
      : '<div class="keys-preview">' + ['必杀一', '必杀二', '模型技一', '模型技二', '单键召唤技'].map((text, i) =>
        '<div><b>' + comboLabel(draft, i, mode) + '</b>' + text + '</div>').join('') + '</div>'
    content.innerHTML = '<div class="key-groups">' + fields + '</div>' + preview
    const hint = tab ? '系统键也按模式保存。菜单方向、确认和返回键保持不变。' : modeTip(mode, draft)
    message(text ?? (online ? '联机仍在进行。' : '') + hint, !!text)
  }
  function close(notice?: string) {
    waiting = undefined
    // Some browsers keep focus on the hidden Save button until the next
    // paint. Release it now so that an immediate game key still arrives.
    if (document.activeElement instanceof HTMLElement && modal.contains(document.activeElement))
      document.activeElement.blur()
    modal.close()
    done(notice)
  }
  modal.addEventListener('cancel', (e) => {
    e.preventDefault()
    if (waiting) render()
    else close()
  })
  modal.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>('button')
    if (!button) return
    const id = button.dataset.bind as Binding | undefined
    if (id) {
      if (waiting === id) { render(); return }
      modal.querySelector('.listening')?.classList.remove('listening')
      waiting = id
      save.disabled = true
      button.classList.add('listening')
      message('请按下「' + labels[id] + '」的新键　·　Esc 取消录入', true)
    } else if (button.dataset.mode) {
      mode = button.dataset.mode as ControlMode
      tab = 0
      render()
    } else if (button.dataset.tab !== undefined) {
      tab = Number(button.dataset.tab)
      render()
    } else if (button.id === 'keys-default') {
      edits[mode] = defaultsFor(mode)
      render('已恢复「' + modeNames[mode] + '」默认键位，点「保存」生效。')
    } else if (button.id === 'keys-save') {
      const persisted = saveProfiles(edits, mode)
      close(persisted ? modeNames[mode] + ' · 键位已保存' : '本次生效，浏览器无法保存')
    } else close()
  })
  modal.addEventListener('keydown', (e) => {
    if (!modal.open) return
    // The dialog owns its keyboard events, even if a captured key would
    // normally confirm a fighter, open the move list or leave a room.
    e.stopPropagation()
    if (e.code === 'Escape') {
      e.preventDefault()
      if (!e.repeat) {
        if (waiting) {
          const id = waiting
          render()
          content.querySelector<HTMLButtonElement>('[data-bind="' + id + '"]')?.focus()
        }
        else close()
      }
      return
    }
    if (!waiting) {
      if (e.target instanceof HTMLButtonElement && e.target.dataset.mode &&
        (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault()
        const next = (modes.indexOf(mode) + (e.code === 'ArrowLeft' ? -1 : 1) + modes.length) % modes.length
        const button = modal.querySelector<HTMLButtonElement>('[data-mode="' + modes[next] + '"]')!
        button.focus()
        button.click()
      }
      return
    }
    if (e.code === 'Tab') { render(); return }
    e.preventDefault()
    if (e.repeat) return
    const id = waiting
    const swapped = !e.altKey && !e.metaKey && !e.ctrlKey && rebind(draft, id, e.code)
    if (!swapped) {
      message('请选择字母、数字、方向键、标点、空格或 Shift。按 Esc 取消。', true)
      return
    }
    render(swapped === true ? labels[id] + ' 已改为 ' + name(id) :
      '已互换　' + labels[id] + ' ' + name(id) + '　↔　' + labels[swapped] + ' ' + name(swapped))
    content.querySelector<HTMLButtonElement>('[data-bind="' + id + '"]')?.focus({ preventScroll: true })
  })
  return {
    get open() { return modal.open },
    show(isOnline: boolean) {
      edits = draftProfiles()
      mode = activeMode
      online = isOnline
      tab = 0
      render()
      modal.showModal()
      modal.querySelector<HTMLButtonElement>('[data-mode="' + mode + '"]')!.focus({ preventScroll: true })
    },
  }
}
