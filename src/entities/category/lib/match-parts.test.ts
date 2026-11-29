import { describe, expect, it } from 'vitest'

import { matchParts } from './match-parts'

describe('matchParts', () => {
  it('marks every occurrence, ignoring case', () => {
    expect(matchParts('Доставка еды', 'ед')).toEqual([
      { text: 'Доставка ', hit: false },
      { text: 'ед', hit: true },
      { text: 'ы', hit: false },
    ])
    expect(matchParts('Вода и вода', 'ВОДА').filter((part) => part.hit)).toHaveLength(2)
  })

  it('returns the text whole without a needle or a match', () => {
    expect(matchParts('Такси', '  ')).toEqual([{ text: 'Такси', hit: false }])
    expect(matchParts('Такси', 'xyz')).toEqual([{ text: 'Такси', hit: false }])
  })
})
