import { describe, expect, it } from 'vitest'

import { bookingOf, emptyLine, hasCashback, lineErrors, lineFromProposal } from './cashback-line'

const usdt = {
  symbol: 'USDT',
  name: 'Tether',
  coingecko_id: null,
  chain: 'ethereum',
  contract: null,
  quote: 'USDT',
} as AssetRef
const proposal = (patch: Partial<CashbackProposal> = {}): CashbackProposal => ({
  amount_in_paid_asset: '1',
  amount: '1',
  asset: usdt,
  store_id: 'card',
  no_rate: false,
  ...patch,
})

describe('the cashback line of Quick add', () => {
  it('arrives at once when the rule waits for nothing, else it is awaited in the window', () => {
    expect(lineFromProposal(proposal()).arrived).toBe(true)
    const awaited = lineFromProposal(proposal({ expected_window: { earliest: '2026-12-26', latest: '2027-01-05' } }))
    expect(awaited).toMatchObject({ arrived: false, earliest: '2026-12-26', latest: '2027-01-05' })
  })

  it('books nothing for a blank or zero amount (0 is allowed)', () => {
    expect(bookingOf(null)).toBeNull()
    expect(hasCashback({ ...lineFromProposal(proposal()), amount: '0' })).toBe(false)
    expect(bookingOf({ ...lineFromProposal(proposal()), amount: '' })).toBeNull()
  })

  it('sends the window only for an awaited line', () => {
    const awaited = lineFromProposal(proposal({ expected_window: { earliest: '2026-12-26', latest: '2027-01-05' } }))
    expect(bookingOf(awaited)).toMatchObject({ arrived: false, earliest: '2026-12-26', latest: '2027-01-05' })
    expect(bookingOf({ ...awaited, arrived: true })).toEqual({
      amount: '1',
      asset: usdt,
      store_id: 'card',
      arrived: true,
    })
  })

  it('checks an amount that is typed: a sum, an asset and an account', () => {
    expect(lineErrors(emptyLine())).toEqual({ amount: null, asset: null, store: null })
    const typed = { ...emptyLine(), amount: '2' }
    expect(lineErrors(typed).asset).toBeTruthy()
    expect(lineErrors(typed).store).toBeTruthy()
    expect(lineErrors({ ...typed, asset: usdt, storeId: 'card' })).toEqual({ amount: null, asset: null, store: null })
    expect(lineErrors({ ...typed, amount: '-1', asset: usdt, storeId: 'card' }).amount).toBeTruthy()
  })
})
