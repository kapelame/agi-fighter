const p1: Record<string, string> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'north',
  KeyS: 'south',
  Space: 'up',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  KeyQ: 'guard',
  KeyE: 'down',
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
  Comma: 'guard',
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
const axes = new Set(['left', 'right', 'north', 'south'])
const movement = new Set([...axes, 'up', 'down', 'guard', 'run'])
// Offsets normalized to the pad radius. Each cardinal and diagonal gets
// the same 45° sector. The center releases both axes without lifting.
export function stickCodes(x: number, y: number, running = false) {
  const radius = Math.hypot(x, y)
  if (radius < 0.2) return []
  const keys: string[] = []
  const edge = Math.SQRT2 - 1
  if (Math.abs(x) >= Math.abs(y) * edge) keys.push(x < 0 ? 'KeyA' : 'KeyD')
  if (Math.abs(y) >= Math.abs(x) * edge) keys.push(y < 0 ? 'KeyW' : 'KeyS')
  // Crossing the outer band engages run. Keep a wider release threshold
  // so a thumb resting near the boundary does not alternate walk and run.
  if (radius >= (running ? 0.68 : 0.84)) keys.push('ShiftLeft')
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
    // Either Shift is shared by both layouts. Sample run and its axes as
    // held state: old taps must not replay as a dash after a quick reversal.
    if (key === 'run') {
      this.pending = this.pending.map((edges) => edges.filter((p) => !axes.has(p.key)))
      return
    }
    if (axes.has(key) && this.held[0].has('run')) return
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
        if ((last.has(key) || key === 'run' || axes.has(key)) && !edges.some((p) => p.key === key))
          out.add(key)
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
    const root = document.getElementById('pad')!
    const field = root.querySelector<HTMLElement>('.field')!
    const stick = root.querySelector<HTMLElement>('.stick')!
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-code]'))
    const pressed = new Map<number, string>()
    let id: number | undefined
    let held: string[] = []
    let center = { x: 0, y: 0 }
    let travel = 1
    let degrees = 0
    let turned = false
    // In portrait lock the arena is turned clockwise. Work in the same
    // local coordinates as the arena, including when the finger leaves it.
    const read = (e: PointerEvent) =>
      turned ? { x: e.clientY, y: -e.clientX } : { x: e.clientX, y: e.clientY }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const p = read(e)
      const x = (p.x - center.x) / travel,
        y = (p.y - center.y) / travel
      const length = Math.hypot(x, y)
      const next = stickCodes(x, y, held.includes('ShiftLeft'))
      const source = 'touch' + id
      for (const key of held) if (!next.includes(key)) this.update(key, false, source, true)
      for (const key of next) if (!held.includes(key)) this.update(key, true, source)
      held = next
      const scale = travel / Math.max(1, length)
      if (length > 0.1) degrees = (Math.atan2(y, x) * 180) / Math.PI
      stick.style.setProperty('--sx', x * scale + 'px')
      stick.style.setProperty('--sy', y * scale + 'px')
      stick.style.setProperty('--angle', degrees + 'deg')
      stick.classList.toggle('moving', !!next.length)
      stick.classList.toggle('running', next.includes('ShiftLeft'))
    }
    function reset() {
      id = undefined
      held = []
      stick.removeAttribute('style')
      stick.classList.remove('moving', 'dragging', 'running')
    }
    field.onpointerdown = (e) => {
      if (id !== undefined || e.button !== 0) return
      e.preventDefault()
      unlock()
      id = e.pointerId
      turned = root.closest('.turned') !== null
      const box = stick.getBoundingClientRect()
      const x = box.left + box.width / 2,
        y = box.top + box.height / 2
      const origin = turned ? { x: y, y: -x } : { x, y }
      const p = read(e)
      travel = box.width * 0.34
      // Touching the visible ring is a directional tap. Elsewhere in
      // the left control area the first contact plants a floating base.
      const floating = Math.hypot(p.x - origin.x, p.y - origin.y) > box.width * 0.56
      center = floating ? p : origin
      stick.style.setProperty('--ox', center.x - origin.x + 'px')
      stick.style.setProperty('--oy', center.y - origin.y + 'px')
      stick.classList.add('dragging')
      field.setPointerCapture(id)
      move(e)
    }
    field.onpointermove = move
    field.onpointerup =
      field.onpointercancel =
      field.onlostpointercapture =
        (e) => {
          if (e.pointerId !== id) return
          const cancel = e.type !== 'pointerup' || held.includes('ShiftLeft')
          for (const key of held) this.update(key, false, 'touch' + id, cancel)
          reset()
        }
    for (const button of buttons) {
      const code = button.dataset.code!
      button.onpointerdown = (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        unlock()
        pressed.set(e.pointerId, code)
        button.setPointerCapture(e.pointerId)
        button.classList.add('pressed')
        this.update(code, true, 'touch' + e.pointerId)
      }
      button.onpointerup =
        button.onpointercancel =
        button.onlostpointercapture =
          (e) => {
            if (!pressed.delete(e.pointerId)) return
            this.update(code, false, 'touch' + e.pointerId, e.type !== 'pointerup')
            if (!Array.from(pressed.values()).includes(code)) button.classList.remove('pressed')
          }
    }
    this.resetPad = () => {
      reset()
      pressed.clear()
      for (const button of buttons) button.classList.remove('pressed')
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear()
    })
    window.addEventListener('pagehide', () => this.clear())
    window.addEventListener('orientationchange', () => this.clear())
  }
}
