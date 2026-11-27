import { describe, expect, it } from 'vitest'

import { positionResult, positionTitle, protocolLabel } from './position-label'

const position = (extra: Partial<CryptoPositionView>) =>
  ({ protocol: 'aave-v3', name: 'USDC', status: 'open', ...extra }) as CryptoPositionView

describe('protocolLabel', () => {
  it('capitalises the name and keeps the version', () => {
    expect(protocolLabel('aave-v3')).toBe('Aave v3')
    expect(protocolLabel('lido')).toBe('Lido')
    expect(protocolLabel('uniswap-v3')).toBe('Uniswap v3')
  })
})

describe('positionTitle', () => {
  it('joins the protocol and the position', () => {
    expect(positionTitle(position({}))).toBe('Aave v3 · USDC')
  })
})

describe('positionResult', () => {
  it('sums the open positions and leaves the closed and the unknown out', () => {
    const result = positionResult([
      position({ net_usd: '56', invested_usd: '760', value_usd: '816' }),
      position({ net_usd: '-11', invested_usd: '221', value_usd: '210' }),
      position({ status: 'closed', net_usd: '100', invested_usd: '1', value_usd: '0' }),
      position({}),
    ])
    expect(result).toEqual({ net: 45, invested: 981, value: 1026 })
  })
})
