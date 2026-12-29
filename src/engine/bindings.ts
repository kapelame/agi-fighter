// Physical keys never go over the wire. Bindings translate to the same actions
// as the touch pad before input buffering, prediction or rollback.
export const defaults = {
  north: 'KeyW', left: 'KeyA', south: 'KeyS', right: 'KeyD',
  guard: 'Space', run: 'ShiftLeft',
  lp: 'KeyJ', hp: 'KeyK', up: 'KeyL', lk: 'KeyU', hk: 'KeyI', summon: 'KeyO',
  help: 'KeyH', moves: 'KeyC', mute: 'KeyV', full: 'KeyB', pause: 'KeyP',
  dummy: 'KeyT', reset: 'KeyR',
} as const
export type Binding = keyof typeof defaults
export type KeyMap = Record<Binding, string>
export const bindingIds = Object.keys(defaults) as Binding[]
export const strikeIds: Binding[] = ['lp', 'hp', 'lk', 'hk', 'up']
export const skillActions = ['a', 'b', 'c', 'd', 'summon']
export const pairs = [['lp', 'hp'], ['lk', 'hk'], ['lp', 'hk'], ['hp', 'lk']] as const
export function pairSlot(a: string, b: string) {
  return pairs.findIndex(([x, y]) => (a === x && b === y) || (a === y && b === x))
}
export function comboLabel(map: KeyMap, slot: number) {
  if (slot === 4) return keyLabel(map.summon)
  return pairs[slot].map((id) => keyLabel(map[id])).join('+')
}
export const skillCode = (slot: number) => 'Skill' + slot
export const padCodes = strikeIds.map((id) => defaults[id])
const preference = 'agi-fighter:keys:v1'
const specialKeys: Record<string, string> = {
  Space: '空格', ShiftLeft: 'Shift',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  NumpadDecimal: 'N.', NumpadAdd: 'N+', NumpadSubtract: 'N-', NumpadMultiply: 'N*', NumpadDivide: 'N/',
}
export function normalizeKey(code: string) {
  return code === 'ShiftRight' ? 'ShiftLeft' : code
}
export function keyLabel(code: string) {
  const k = normalizeKey(code)
  if (/^Key[A-Z]$|^Digit[0-9]$/.test(k)) return k.slice(-1)
  if (/^Numpad[0-9]$/.test(k)) return 'N' + k.slice(-1)
  return Object.hasOwn(specialKeys, k) ? specialKeys[k] : ''
}
function isValid(value: unknown): value is KeyMap {
  if (!value || typeof value !== 'object') return false
  if (Object.keys(value).length !== bindingIds.length) return false
  const used = new Set<string>()
  for (const id of bindingIds) {
    const code = (value as KeyMap)[id]
    if (typeof code !== 'string' || !keyLabel(code) || normalizeKey(code) !== code || used.has(code)) return false
    used.add(code)
  }
  return true
}
export function loadBindings(): KeyMap {
  try {
    const parsed = JSON.parse(localStorage.getItem(preference) || 'null')
    if (isValid(parsed)) return Object.fromEntries(bindingIds.map((id) => [id, parsed[id]])) as KeyMap
  } catch {
    // Storage can be blocked in private tabs and offline file viewers.
  }
  return { ...defaults }
}

// Edit a private draft. Swapping rather than unbinding always leaves both
// actions reachable, including when an attack takes a movement key.
export function rebind(draft: KeyMap, id: Binding, raw: string) {
  const code = normalizeKey(raw)
  if (!keyLabel(code)) return false
  const conflict = bindingIds.find((other) => other !== id && draft[other] === code)
  if (conflict) draft[conflict] = draft[id]
  draft[id] = code
  return conflict ?? true
}
export const keyMap: KeyMap = typeof window === 'undefined' ? { ...defaults } : loadBindings()
const lookup = new Map<string, Binding>()
export const actionCodes: string[] = []
export const actionLabels: string[] = []
export const skillLabels: string[] = []
export const labelFor = (id: Binding) => keyLabel(keyMap[id])
export const moveLabels = () => ['north', 'left', 'south', 'right'].map((id) => labelFor(id as Binding)).join('')
export const keyAction = (code: string) => lookup.get(normalizeKey(code))
function refresh() {
  lookup.clear()
  for (const id of bindingIds) lookup.set(keyMap[id], id)
  strikeIds.forEach((id, i) => {
    actionCodes[i] = keyMap[id]
    actionLabels[i] = labelFor(id)
    skillLabels[i] = comboLabel(keyMap, i)
  })
}
refresh()

export function saveBindings(draft: KeyMap) {
  if (!isValid(draft)) throw new Error('无效的键位设置')
  for (const id of bindingIds) keyMap[id] = draft[id]
  refresh()
  try {
    localStorage.setItem(preference, JSON.stringify(keyMap))
    return true
  } catch {
    return false
  }
}
