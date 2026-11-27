import { describe, expect, it } from 'vitest'

import { chainTitle, chainView } from './chain'

const asset = (symbol: string) => ({ symbol }) as AssetRef
const meta = (id: string, contact: string | null = null) => ({
  id,
  contact_id: contact,
  timestamp: '2026-11-20T10:00:00Z',
})
const link = (tx: unknown, fee = '0', total = fee) => ({ tx, loss: { fee, total } }) as unknown as FlowLink

const payment = (id: string, symbol: string, amount: string, contact: string | null = null) =>
  link({ payment: { meta: meta(id, contact), store_id: 'card', asset: asset(symbol), amount, fee: null, to: null } })
const transfer = (id: string, symbol: string, amount: string, fee = '0') =>
  link(
    {
      transfer: {
        meta: meta(id),
        from: { store: 'card' },
        to: { store: 'bybit' },
        asset: asset(symbol),
        amount,
        fee: null,
      },
    },
    fee,
  )
const convert = (
  id: string,
  gave: [string, string],
  got: [string, string],
  contact: string | null = null,
  loss = '0',
) =>
  link(
    {
      convert: {
        meta: meta(id, contact),
        from: { account: { store: 'card' }, asset: asset(gave[0]), amount: gave[1] },
        to: { account: { store: 'bybit' }, asset: asset(got[0]), amount: got[1] },
        fee: null,
      },
    },
    '10',
    loss,
  )

const flow = (links: FlowLink[], extra: Partial<FlowSummary> = {}): FlowSummary => ({
  flow_id: 'f',
  currency: 'RUB',
  links,
  started_at: '2026-11-20T10:00:00Z',
  ended_at: '2026-11-20T10:00:00Z',
  gave: [],
  got: [],
  gave_value: '0',
  got_value: '0',
  loss: '0',
  difference: '0',
  ...extra,
})
const names = (code: string) => code
const t = (key: string, params?: Record<string, unknown>) => `${key}:${JSON.stringify(params ?? {})}`

describe('chainView', () => {
  it('reads two plain linked operations as linked, never as an exchange', () => {
    const view = chainView(flow([payment('a', 'RUB', '500'), payment('b', 'RUB', '700')]))
    expect(view.kind).toBe('linked')
    expect(view.gave).toBeNull()
    expect(view.got).toBeNull()
    expect(view.net).toEqual([{ symbol: 'RUB', amount: -1200 }])
    expect(view.contactId).toBeNull()
    expect(chainTitle(view, t, names)).toContain('chain.linkedTitle')
    expect(chainTitle(view, t, names)).not.toContain('?')
  })

  it('names a contact only when the links share it', () => {
    expect(chainView(flow([payment('a', 'RUB', '5', 'ashot'), payment('b', 'RUB', '7', 'ashot')])).contactId).toBe(
      'ashot',
    )
    expect(chainView(flow([payment('a', 'RUB', '5', 'ashot'), payment('b', 'RUB', '7', 'dima')])).contactId).toBeNull()
  })

  it('takes the figures from the exchange and its funding, not from unrelated legs', () => {
    const view = chainView(
      flow(
        [
          payment('rent', 'RUB', '9000', 'company'),
          transfer('fund', 'RUB', '45000', '150'),
          convert('swap', ['RUB', '45000'], ['USDT', '480'], 'ashot', '942'),
          payment('subs', 'RUB', '300'),
        ],
        {
          gave: [{ asset: asset('RUB'), amount: '-45000', value: '45000' }],
          got: [{ asset: asset('USDT'), amount: '480', value: '44208' }],
        },
      ),
    )
    expect(view.kind).toBe('exchange')
    expect(view.gave).toEqual({ symbol: 'RUB', amount: 45000 })
    expect(view.got).toEqual({ symbol: 'USDT', amount: 480 })
    expect(view.dealRate).toBeCloseTo(93.75)
    expect(view.marketRate).toBeCloseTo(92.1)
    expect(view.counted).toHaveLength(2)
    expect(view.related).toHaveLength(2)
    expect(view.loss).toBe(1092)
    expect(view.fee).toBe(160)
    expect(chainTitle(view, t, names)).toContain('chain.title')
  })

  it('leaves the market rate out when the flow has no valuation of the asset', () => {
    const view = chainView(flow([convert('swap', ['RUB', '9500'], ['USDT', '100'])]))
    expect(view.dealRate).toBeCloseTo(95)
    expect(view.marketRate).toBeNull()
    expect(view.share).toBe(0)
  })
})
