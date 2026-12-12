import { it, expect } from 'vitest'
import { learnRound, readMemory, sector } from './adaptation.js'
import { createBoat, forecast } from './boat.js'
import { inCrevice } from './bedrock.js'

it('reuses catch locations and learned turns after loading a new round', () => {
  localStorage.removeItem('hunter_ecology_v1')
  const world = { width: 400, height: 400 }
  const boat = createBoat(world)
  const shark = { x: 160, y: 160 }
  forecast(boat, shark)
  forecast(boat, { x: 224, y: 160 })
  const catches = Array(16).fill(0)
  catches[sector(shark, world)] = 3
  learnRound(readMemory(), catches, boat)
  const saved = readMemory()
  expect(saved.danger[5]).toBeCloseTo(.54)
  expect(saved.danger[0]).toBe(0)
  expect(forecast(createBoat(world, saved.trail), shark)).toEqual({ x: 224, y: 160 })
})

it('uses world coordinates to locate shelter in the rendered fissure mask', () => {
  const bed = { canvas: { width: 2, height: 2 }, world: { width: 100, height: 60 }, cracks: [0,1,0,0] }
  expect(inCrevice(bed, { x: 63, y: 20 })).toBe(true)
  expect(inCrevice(bed, { x: 63, y: 45 })).toBe(false)
})
