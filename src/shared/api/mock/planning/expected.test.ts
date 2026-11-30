import { beforeEach, describe, expect, it } from 'vitest'

import { mockStores } from '../demo'
import { expectedCommands, inTransitSummary, listExpected, mockExpected } from './expected'

const [deposit, card] = mockStores
const input = (patch: Partial<ExpectedInput> = {}): ExpectedInput => ({
  kind: 'deposit_close',
  from: { store: deposit.id },
  to_store_id: card.id,
  asset: { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' },
  amount: '100000',
  earliest: '2026-12-02',
  latest: '2026-12-05',
  state: 'in_transit',
  note: '',
  ...patch,
})
/** As `call()` sees it: a refusal thrown by the handler is a rejected promise. */
const call = (name: string, body?: unknown, args?: Record<string, unknown>) =>
  Promise.resolve().then(() => expectedCommands[name]({ body, args } as never) as Promise<ExpectedItem>)

describe('mock expected items (ADR 06, mirrors the core)', () => {
  beforeEach(() => {
    mockExpected.length = 0
  })

  it('creates, lists with overdue and own money, cancels and reopens', async () => {
    const made = await call('create_expected', input())
    expect(made.state).toBe('in_transit')
    expect(listExpected('2026-12-05')[0]).toMatchObject({ overdue: false, own_money: true })
    expect(listExpected('2026-12-06')[0].overdue).toBe(true)
    expect((await call('set_expected_state', undefined, { id: made.id, expectedState: 'cancelled' })).state).toBe(
      'cancelled',
    )
    await expect(
      call('set_expected_state', undefined, { id: made.id, expectedState: 'in_transit' }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    expect((await call('set_expected_state', undefined, { id: made.id, expectedState: 'planned' })).state).toBe(
      'planned',
    )
  })

  it('«Пришло» books a transfer, the undo removes it; a link and a match keep to ±2 %', async () => {
    const made = await call('create_expected', input())
    const settled = (await call('settle_expected', { id: made.id })) as unknown as SettledExpected
    expect(settled).toMatchObject({ booked: true, before: 'in_transit', item: { state: 'arrived' } })
    expect('transfer' in settled.transaction).toBe(true)
    const reopened = await call('unsettle_expected', undefined, { settled })
    expect(reopened.state).toBe('in_transit')
    expect(reopened.settled_tx_id).toBeUndefined()

    const ask = (amount: string, date: string) =>
      call('match_expected', { store_id: card.id, asset_symbol: 'RUB', amount, date }) as unknown as Promise<
        ExpectedItem[]
      >
    expect(await ask('101500', '2026-12-08')).toHaveLength(1)
    expect(await ask('102001', '2026-12-04')).toHaveLength(0)
    expect(await ask('100000', '2026-12-09')).toHaveLength(0)
  })

  it('sums own and outside money, the bands of each account and the reserve (T106)', async () => {
    await call('create_expected', input())
    await call('create_expected', input({ kind: 'income', from: undefined, reserve: true, amount: '50000' }))
    const summary = inTransitSummary('2026-12-06')
    expect(summary.own[0].amount).toBe('100000')
    expect(summary.outside[0].amount).toBe('50000')
    expect(summary.reserved[0].amount).toBe('50000')
    expect(summary.overdue).toBe(2)
    expect(summary.by_store.find((row) => row.store_id === card.id)?.incoming).toBe('150000')
    expect(summary.by_store.find((row) => row.store_id === deposit.id)?.outgoing).toBe('100000')
  })

  it('refuses what the core refuses', async () => {
    await expect(call('create_expected', input({ to_store_id: 'nowhere' }))).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    })
    await expect(call('create_expected', input({ from: { store: card.id } }))).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    })
    await expect(call('create_expected', input({ amount: '0' }))).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    await expect(call('create_expected', input({ earliest: '2026-12-09' }))).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    })
    expect(mockExpected).toHaveLength(0)
  })
})
