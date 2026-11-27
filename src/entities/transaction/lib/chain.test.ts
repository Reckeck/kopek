import { describe, expect, it } from 'vitest'

import { chainView } from './chain'

const rub = { symbol: 'RUB' } as AssetRef
const usdt = { symbol: 'USDT' } as AssetRef
const link = (fee: string, contact: string | null) =>
  ({
    tx: { transfer: { meta: { contact_id: contact }, from: { store: 'card' }, to: { store: 'bybit' } } },
    loss: { fee },
  }) as unknown as FlowLink

describe('chainView', () => {
  it('reads what was given and got, the loss split into the rate and the fee, and the rates', () => {
    const view = chainView({
      flow_id: 'f',
      currency: 'RUB',
      links: [link('150', 'ashot'), link('0', null), link('0', null)],
      started_at: '',
      ended_at: '',
      gave: [{ asset: rub, amount: '-45000', value: '45000' }],
      got: [
        { asset: usdt, amount: '300', value: '27630' },
        { asset: usdt, amount: '180', value: '16578' },
      ],
      gave_value: '45000',
      got_value: '44208',
      loss: '942',
      difference: '792',
    })
    expect(view.gave).toEqual({ symbol: 'RUB', amount: 45000 })
    expect(view.got).toEqual({ symbol: 'USDT', amount: 480 })
    expect(view.fee).toBe(150)
    expect(view.rate).toBe(792)
    expect(view.share).toBeCloseTo(942 / 45000)
    expect(view.dealRate).toBeCloseTo(93.75)
    expect(view.marketRate).toBeCloseTo(92.1)
    expect(view.steps).toBe(3)
    expect(view.contactId).toBe('ashot')
  })
})
