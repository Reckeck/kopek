import { describe, expect, it } from 'vitest'

import { actionTarget, bySeverity, dangerCount, findingText } from './risk-view'

const finding = (id: string, severity: CryptoRiskSeverity, extra: Partial<CryptoRiskFindingView> = {}) =>
  ({
    id,
    code: 'spam_tokens',
    severity,
    params: {},
    at: '2026-12-01T09:00:00Z',
    action: { kind: 'review_tokens' },
    ...extra,
  }) as CryptoRiskFindingView

describe('bySeverity', () => {
  it('puts danger first, then warning, then info, keeping the order of equals', () => {
    const list = [finding('a', 'info'), finding('b', 'warning'), finding('c', 'danger'), finding('d', 'warning')]
    expect(bySeverity(list).map((entry) => entry.id)).toEqual(['c', 'b', 'd', 'a'])
    expect(dangerCount(list)).toBe(1)
  })
})

describe('actionTarget', () => {
  it('opens the screen of the thing it is about', () => {
    expect(actionTarget({ kind: 'open_position', position_id: 'p1' })).toEqual({
      to: { name: 'capital-position', params: { id: 'p1' } },
    })
    expect(actionTarget({ kind: 'open_asset', asset_key: 'ethereum|native' })).toEqual({
      to: { name: 'capital-asset', params: { id: 'ethereum|native' } },
    })
    expect(actionTarget({ kind: 'open_operation', event_id: 'e1' })).toEqual({
      to: { name: 'money-operations', query: { view: 'crypto', op: 'e1' } },
    })
  })
  it('stays on the crypto screen for the token review and the protocol list', () => {
    expect(actionTarget({ kind: 'review_tokens' })).toHaveProperty('scroll')
    expect(actionTarget({ kind: 'filter_protocol', protocol: 'aave' })).toHaveProperty('scroll')
  })
})

describe('findingText', () => {
  it('picks the Aave text for a loan that may be liquidated now', () => {
    const base = { code: 'aave_health' as const, params: { health_factor: '0.98', chain: 'Ethereum' } }
    expect(findingText(finding('a', 'danger', { ...base, params: { ...base.params, liquidatable: 'true' } })).key).toBe(
      'aave_health_now',
    )
    expect(
      findingText(finding('a', 'danger', { ...base, params: { ...base.params, liquidatable: 'false' } })).key,
    ).toBe('aave_health')
  })
  it('shortens the addresses of a poisoning and tells a sent one from a received one', () => {
    const text = findingText(
      finding('p', 'warning', {
        code: 'address_poisoning',
        params: { fake: `0x${'a'.repeat(40)}`, real: `0x${'b'.repeat(40)}`, sent_to_fake: 'true' },
      }),
    )
    expect(text.key).toBe('address_poisoning_sent')
    expect(text.values.fake).toBe('0xaaaa…aaaa')
  })
  it('names a concentration by the asset, or by the protocol when there is one', () => {
    const asset = findingText(
      finding('c', 'warning', { code: 'concentration', params: { symbol: 'ETH', share_pct: '72' } }),
    )
    expect(asset.key).toBe('concentration.asset')
    expect(asset.values.name).toBe('ETH')
    const protocol = findingText(
      finding('c', 'warning', { code: 'concentration', params: { protocol: 'Aave', share_pct: '60' } }),
    )
    expect(protocol.key).toBe('concentration.protocol')
  })
  it('keeps the place of a range finding in the key', () => {
    expect(findingText(finding('l', 'warning', { code: 'lp_out_of_range', params: { place: 'near_upper' } })).key).toBe(
      'lp_out_of_range.near_upper',
    )
  })
})
