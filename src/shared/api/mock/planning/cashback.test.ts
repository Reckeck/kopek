import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions, newStore } from '../demo'
import { mock } from '../dispatch'
import { mockExpected } from './expected'

const RUB: AssetIdent = { symbol: 'RUB', name: 'Russian Ruble', coingecko_id: null, chain: 'fiat', contract: null }
const card = newStore('Карта кэшбэк', 'bank', '#10b981')
mockStores.push(card)

const rule = (patch: Partial<CashbackRule> = {}): CashbackRule => ({
  percent: '3',
  excluded_categories: [],
  delay_days: 30,
  ...patch,
})
const setRule = (patch?: Partial<CashbackRule>) =>
  mock('set_cashback_rule', { input: { store_id: card.id, rule: rule(patch) } })
const refused = async (call: () => Promise<unknown>) => {
  try {
    await call()
    return null
  } catch (error) {
    return error as { code: string }
  }
}
const purchase = (amount: string, categories = ['groceries']): TransactionInput => ({
  type: 'payment',
  common: {
    timestamp: '2026-11-05T09:00:00Z',
    comment: 'lunch',
    categories,
    flow_id: null,
    contact_id: null,
    price_usd: null,
    fx_override: null,
    price: null,
    price_currency: null,
  },
  store_id: card.id,
  asset: RUB,
  amount,
  fee: null,
  to: null,
  details: {} as KindDetails,
})
const booking = (patch: Partial<CashbackBooking> = {}): CashbackBooking => ({
  amount: '100',
  asset: { ...RUB, quote: 'RUB' } as AssetRef,
  store_id: card.id,
  arrived: true,
  ...patch,
})
const ask = (amount: string, categories: string[] = ['groceries']) =>
  mock('propose_cashback', {
    input: {
      store_id: card.id,
      asset: { ...RUB, quote: 'RUB' },
      amount,
      categories,
      timestamp: '2026-11-06T09:00:00Z',
    },
  }) as Promise<CashbackProposal | null>

describe('M2 cashback in the mock (mirrors the core)', () => {
  it('proposes the percent, cuts it by the caps and the minimum, excludes a category', async () => {
    await setRule({ per_operation_cap: '50', min_purchase: '500', excluded_categories: ['fuel'] })
    expect((await ask('1000'))?.amount).toBe('30')
    const capped = await ask('5000')
    expect(capped).toMatchObject({ amount: '50', capped_by: 'per_operation' })
    expect(await ask('400')).toBeNull()
    expect(await ask('1000', ['fuel'])).toBeNull()
    expect((await ask('1000'))?.expected_window).toEqual({ earliest: '2026-12-01', latest: '2026-12-11' })
  })

  it('refuses a percent above 100 and clears the rule with none', async () => {
    expect((await refused(() => setRule({ percent: '150' })))?.code).toBe('INVALID_INPUT')
    await mock('set_cashback_rule', { input: { store_id: card.id } })
    expect(await ask('1000')).toBeNull()
  })

  it('an arrived cashback is a linked income and reduces the purchase 1000 − 100 = 900', async () => {
    const saved = (await mock('add_purchase_with_cashback', {
      input: { transaction: purchase('1000'), cashback: booking() },
    })) as PurchaseWithCashback
    const id = Object.values(saved.purchase)[0].meta.id
    expect(saved.booked?.transaction).toBeTruthy()
    const [view] = (await mock('get_purchase_cashback', { txIds: [id] })) as PurchaseCashbackView[]
    expect(Number(view.net)).toBeLessThan(Number(view.spent))
    expect(view.confirmed).toHaveLength(1)
    await mock('undo_cashback_booking', { booked: saved.booked })
    expect(mockTransactions.some((tx) => Object.values(tx)[0].meta.id === id)).toBe(false)
  })

  it('an awaited cashback is an expected item; «Пришло» books category cashback with the link; deleting the purchase cancels it', async () => {
    const saved = (await mock('add_purchase_with_cashback', {
      input: { transaction: purchase('1000'), cashback: booking({ arrived: false }) },
    })) as PurchaseWithCashback
    const id = Object.values(saved.purchase)[0].meta.id
    const item = saved.booked?.expected as ExpectedItem
    expect(item.purchase_tx_id).toBe(id)
    const settled = (await mock('settle_expected', { input: { id: item.id, amount: '90' } })) as SettledExpected
    const meta = Object.values(settled.transaction)[0].meta
    expect(meta).toMatchObject({ cashback_for: id, categories: ['cashback'] })
    await mock('unsettle_expected', { settled })
    await mock('delete_transaction', { id })
    expect(mockExpected.find((entry) => entry.id === item.id)?.state).toBe('cancelled')
  })
})
