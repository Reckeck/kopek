import { describe, expect, it } from 'vitest'

import { tickerRef } from '@/shared/lib/asset-ref'
import { holdComparison, loanSide, positionBreakdown } from './position-breakdown'

const base: CryptoPositionView = {
  id: 'p',
  account_id: 'a',
  chain: 'ethereum',
  protocol: 'uniswap-v3',
  name: 'ETH / USDC',
  kind: 'pool',
  status: 'open',
  assets: [],
  approximate: false,
  updated_at: '2026-11-16T09:40:00Z',
  tracking: { position: { protocol: 'uniswap-v3', chain: 'ethereum', id: '1' } },
}

const sumOf = (rows: { key: string; value: number | null }[]) =>
  rows.filter((row) => row.key !== 'net').reduce((sum, row) => sum + (row.value ?? 0), 0)

describe('positionBreakdown', () => {
  it('a pool: price change, fees taken and inside, gas — they add up to the net', () => {
    const pool = {
      ...base,
      invested_usd: '4000',
      value_usd: '5656.8542',
      fees_collected_usd: '120',
      fees_uncollected_usd: '30',
      gas_usd: '18.5',
      net_usd: '1788.3542',
    }
    const rows = positionBreakdown(pool)
    expect(rows.map((row) => row.key)).toEqual(['price', 'feesCollected', 'feesUncollected', 'gas', 'net'])
    expect(rows.find((row) => row.key === 'gas')?.value).toBe(-18.5)
    expect(sumOf(rows)).toBeCloseTo(1788.3542, 4)
  })

  it('a loan: the accrual apart from the rest of the change, never counted twice', () => {
    const loan = {
      ...base,
      kind: 'lending' as const,
      invested_usd: '5000',
      value_usd: '6000',
      accrued_usd: '240',
      gas_usd: '12.4',
      net_usd: '987.6',
    }
    const rows = positionBreakdown(loan)
    expect(rows.map((row) => row.key)).toEqual(['accrued', 'price', 'gas', 'net'])
    expect(rows.find((row) => row.key === 'price')?.value).toBe(760)
    expect(sumOf(rows)).toBeCloseTo(987.6, 4)
  })

  it('an unknown figure stays a dash, not a zero', () => {
    const rows = positionBreakdown({ ...base, invested_usd: '1900', gas_usd: '21.4' })
    expect(rows.find((row) => row.key === 'price')?.value).toBeNull()
    expect(rows.find((row) => row.key === 'net')?.value).toBeNull()
  })
})

describe('holdComparison and loanSide', () => {
  it('reads the loss against holding as a ratio of one', () => {
    expect(holdComparison({ ...base, il_usd: '-343.1458', il_ratio: '-0.057191' })).toEqual({
      loss: -343.1458,
      ratio: 0.942809,
    })
    expect(holdComparison({ ...base, kind: 'lending', il_usd: '-1' })).toBeNull()
  })

  it('sums one side of a loan and lists its coins', () => {
    const loan = {
      ...base,
      assets: [
        {
          asset_key: 'u',
          asset: tickerRef('USDC'),
          symbol: 'USDC',
          direction: 'in' as const,
          quantity: '10000',
          value_usd: '10000',
        },
        {
          asset_key: 'e',
          asset: tickerRef('ETH'),
          symbol: 'ETH',
          direction: 'out' as const,
          quantity: '1',
          value_usd: '4000',
        },
      ],
    }
    expect(loanSide(loan, 'out')).toEqual({ value: 4000, amounts: [{ quantity: 1, symbol: 'ETH' }] })
    expect(loanSide({ ...loan, assets: [] }, 'out')).toBeNull()
  })
})
