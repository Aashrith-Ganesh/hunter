// Each browser remembers which parts of its ocean produced catches.
export function sector(fish, world) {
  const cell = (pos, size) => Math.min(3, Math.max(0, Math.floor(4 * pos / size)))
  return cell(fish.y, world.height) * 4 + cell(fish.x, world.width)
}

export function readMemory() {
  let saved
  try { saved = JSON.parse(localStorage.getItem('hunter_ecology_v1')) } catch {}
  return {
    danger: Array.from({ length: 16 }, (_, i) => Math.max(0, Math.min(1, Number(saved?.danger?.[i]) || 0))),
    trail: Array.isArray(saved?.trail) ? saved.trail.filter(s => s && typeof s.from === 'string' && Number.isFinite(s.col) && Number.isFinite(s.row)).slice(-96) : [],
    rounds: Number.isSafeInteger(saved?.rounds) ? saved.rounds : 0,
  }
}

export function learnRound(memory, catches, boat) {
  const danger = memory.danger.map((old, i) => Math.min(1, old * .85 + .18 * catches[i]))
  const next = { rounds: memory.rounds + 1, danger, trail: boat ? boat.trail.slice(-96) : memory.trail }
  try { localStorage.setItem('hunter_ecology_v1', JSON.stringify(next)) } catch {}
  return next
}
