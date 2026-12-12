import { SHARKS } from './sharks.js'

export function fishEffects(tier, pursuit) {
  return ['boost', 'slow', ...(tier >= 1 ? ['stun'] : []), ...(tier >= 2 ? ['distort'] : []), ...(pursuit ? ['illusion'] : [])]
}

// Replacement fish enter at the boundary opposite the hunter.
export function replenish(school, count, shark, world) {
  while (school.length < count) {
    const vertical = Math.random() < .5
    const x = vertical ? (shark.x < world.width / 2 ? world.width : 0) : Math.random() * world.width
    const y = vertical ? Math.random() * world.height : (shark.y < world.height / 2 ? world.height : 0)
    school.push({ x, y, vx: x < world.width / 2 ? 2 : -2, vy: y < world.height / 2 ? 2 : -2 })
  }
}

export function defenseState(id) {
  return { tier: SHARKS[id].tier, wait: 4, remaining: 0, kind: '', echoes: [] }
}

export function defend(state, school, shark, boat, seconds, random = Math.random) {
  state.wait -= seconds
  state.remaining = Math.max(0, state.remaining - seconds)
  if (state.remaining === 0) state.echoes.length = 0
  if (state.wait <= 0) {
    const source = school.find(f => Math.hypot(f.x-shark.x, f.y-shark.y) < 90)
    if (source) {
      const options = fishEffects(state.tier, !!boat)
      state.kind = options[Math.floor(random() * options.length)]
      state.remaining = { boost: 1, slow: 1.25, stun: .35, distort: 1.2, illusion: 3 }[state.kind]
      state.wait = 9 - Math.min(5.5, state.tier * .85) + random() * 2
      if (state.kind === 'illusion') {
        state.echoes = [-1,0,1].map(i => ({ x: source.x + i*9, y: source.y + i*5, angle: 0 }))
      }
    }
  }
  if (state.remaining && boat) {
    for (const e of state.echoes) {
      e.angle = Math.atan2(boat.y-e.y, boat.x-e.x)
      const step = Math.min(105 * seconds, Math.hypot(boat.y-e.y, boat.x-e.x))
      e.x += Math.cos(e.angle)*step
      e.y += Math.sin(e.angle)*step
    }
  }
}
