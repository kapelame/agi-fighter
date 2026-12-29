import {
  defaults, keyLabel, keyMap, rebind, saveBindings, comboLabel,
  type Binding, type KeyMap,
} from '../engine/bindings'

const labels: Record<Binding, string> = {
  north: '向上', south: '向下', left: '向左', right: '向右', guard: '防御', run: '快跑',
  lp: '轻拳', hp: '重拳', lk: '轻脚', hk: '重脚', up: '跳跃', summon: '召唤',
  moves: '出招表', help: '按键说明', mute: '音效', full: '全屏', pause: '暂停 / 离房',
  dummy: '切换陪练', reset: '重置训练',
}
const tabs = ['战斗按键', '系统快捷键']
const groups: [string, Binding[]][][] = [
  [
    ['移动与防御', ['run', 'north', 'guard', 'left', 'south', 'right']],
    ['拳脚、跳跃与召唤', ['lk', 'hk', 'summon', 'lp', 'hp', 'up']],
  ],
  [['通用', ['help', 'moves', 'pause', 'mute', 'full']], ['训练场', ['dummy', 'reset']]],
]
const tips = [
  '点选动作后按新键。重复键会互换，双键技能跟随拳脚键更新。',
  '菜单方向、确认和返回键保持不变。联机时暂停键用于离房。',
]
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
    <nav aria-label="键位分类">${tabs.map((tab, i) => '<button type="button" data-tab="' + i + '">' + tab + '</button>').join('')}</nav>
    <section class="keys-content"></section>
    <div class="key-message" role="status" aria-live="polite"></div>
    <footer><button id="keys-default">恢复默认</button><button id="keys-cancel">取消</button>
    <button id="keys-save">保存</button></footer>`
  document.body.append(modal)
  const content = modal.querySelector<HTMLElement>('.keys-content')!
  const info = modal.querySelector<HTMLElement>('.key-message')!
  const save = modal.querySelector<HTMLButtonElement>('#keys-save')!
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
    modal.dataset.page = String(tab)
    for (const b of modal.querySelectorAll<HTMLButtonElement>('[data-tab]'))
      b.setAttribute('aria-pressed', String(b.dataset.tab === String(tab)))
    const fields = groups[tab].map(([title, keys]) =>
      '<div class="keys-group"><h3>' + title + '</h3><div class="keys-grid">' +
      keys.map((id) =>
        '<button type="button" data-bind="' + id + '"' +
        (draft[id] === defaults[id] ? '' : ' class="changed"') + '><kbd>' + name(id) +
        '</kbd><span>' + labels[id] + '</span></button>').join('') + '</div></div>',
    ).join('')
    const preview = tab === 1
      ? '<div class="keys-note">按 Esc 返回上一级　·　选人时用 Q / E 切换舞台</div>'
      : '<div class="keys-preview">' + ['必杀一', '必杀二', '模型技一', '模型技二', '单键召唤'].map((text, i) =>
        '<div><b>' + comboLabel(draft, i) + '</b>' + text + '</div>').join('') + '</div>'
    content.innerHTML = '<div class="key-groups">' + fields + '</div>' + preview
    message(text ?? (online ? '联机对局仍在进行。' : '') + tips[tab], !!text)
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
    } else if (button.dataset.tab !== undefined) {
      tab = Number(button.dataset.tab)
      render()
    } else if (button.id === 'keys-default') {
      draft = { ...defaults }
      render('已恢复全部默认键位，点「保存」生效。')
    } else if (button.id === 'keys-save') {
      const persisted = saveBindings(draft)
      close(persisted ? '键位已保存' : '本次生效，浏览器无法保存')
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
    if (!waiting) return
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
      draft = { ...keyMap }
      online = isOnline
      tab = 0
      render()
      modal.showModal()
      modal.querySelector<HTMLButtonElement>('[data-tab="0"]')!.focus({ preventScroll: true })
    },
  }
}
