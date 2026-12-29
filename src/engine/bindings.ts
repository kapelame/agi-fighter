// Physical keys never go over the wire. Bindings translate to the same actions
// as the touch pad before input buffering, prediction or rollback.
export const defaults = {
  north: 'KeyW', left: 'KeyA', south: 'KeyS', right: 'KeyD',
  guard: 'Space', run: 'ShiftLeft',
  lp: 'KeyJ', hp: 'KeyK', up: 'KeyL', lk: 'KeyU', hk: 'KeyI', summon: 'KeyO',
  help: 'KeyH', moves: 'KeyC', mute: 'KeyV', full: 'KeyB', pause: 'KeyP',
  dummy: 'KeyT', reset: 'KeyR',
} as const
export const modeNames = { simple: '简单模式', combo: '组合模式', arcade: '街机模式' } as const
export type ControlMode = keyof typeof modeNames
export const modes = Object.keys(modeNames) as ControlMode[]
const simpleDefaults = {
  ...defaults, guard: 'KeyQ', down: 'KeyE', up: 'Space', lk: 'KeyN', hk: 'KeyM',
  a: 'KeyU', b: 'KeyI', c: 'KeyY', d: 'KeyL',
}
type Common = keyof typeof defaults
export type Binding = keyof typeof simpleDefaults
export type KeyMap = Record<Common, string> & Partial<Record<Exclude<Binding, Common>, string>>
export const bindingIds = Object.keys(defaults) as Common[]
const simpleIds = Object.keys(simpleDefaults) as Binding[]
const idsFor = (mode: ControlMode) => mode === 'simple' ? simpleIds : bindingIds
export const defaultsFor = (mode: ControlMode): KeyMap => ({ ...(mode === 'simple' ? simpleDefaults : defaults) })
export const strikeIds = ['lp', 'hp', 'lk', 'hk', 'up'] as const
export const skillActions = ['a', 'b', 'c', 'd', 'summon'] as const
export const pairs = [['lp', 'hp'], ['lk', 'hk'], ['lp', 'hk'], ['hp', 'lk']] as const
export function pairSlot(a: string, b: string) {
  return pairs.findIndex(([x, y]) => (a === x && b === y) || (a === y && b === x))
}
export function comboLabel(map: KeyMap, slot: number, mode = activeMode, facing = 1) {
  if (slot === 4) return keyLabel(map.summon)
  if (mode === 'simple') return keyLabel(map[skillActions[slot]])
  if (mode === 'arcade') {
    const right = (slot < 2) === (facing > 0)
    return (right ? '↓↘→+' : '↓↙←+') + keyLabel(map[strikeIds[slot]])
  }
  return pairs[slot].map((id) => keyLabel(map[id])).join('+')
}
export const skillCode = (slot: number) => 'Skill' + slot
// Keep v15's bindings intact as the combo profile. Modes never share a draft.
const preference = (mode: ControlMode) => 'agi-fighter:keys:' + (mode === 'combo' ? 'v1' : mode)
const lastMode = 'agi-fighter:keys:mode'
export function loadMode(touch = typeof matchMedia === 'function' &&
  matchMedia('(pointer:coarse),(max-width:740px)').matches): ControlMode {
  try {
    const value = localStorage.getItem(lastMode)
    if (value && Object.hasOwn(modeNames, value)) return value as ControlMode
  } catch { /* Private tabs can still use the device defaults. */ }
  return touch ? 'simple' : 'combo'
}
export let activeMode = loadMode()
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
export function keyLabel(code = '') {
  const k = normalizeKey(code)
  if (/^Key[A-Z]$|^Digit[0-9]$/.test(k)) return k.slice(-1)
  if (/^Numpad[0-9]$/.test(k)) return 'N' + k.slice(-1)
  return Object.hasOwn(specialKeys, k) ? specialKeys[k] : ''
}
function isValid(value: unknown, mode: ControlMode): value is KeyMap {
  if (!value || typeof value !== 'object') return false
  const ids = idsFor(mode)
  if (Object.keys(value).length !== ids.length) return false
  const used = new Set<string>()
  for (const id of ids) {
    const code = (value as KeyMap)[id]
    if (typeof code !== 'string' || !keyLabel(code) || normalizeKey(code) !== code || used.has(code)) return false
    used.add(code)
  }
  return true
}
export function loadBindings(mode = activeMode): KeyMap {
  try {
    const parsed = JSON.parse(localStorage.getItem(preference(mode)) || 'null')
    if (isValid(parsed, mode)) return parsed
  } catch {
    // Storage can be blocked in private tabs and offline file viewers.
  }
  return defaultsFor(mode)
}

// Edit a private draft. Swapping rather than unbinding always leaves both
// actions reachable, including when an attack takes a movement key.
export function rebind(draft: KeyMap, id: Binding, raw: string) {
  const code = normalizeKey(raw)
  if (!keyLabel(code) || !Object.hasOwn(draft, id)) return false
  const conflict = simpleIds.find((other) => other !== id && draft[other] === code)
  if (conflict) draft[conflict] = draft[id]!
  draft[id] = code
  return conflict ?? true
}
export type Profiles = Record<ControlMode, KeyMap>
const profiles: Profiles = {
  simple: loadBindings('simple'), combo: loadBindings('combo'), arcade: loadBindings('arcade'),
}
export function draftProfiles(): Profiles {
  return { simple: { ...profiles.simple }, combo: { ...profiles.combo }, arcade: { ...profiles.arcade } }
}
export let keyMap = profiles[activeMode]
const lookup = new Map<string, Binding>()
export const actionCodes: string[] = []
export const actionLabels: string[] = []
export const skillLabels: string[] = []
export const labelFor = (id: Binding) => keyLabel(keyMap[id])
export const moveLabels = () => ['north', 'left', 'south', 'right'].map((id) => labelFor(id as Binding)).join('')
export const keyAction = (code: string) => lookup.get(normalizeKey(code))
function refresh() {
  lookup.clear()
  for (const id of idsFor(activeMode)) lookup.set(keyMap[id]!, id)
  strikeIds.forEach((id, i) => {
    actionCodes[i] = keyMap[id]
    actionLabels[i] = labelFor(id)
    skillLabels[i] = comboLabel(keyMap, i)
  })
}
refresh()

export function saveProfiles(drafts: Profiles, mode: ControlMode) {
  if (!Object.hasOwn(modeNames, mode) || modes.some((id) => !isValid(drafts[id], id)))
    throw new Error('无效的键位设置')
  const changed = modes.filter((id) =>
    id !== mode && idsFor(id).some((key) => drafts[id][key] !== profiles[id][key]),
  )
  for (const id of modes) profiles[id] = { ...drafts[id] }
  activeMode = mode
  keyMap = profiles[mode]
  refresh()
  try {
    for (const id of changed) localStorage.setItem(preference(id), JSON.stringify(profiles[id]))
    localStorage.setItem(lastMode, mode)
    localStorage.setItem(preference(mode), JSON.stringify(keyMap))
    return true
  } catch {
    return false
  }
}

export function saveBindings(draft: KeyMap, mode = activeMode) {
  return saveProfiles({ ...profiles, [mode]: draft }, mode)
}
