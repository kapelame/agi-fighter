// Stage-space footprints. Never sample the victim again to move a warning.
export const citations = { rx: 96, rz: 36, first: 24, repeat: 20, hits: 3 }
export const partnerArea = { rx: 100, rz: 40 }

export function inZone(p: { x: number; z: number }, x: number, z: number, rx: number, rz: number) {
  return ((p.x - x) / rx) ** 2 + ((p.z - z) / rz) ** 2 <= 1
}
