const p1: Record<string, string> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'north',
  KeyS: 'south',
  Space: 'up',
  ShiftLeft: 'down',
  KeyJ: 'lp',
  KeyK: 'hp',
  KeyN: 'lk',
  KeyM: 'hk',
  KeyU: 'a',
  KeyI: 'b',
  KeyY: 'c',
  KeyL: 'd',
  KeyO: 'summon',
}
const p2: Record<string, string> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'north',
  ArrowDown: 'south',
  NumpadDecimal: 'down',
  Period: 'down',
}
for (const [k, v] of Object.entries({
  0: 'up',
  1: 'lp',
  2: 'hp',
  7: 'lk',
  8: 'hk',
  4: 'a',
  5: 'b',
  3: 'c',
  9: 'd',
  6: 'summon',
})) {
  p2['Digit' + k] = p2['Numpad' + k] = v
}
const movement = new Set(['left', 'right', 'up', 'down', 'north', 'south'])
const directions = [
  ['KeyA', '←'],
  ['KeyD', '→'],
  ['KeyW', '↑'],
  ['KeyS', '↓'],
]

// Offsets normalized to the pad radius. Each cardinal and diagonal gets
// the same 45° sector. The center releases both axes without lifting.
export function stickCodes(x: number, y: number) {
  if (Math.hypot(x, y) < 0.2 || Math.max(Math.abs(x), Math.abs(y)) > 1) return []
  const keys: string[] = []
  const edge = Math.SQRT2 - 1
  if (Math.abs(x) >= Math.abs(y) * edge) keys.push(x < 0 ? 'KeyA' : 'KeyD')
  if (Math.abs(y) >= Math.abs(x) * edge) keys.push(y < 0 ? 'KeyW' : 'KeyS')
  return keys
}

type Press = { key: string; source: string }

// Sample physical controls independently. A keyboard key, an alias on the
// numeric row and fingers on a button can all hold one logical action.
export class Controls {
  private held = [new Map<string, Set<string>>(), new Map<string, Set<string>>()]
  private issued = [new Set<string>(), new Set<string>()]
  private pending: Press[][] = [[], []]
  private resetPad?: () => void
  set(code: string, on: boolean) {
    this.update(code, on, code)
  }
  private update(code: string, on: boolean, source: string, cancel = false) {
    const seat = p1[code] ? 0 : 1
    const key = (seat ? p2 : p1)[code]
    if (!key) return
    const held = this.held[seat]
    const owners = held.get(key) ?? new Set<string>()
    if (!on) {
      if (!owners.delete(source)) return
      if (!owners.size) {
        held.delete(key)
        if (cancel)
          this.pending[seat] = this.pending[seat].filter((p) => p.key !== key || p.source !== source)
      }
      return
    }
    const initial = owners.size === 0
    owners.add(source)
    held.set(key, owners)
    if (!initial) return
    const edges = this.pending[seat]
    // Queue two taps per action at most, including double taps for dashes.
    if (edges.filter((p) => p.key === key).length < 2) edges.push({ key, source })
    // Mashing attack buttons during a stall must never evict held movement.
    if (edges.length > 6 && edges.filter((p) => !movement.has(p.key)).length > 6) {
      edges.splice(
        edges.findIndex((p) => !movement.has(p.key)),
        1,
      )
    }
  }
  clear() {
    this.held.forEach((keys) => keys.clear())
    this.issued.forEach((keys) => keys.clear())
    this.pending.forEach((keys) => (keys.length = 0))
    this.resetPad?.()
  }
  frame(): [Set<string>, Set<string>] {
    const keys: [Set<string>, Set<string>] = [new Set(), new Set()]
    for (const [seat, held] of this.held.entries()) {
      const last = this.issued[seat],
        out = keys[seat],
        edges = this.pending[seat]
      for (const key of held.keys()) {
        if (last.has(key) && !edges.some((p) => p.key === key)) out.add(key)
      }
      // A repeat press must follow a release sample. Walking both axes,
      // jumping and striking are simultaneous; attacks preserve their order.
      let attack = false
      this.pending[seat] = edges.filter(({ key }) => {
        if (!movement.has(key)) {
          if (attack) return true
          attack = true
        }
        if (last.has(key) || out.has(key)) return true
        out.add(key)
        return false
      })
      this.issued[seat] = new Set(out)
    }
    return keys
  }
  touch(unlock: () => void) {
    const root = document.querySelector<HTMLElement>('#pad')!
    const stick = document.createElement('div')
    stick.className = 'stick'
    stick.setAttribute('role', 'group')
    stick.setAttribute('aria-label', '拖动摇杆，八向移动')
    const actions = document.createElement('div')
    actions.className = 'actions'
    root.replaceChildren(stick, actions)
    const buttons = new Map<string, HTMLButtonElement>()
    const active = new Map<number, string[]>()
    const keyButton = (parent: HTMLElement, code: string, label: string, group: string) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.tabIndex = -1
      btn.dataset.code = code
      btn.className = group
      btn.textContent = label
      parent.append(btn)
      buttons.set(code, btn)
      return btn
    }
    for (const [code, label] of directions) keyButton(stick, code, label, p1[code])
    stick.append(document.createElement('i'))
    const light = (code: string) => {
      buttons.get(code)!.classList.toggle(
        'pressed',
        Array.from(active.values()).some((keys) => keys.includes(code)),
      )
    }
    const paintStick = () => {
      const down = (code: string) => Number(buttons.get(code)!.classList.contains('pressed'))
      stick.style.setProperty('--sx', String(down('KeyD') - down('KeyA')))
      stick.style.setProperty('--sy', String(down('KeyS') - down('KeyW')))
    }
    const bind = (target: HTMLElement, code?: string) => {
      const steer = (e: PointerEvent, release = false, cancel = false) => {
        const previous = active.get(e.pointerId)
        if (!previous) return
        const pointer = 'touch' + e.pointerId
        let current: string[] = []
        if (!release) {
          const r = target.getBoundingClientRect()
          const x = ((e.clientX - r.left) * 2) / r.width - 1,
            y = ((e.clientY - r.top) * 2) / r.height - 1
          current = code ? (Math.abs(x) <= 1 && Math.abs(y) <= 1 ? [code] : []) : stickCodes(x, y)
          if (current.length === previous.length && current.every((v, i) => v === previous[i])) return
        }
        if (release) active.delete(e.pointerId)
        else active.set(e.pointerId, current)
        // Drag and cancellation discard only unsampled input from this
        // finger. A real tap released between frames still gets one tick.
        for (const key of previous)
          if (!current.includes(key)) {
            this.update(key, false, pointer, cancel || !release)
            light(key)
          }
        for (const key of current)
          if (!previous.includes(key)) {
            this.update(key, true, pointer)
            light(key)
          }
        if (!code) paintStick()
      }
      target.onpointerdown = (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        unlock()
        active.set(e.pointerId, [])
        target.setPointerCapture(e.pointerId)
        steer(e)
      }
      target.onpointermove = (e) => steer(e)
      target.onpointerup = (e) => steer(e, true)
      target.onpointercancel = target.onlostpointercapture = (e) => steer(e, true, true)
    }
    bind(stick)
    for (const [code, label, group] of [
      ['KeyU', '必杀1', 'skill'],
      ['KeyI', '必杀2', 'skill'],
      ['KeyY', '模型1', 'model'],
      ['KeyL', '模型2', 'model'],
      ['KeyJ', '轻拳', 'strike'],
      ['KeyK', '重拳', 'strike'],
      ['KeyN', '轻脚', 'strike'],
      ['KeyM', '重脚', 'strike'],
      ['ShiftLeft', '下蹲', 'crouch'],
      ['Space', '跳跃', 'jump'],
      ['KeyO', '召唤', 'summon'],
    ])
      bind(keyButton(actions, code, label, group), code)
    this.resetPad = () => {
      active.clear()
      buttons.forEach((btn) => btn.classList.remove('pressed'))
      paintStick()
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear()
    })
    window.addEventListener('pagehide', () => this.clear())
  }
}
