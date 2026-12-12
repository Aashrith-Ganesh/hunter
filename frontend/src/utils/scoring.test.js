import { describe, it, expect } from 'vitest'
import { catchPoints } from './scoring.js'

describe('catchPoints', () => {
  it('scales base points by difficulty', () => {
    expect(catchPoints('easy', 0, 0)).toBe(1)
    expect(catchPoints('normal', 0, 0)).toBe(2)
    expect(catchPoints('hardcore', 0, 0)).toBe(3)
  })

  it('increases points as the round progresses and as rounds adapt', () => {
    expect(catchPoints('normal', 25, 0)).toBe(3)
    expect(catchPoints('normal', 50, 0)).toBe(4)
    expect(catchPoints('hardcore', 50, 9)).toBe(8)
  })
})
