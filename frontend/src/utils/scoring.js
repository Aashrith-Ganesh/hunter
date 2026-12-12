export const DIFFICULTY_POINTS = {
  easy: 1,
  normal: 2,
  hardcore: 3,
}

export function catchPoints(difficulty, elapsedSeconds = 0, rounds = 0) {
  const base = DIFFICULTY_POINTS[difficulty] ?? 1
  const timeBonus = Math.min(2, Math.floor(Math.max(0, elapsedSeconds) / 20))
  const adaptBonus = Math.min(3, Math.floor(Math.max(0, rounds) / 3))
  return base + timeBonus + adaptBonus
}
