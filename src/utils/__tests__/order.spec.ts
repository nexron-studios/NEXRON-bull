import { describe, expect, it } from 'vitest'
import { moveItem } from '../order'

describe('moveItem', () => {
  it('should move one item and keep the rest in order', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
  })

  it('should leave the list as it is for a move past either end', () => {
    expect([moveItem(['a', 'b'], 0, -1), moveItem(['a', 'b'], 1, 2)]).toEqual([
      ['a', 'b'],
      ['a', 'b']
    ])
  })
})
