import { expect, it } from 'vitest'
import { readFleet, storeFleet, equip, sharkRound, trackPass, pullFish, useAbility } from './sharks.js'

it('charges once, refuses insufficient funds and restores the selection', () => {
  localStorage.removeItem('hunter_sharks_v1')
  const free = readFleet()
  expect(equip(free, 'mako')).toBe(free)
  const paid = storeFleet(equip({ ...free, coins: 25 }, 'mako'))
  expect(readFleet()).toEqual(paid)
  expect(equip(equip(paid, 'hammer'), 'mako').coins).toBe(5)
})

it('counts distinct near misses, excludes catches and caps the bonus', () => {
  const r = sharkRound('tiger'), shark = { x: 0, y: 0, angle: 0 }
  const near = [{ x: 48, y: 0 }]
  trackPass(r, shark, near, 0)
  trackPass(r, shark, near, 0)
  trackPass(r, shark, [], 1)
  expect(r.stacks).toBe(0)
  for (let i = 0; i < 12; i++) {
    trackPass(r, shark, near, 0)
    trackPass(r, shark, [], 0)
  }
  expect(r.stacks).toBe(8)
})

it('pulls nearby fish only and prevents recasting during cooldown', () => {
  const r = sharkRound('mako'), fish = [{ x: 60, y: 0 }, { x: 200, y: 0 }]
  useAbility(r)
  expect(r.active).toBe(1)
  r.active = 0
  useAbility(r)
  expect(r.active).toBe(0)
  pullFish(fish, { x: 0, y: 0 }, .1)
  expect(fish.map(f => f.x)).toEqual([55.5,200])
})
