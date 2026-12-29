// Stage-space footprints. Never sample the victim again to move a warning.
export const citations = { rx: 84, rz: 36, first: 18, repeat: 20, hits: 3 }
export const decodeDelay = 16
export const patchZone = { rx: 148, rz: 43, first: 20 }
export const labelZone = { rx: 132, rz: 39, first: 18 }
export const g1SpinTicks = { first: 14, flip: 28, second: 50, end: 62 }
export const veoDelay = 28
export const packetRain = { interval: 21, rx: 84, rz: 34, first: 16, gap: 6 }
export const partnerArea = { rx: 100, rz: 40 }
export const seedanceZone = { rx: 160, rz: 44, first: 22, second: 34, third: 46 }
export const doubaoZone = { rx: 158, rz: 46, first: 30, rain: [42, 54, 66, 78] }

export function inZone(p: { x: number; z: number }, x: number, z: number, rx: number, rz: number) {
  return ((p.x - x) / rx) ** 2 + ((p.z - z) / rz) ** 2 <= 1
}
