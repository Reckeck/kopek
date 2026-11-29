import { describe, expect, it } from 'vitest'

import { ALL_POSITIONS, filterChoices, filterPositions, positionYield, protocolShares } from './positions-overview'

const position = (patch: Partial<CryptoPositionView>): CryptoPositionView => ({
  id: patch.id ?? 'p',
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
  ...patch,
})

const pool = position({
  id: 'pool',
  value_usd: '6000',
  put_in_usd: '4000',
  apr: '0.2',
  fees_collected_usd: '120',
  fees_uncollected_usd: '30',
  gas_usd: '18',
  net_usd: '1800',
})
const loan = position({
  id: 'loan',
  protocol: 'aave-v3',
  kind: 'lending',
  value_usd: '2000',
  put_in_usd: '1000',
  apr: '0.1',
  accrued_usd: '40',
  gas_usd: '2',
  net_usd: '-50',
})
const stake = position({
  id: 'stake',
  protocol: 'lido',
  kind: 'staking',
  chain: 'base',
  value_usd: '2000',
  put_in_usd: '5000',
  net_usd: '100',
})
const closed = position({ id: 'closed', status: 'closed', value_usd: '0', net_usd: '375' })

describe('filters', () => {
  it('keeps the kind and the network asked for', () => {
    expect(
      filterPositions([pool, loan, stake], { ...ALL_POSITIONS, kind: 'lending' }).map((entry) => entry.id),
    ).toEqual(['loan'])
    expect(filterPositions([pool, loan, stake], { ...ALL_POSITIONS, chain: 'base' }).map((entry) => entry.id)).toEqual([
      'stake',
    ])
  })

  it('offers a chip only where there is a choice', () => {
    expect(filterChoices([pool, loan, stake])).toEqual({
      kinds: ['pool', 'lending', 'staking'],
      chains: ['ethereum', 'base'],
    })
    expect(filterChoices([pool])).toEqual({ kinds: [], chains: [] })
  })
})

describe('protocolShares', () => {
  it('splits the open value by protocol, versions together, closed ones out', () => {
    const shares = protocolShares([
      pool,
      position({ id: 'v4', protocol: 'uniswap-v4', value_usd: '2000' }),
      loan,
      closed,
    ])
    expect(shares.map((share) => [share.label, share.pct])).toEqual([
      ['Uniswap', 80],
      ['Aave', 20],
    ])
  })
})

describe('positionYield', () => {
  it('weights the rate by what went in and adds up fees and gas', () => {
    const result = positionYield([pool, loan, stake, closed])
    expect(result.apr).toBeCloseTo(((0.2 * 4000 + 0.1 * 1000) / 5000) * 100)
    expect(result.fees).toBe(150)
    expect(result.accrued).toBe(40)
    expect(result.gas).toBe(20)
    expect(result.best?.id).toBe('pool')
    expect(result.worst?.id).toBe('loan')
  })

  it('names no worst position when there is only one', () => {
    expect(positionYield([pool]).worst).toBeNull()
    expect(positionYield([]).apr).toBeNull()
  })
})
