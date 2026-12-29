import { defaults, keyAction, pairSlot, skillActions, skillCode } from './bindings'

type WireActions = (
  press: (code: string, on: boolean, source: string, cancel?: boolean) => void,
  unlock: () => void,
) => () => void

const p1: Record<string, string> = {
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'north',
  KeyS: 'south',
  Space: 'guard',
  KeyL: 'up',
  KeyO: 'summon',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  KeyJ: 'lp',
  KeyK: 'hp',
  KeyU: 'lk',
  KeyI: 'hk',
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
  6: 'summon',
  7: 'lk',
  8: 'hk',
})) {
  p2['Digit' + k] = p2['Numpad' + k] = v
}
skillActions.forEach((action, i) => {
  p1[skillCode(i)] = action
})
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

const attacks = new Set(['lp', 'hp', 'lk', 'hk'])
type Press = { key: string; source: string }
type Strike = Press & { binding: string; age: number }

// Sample physical controls independently. A keyboard key, an alias on the
// numeric row and fingers on a button can all hold one logical action.
export class Controls {
  private held = [new Map<string, Set<string>>(), new Map<string, Set<string>>()]
  private issued = [new Set<string>(), new Set<string>()]
  private pending: Press[][] = [[], []]
  private resetPad?: () => void
  private pressed = new Map<string, string>()
  private strikes: (Strike | undefined)[] = []
  private pairs = new Map<string, { first: string; second: string; code: string }>()
  private preview?: { source: string; key: string; time: number }
  // Resolve the physical key before trying alternate keyboard aliases.
  // The touch pad bypasses this translation and keeps its own layout.
  private resolve(code: string) {
    const id = keyAction(code)
    if (id) return defaults[id]
    return p2[code] || /^Skill[0-4]$/.test(code) ? code : ''
  }
  shortcut(code: string) {
    const binding = this.resolve(code)
    const key = p1[binding] ?? p2[binding]
    if (key === 'summon') return 4
    if (!attacks.has(key)) return -1
    const first = this.preview
    const time = performance.now()
    const slot = first && time - first.time <= 70 ? pairSlot(first.key, key) : -1
    this.preview = slot >= 0 ? undefined : { source: code, key, time }
    return slot
  }
  private single(seat: number) {
    const first = this.strikes[seat]
    if (!first) return
    this.strikes[seat] = undefined
    this.update(first.binding, true, first.source)
  }
  set(code: string, on: boolean) {
    if (!on) {
      if (this.preview?.source === code) this.preview = undefined
      const binding = this.pressed.get(code)
      if (!binding) return
      this.pressed.delete(code)
      const pair = this.pairs.get(code)
      if (pair) {
        // Either release ends the skill. The other held key stays consumed
        // until lifted, even when the move was blocked or interrupted.
        this.update(pair.code, false, pair.first)
        this.pairs.delete(pair.first)
        this.pairs.delete(pair.second)
        return
      }
      const key = p1[binding] ?? p2[binding]
      for (const seat of [0, 1])
        if (this.strikes[seat]?.source === code || axes.has(key)) this.single(seat)
      this.update(binding, false, code)
      return
    }
    if (this.pressed.has(code)) return
    const binding = this.resolve(code)
    const seat = p1[binding] ? 0 : 1
    const key = p1[binding] ?? p2[binding]
    if (!key) return
    this.pressed.set(code, binding)
    if (attacks.has(key)) {
      const first = this.strikes[seat]
      const slot = first ? pairSlot(first.key, key) : -1
      if (first && slot >= 0) {
        this.strikes[seat] = undefined
        const pair = { first: first.source, second: code, code: skillCode(slot) }
        this.pairs.set(first.source, pair)
        this.pairs.set(code, pair)
        this.update(pair.code, true, first.source)
        return
      }
      this.single(seat)
      this.strikes[seat] = { binding, key, source: code, age: 0 }
      return
    }
    this.update(binding, true, code)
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
    this.strikes.length = 0
    this.pairs.clear()
    this.preview = undefined
    this.pressed.clear()
    this.held.forEach((keys) => keys.clear())
    this.issued.forEach((keys) => keys.clear())
    this.pending.forEach((keys) => (keys.length = 0))
    this.resetPad?.()
  }
  frame(): [Set<string>, Set<string>] {
    const wasSummoning = this.issued.some((s) => s.has('summon'))
    // Allow a second strike to arrive up to two samples later. A quick
    // tap dispatches on keyup. Movement, jump, guard and summon never wait.
    for (const [seat, first] of this.strikes.entries()) {
      if (!first) continue
      const held = this.held[seat]
      if (++first.age >= 3 || held.has('up') || held.has('guard') || held.has('down')) this.single(seat)
    }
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
    // A simultaneous jump cannot preempt a summon. Holding O does not
    // disable a later, independent jump.
    if (keys.some((s) => s.has('summon')) && !wasSummoning) {
      for (const [seat, out] of keys.entries()) {
        if (!out.delete('up')) continue
        this.held[seat].delete('up')
        this.issued[seat].delete('up')
        this.pending[seat] = this.pending[seat].filter((edge) => edge.key !== 'up')
      }
    }
    // Resolve stance after sampling both layouts. A single held guard can
    // switch height without a release edge or a new perfect-guard window.
    if (keys.some((s) => s.has('guard')) && keys.some((s) => s.has('south'))) {
      for (const s of keys) {
        s.delete('south')
        if (s.delete('guard')) s.add('down')
      }
    }
    return keys
  }
  touch(unlock: () => void, wireActions: WireActions) {
    const root = document.getElementById('pad')!
    const field = root.querySelector<HTMLElement>('.field')!
    const stick = root.querySelector<HTMLElement>('.stick')!
    const clearActions = wireActions(this.update.bind(this), unlock)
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
    this.resetPad = () => {
      reset()
      clearActions()
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear()
    })
    window.addEventListener('pagehide', () => this.clear())
    window.addEventListener('orientationchange', () => this.clear())
  }
}
