import { describe, expect, it } from 'vitest'

import { flowLayout, paidBars } from './event-summary'

describe('event summary', () => {
  it('puts everyone on one scale with the equal share marked', () => {
    const bars = paidBars(
      [
        { id: 'me', paid: 4000 },
        { id: 'petya', paid: 0 },
        { id: 'anya', paid: 1000 },
      ],
      2000,
    )
    expect(bars).toEqual([
      { id: 'me', base: 0.5, over: 0.5, mark: 0.5, paid: 4000 },
      { id: 'petya', base: 0, over: 0, mark: 0.5, paid: 0 },
      { id: 'anya', base: 0.25, over: 0, mark: 0.5, paid: 1000 },
    ])
  })

  it('draws nothing when nobody paid', () => {
    expect(paidBars([{ id: 'me', paid: 0 }], 0)).toEqual([{ id: 'me', base: 0, over: 0, mark: 0, paid: 0 }])
  })

  it('stacks the payers and receivers and runs a band per payment', () => {
    const layout = flowLayout(
      [
        { from: 'petya', to: 'me', amount: 300, items: [] },
        { from: 'anya', to: 'me', amount: 100, items: [] },
      ],
      204,
      4,
    )
    expect(layout.left).toEqual([
      { id: 'petya', amount: 300, y: 0, height: 150 },
      { id: 'anya', amount: 100, y: 154, height: 50 },
    ])
    expect(layout.right).toEqual([{ id: 'me', amount: 400, y: 0, height: 204 }])
    expect(layout.bands[1]).toEqual({
      from: 'anya',
      to: 'me',
      leftTop: 154,
      leftBottom: 204,
      rightTop: 153,
      rightBottom: 204,
    })
  })
})
