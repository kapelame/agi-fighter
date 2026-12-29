// One physical row of actions drives both the keyboard and the touch skill layer.
// Keep the combat actions and the network mask independent of physical shortcuts.
export const actionCodes = ['KeyJ', 'KeyK', 'KeyN', 'KeyM', 'KeyL']
export const actionLabels = actionCodes.map((code) => code.slice(3))
export const skillLabels = actionLabels.map((key) => 'F+' + key)
export const skillDigits = ['4', '5', '3', '9', '6']
export const skillActions = ['a', 'b', 'c', 'd', 'summon']
export const skillCode = (slot: number) => 'Skill' + slot
