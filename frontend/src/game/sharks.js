import { HITBOX_RADIUS, SHARK_MOUTH_OFFSET } from '../constants/boids.js'

export const SHARKS = {
  hammer: { tier: 0, action: 'slow', hue: 181, name: 'Hammerhead', color: '#83d7cf', price: 0, speed: 1, ability: 'Cold current', duration: 1.5, perk: 'Steady cruising speed', effect: 'Slightly slow the school for 1.5 seconds.' },
  mako: { tier: 1, action: 'pull', hue: 211, name: 'Shortfin mako', color: '#88baff', price: 20, speed: 1.18, ability: 'Gravity pull', duration: 1, perk: '18% faster swimming', effect: 'Draw nearby fish toward your shark for 1 second.' },
  tiger: { tier: 2, action: 'shock', hue: 33, name: 'Tiger shark', color: '#f0b777', price: 40, speed: 1, ability: 'Shock pulse', duration: 1.5, perk: 'Bloodthirst: each near miss adds 5% speed, up to 40% per round.', effect: 'Briefly stun the boat and slightly slow the school for 1.5 seconds.' },
  reef: { tier: 3, action: 'dash', hue: 167, name: 'Blacktip reef shark', color: '#7ec7ae', price: 55, speed: 1.09, ability: 'Reef sprint', duration: 1.4, perk: '9% faster swimming', effect: 'Sprint 35% faster for 1.4s.' },
  blue: { tier: 4, action: 'slow', hue: 222, name: 'Blue shark', color: '#829ee7', price: 70, speed: 1.14, ability: 'Cold front', duration: 1.8, perk: '14% faster swimming', effect: 'Slow the school for 1.8s.' },
  thresher: { tier: 5, action: 'pull', hue: 197, name: 'Thresher shark', color: '#83b7c7', price: 85, speed: 1.11, ability: 'Tail vortex', duration: 1.4, perk: '11% faster swimming', effect: 'Draw nearby fish inward for 1.4s.' },
  lemon: { tier: 6, action: 'guard', hue: 57, name: 'Lemon shark', color: '#ccce85', price: 100, speed: 1.08, ability: 'Clear water', duration: 2.4, perk: '8% faster swimming', effect: 'Ignore fish slow, stun and distortion for 2.4s.' },
  bull: { tier: 7, action: 'shock', hue: 156, name: 'Bull shark', color: '#a8c5ab', price: 120, speed: 1.12, ability: 'Pressure wave', duration: 1.7, perk: '12% faster swimming', effect: 'Freeze the boat and slow fish for 1.7s.' },
  oceanic: { tier: 8, action: 'guard', hue: 23, name: 'Oceanic whitetip', color: '#d6ad91', price: 145, speed: 1.16, ability: 'Steady current', duration: 2.8, perk: '16% faster swimming', effect: 'Ignore fish slow, stun and distortion for 2.8s.' },
  white: { tier: 9, action: 'dash', hue: 207, name: 'Great white', color: '#b8ced9', price: 175, speed: 1.15, ability: 'Breach sprint', duration: 1.8, perk: '15% faster swimming', effect: 'Sprint 35% faster for 1.8s.' },
}
const KEY = 'hunter_sharks_v1'
export function readFleet() {
  let data
  try { data = JSON.parse(localStorage.getItem(KEY)) } catch {}
  const owned = Object.keys(SHARKS).filter(id => id === 'hammer' || data?.owned?.includes?.(id))
  return { owned, coins: Number.isSafeInteger(data?.coins) && data.coins >= 0 ? data.coins : 0,
    selected: owned.includes(data?.selected) ? data.selected : 'hammer' }
}
export function storeFleet(fleet) {
  localStorage.setItem(KEY, JSON.stringify(fleet))
  return fleet
}
export function equip(fleet, id) {
  if (!Object.hasOwn(SHARKS, id)) return fleet
  const owned = fleet.owned.includes(id)
  const cost = owned ? 0 : SHARKS[id].price
  if (cost > fleet.coins) return fleet
  return { coins: fleet.coins - cost, selected: id, owned: owned ? fleet.owned : [...fleet.owned, id] }
}
export function sharkRound(id) {
  return { id, active: 0, cooldown: 0, stacks: 0, passing: false }
}
export function useAbility(round) {
  if (round.cooldown > 0) return
  round.active = SHARKS[round.id].duration
  round.cooldown = 20
}
// Count one miss when the mouth leaves a cluster without catching anything.
export function trackPass(round, shark, fish, caught) {
  if (round.id !== 'tiger') return
  if (caught) { round.passing = false; round.hit = true }
  const x = shark.x + Math.cos(shark.angle) * SHARK_MOUTH_OFFSET
  const y = shark.y + Math.sin(shark.angle) * SHARK_MOUTH_OFFSET
  const close = fish.some(f => Math.hypot(f.x-x, f.y-y) < HITBOX_RADIUS + 16)
  if (round.passing && !close && !round.hit) round.stacks = Math.min(8, round.stacks + 1)
  if (!close) round.hit = false
  round.passing = close
}
export function pullFish(fish, shark, seconds) {
  for (const f of fish) {
    const dx = shark.x - f.x, dy = shark.y - f.y
    const d = Math.hypot(dx,dy)
    if (d > 0 && d < 80) {
      const step = Math.min(1, 45 * seconds / d)
      f.x += dx * step
      f.y += dy * step
    }
  }
}
