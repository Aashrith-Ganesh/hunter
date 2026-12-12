import { expect, it } from 'vitest'
import { defend, defenseState, replenish } from './schoolDefense.js'

it('replenishes an empty school at the far boundary', () => {
  const fish = []
  replenish(fish, 5, {x:0,y:0}, {width:500,height:400})
  expect(fish.length).toBe(5)
  expect(fish.every(f => f.x === 500 || f.y === 400)).toBe(true)
})

it('creates temporary decoys heading toward the boat without adding catchable fish', () => {
  const state = defenseState('tiger')
  const school = [{x:45,y:40}]
  const shark = {x:20,y:25}, boat = {x:300,y:200}
  defend(state,school,shark,boat,4,()=>.99)
  expect(state.kind).toBe('illusion')
  expect(state.echoes).toHaveLength(3)
  expect(school).toHaveLength(1)
  defend(state,school,shark,boat,3,()=>.99)
  expect(state.echoes).toHaveLength(0)
})
