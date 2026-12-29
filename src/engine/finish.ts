// Absolute round-ending frames at 60 Hz. Audio, rendering and rollback use
// the same cue points, even if a client skips rendering part of the sequence.
export const finishAction = 78
export const finishReply = 108
export const finishImpact = 165
export const finishStamp = 207
export const finishFrames = 300
export const ordinaryKoFrames = 125

export function advanceFinish(age: number) {
  if (age < finishAction) return age >= 12 && (age - 12) % 5 === 0
  if (age < finishImpact) return false
  return age >= finishImpact + 36 || (age - finishImpact) % 2 === 0
}
