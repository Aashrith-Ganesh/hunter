import { expect, it } from 'vitest'
import { advanceBoat, createBoat } from './boat.js'

it('tracks the shark and gives it time to escape a fixed net', () => {
  const boat = createBoat({ width: 400, height: 400 })
  const shark = { x: 200, y: 170 }
  for (let i = 0; i < 26; i++) advanceBoat(boat, shark, .1)
  expect(boat.y).toBe(shark.y)
  expect(boat.attack.y).toBe(170)
  shark.y += 80
  for (let i = 0; i < 15; i++) expect(advanceBoat(boat, shark, .1)).toBe(false)
  expect(boat.attack).toBeNull()
})

it('captures a shark that stays inside a closing net', () => {
  const boat = createBoat({ width: 400, height: 400 })
  const shark = { x: boat.x, y: boat.y }
  expect(advanceBoat(boat, shark, 2.5)).toBe(false)
  expect(advanceBoat(boat, shark, 1.5)).toBe(true)
})

it('marks a spear lane ahead of a moving shark and lets it sidestep', () => {
  const boat = createBoat({ width: 500, height: 400 })
  const shark = { x: 160, y: 100 }
  advanceBoat(boat, shark, .1)
  shark.x = 200
  boat.cooldown = 0
  advanceBoat(boat, shark, .1)
  expect(boat.attack.kind).toBe('spear')
  expect(boat.attack.x).toBeGreaterThan(shark.x)
  shark.y += 25
  expect(advanceBoat(boat, shark, 1.5)).toBe(false)
})

it('lures fish and only springs the bait trap after its warning', () => {
  const boat = createBoat({ width: 400, height: 400 })
  const shark = { x: 200, y: 100 }
  const fish = [{ x: 240, y: 100 }]
  boat.cooldown = 0
  advanceBoat(boat, shark, .1, fish)
  expect(boat.attack.kind).toBe('bait')
  expect(advanceBoat(boat, shark, .5, fish)).toBe(false)
  expect(fish[0].x).toBeLessThan(240)
  expect(advanceBoat(boat, shark, .6, fish)).toBe(true)
})

it('anticipates a familiar turn even when the shark approaches from a new direction', () => {
  const boat = createBoat({ width: 500, height: 500 })
  boat.cooldown = 20
  for (const [x, y] of [[160,160], [224,160], [224,224], [160,224]]) {
    advanceBoat(boat, { x, y }, .1)
  }
  boat.cooldown = 0
  advanceBoat(boat, { x: 160, y: 160 }, .1)
  expect(boat.attack).toMatchObject({ x: 224, y: 160 })
})

it('adds wake rings and crossing lanes to higher-tier pursuit rounds', () => {
  const boat = createBoat({width:400,height:400}, [], 9)
  const shark = {x:boat.x,y:boat.y}
  boat.casts = 2
  boat.cooldown = 0
  advanceBoat(boat,shark,.1)
  expect(boat.attack.kind).toBe('wake')
  expect(advanceBoat(boat,shark,1.5)).toBe(false)
  boat.cooldown = 0
  advanceBoat(boat,shark,.1)
  expect(boat.attack.kind).toBe('cross')
  expect(advanceBoat(boat,shark,1.5)).toBe(true)
})
