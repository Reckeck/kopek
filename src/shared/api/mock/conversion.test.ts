import { describe, expect, it } from 'vitest'

import { txId as txIdOf } from '@/shared/lib/transactions'

import { mockStores, mockTransactions, newStore } from './demo'
import { mock } from './dispatch'

const USD: AssetIdent = { symbol: 'USD', name: 'US Dollar', coingecko_id: null, chain: 'fiat', contract: null }
const refusal = async (call: () => Promise<unknown>) => {
  try {
    await call()
    return null
  } catch (error) {
    return error as { code: string; message: string }
  }
}

const pay = (storeId: string, paid: string, receipt: ReceiptAmount) => ({
  input: {
    type: 'payment',
    common: {
      timestamp: '2023-05-05T09:00:00Z',
      comment: 'lunch',
      categories: ['groceries'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      receipt,
    },
    store_id: storeId,
    asset: USD,
    amount: paid,
    fee: null,
    to: null,
    details: {},
  },
})

const period = { from: '2023-05-01', to: '2023-05-31' }

describe('card-fx conversion report and foreign-spend setting in the mock', () => {
  const card = newStore('Карта конвертация', 'bank', '#facc15')
  mockStores.push(card)

  it('costs a payment like the core: loss against the market, the sums equal the operations', async () => {
    const before = (await mock('get_conversion_report', {
      input: { ...period, store_id: card.id },
    })) as ConversionReport
    expect(before.operations).toEqual([])
    await mock('add_transaction', pay(card.id, '36', { amount: '1200', currency: 'thb' }))
    await mock('add_transaction', pay(card.id, '10', { amount: '300', currency: 'thb' }))
    const report = (await mock('get_conversion_report', {
      input: { ...period, store_id: card.id },
    })) as ConversionReport
    expect(report.operations.map((row) => row.status)).toEqual(['measured', 'measured'])
    const thb = report.currencies.find((row) => row.currency === 'thb')
    expect(thb?.spent).toBe('1500')
    const sum = report.operations.reduce((total, row) => total + Number(row.loss), 0)
    expect(Number(thb?.loss)).toBeCloseTo(sum, 6)
    expect(Number(thb?.charged)).toBeCloseTo(1500 + sum, 6)
    expect(report.by_account).toHaveLength(1)
    expect(report.total.measured).toBe(2)
    expect(Number(report.operations[0].loss_base)).toBeGreaterThanOrEqual(Number(report.operations[1].loss_base))
  })

  it('counts an estimate and a rate-less payment apart, outside the loss', async () => {
    const own = newStore('Карта оценка', 'bank', '#facc15')
    mockStores.push(own)
    await mock('add_transaction', pay(own.id, '36', { amount: '1200', currency: 'thb' }))
    await mock('add_transaction', pay(own.id, '36', { amount: '1200', currency: 'thb', estimated: true }))
    await mock('add_transaction', pay(own.id, '30', { amount: '1000', currency: 'qqq' }))
    const report = (await mock('get_conversion_report', { input: { ...period, store_id: own.id } })) as ConversionReport
    expect(report.total).toMatchObject({ measured: 1, estimated: 1, no_rate: 1 })
    const measured = report.operations.filter((row) => row.status === 'measured')
    expect(measured).toHaveLength(1)
    expect(report.total.loss).toBe(measured[0].loss_base)
    expect(report.operations.filter((row) => row.status !== 'measured').every((row) => row.loss === undefined)).toBe(
      true,
    )
    const thb = report.currencies.find((row) => row.currency === 'thb')
    expect(thb).toMatchObject({ spent: '2400', measured_spent: '1200', estimated: 1 })
  })

  it('sets, normalizes, refuses and removes the foreign-spend setting', async () => {
    const saved = (await mock('set_foreign_spend', {
      input: { store_id: card.id, setting: { currency: ' THB ', fee_percent: '1.5' } },
    })) as Store
    expect(saved.foreign_spend).toEqual({ currency: 'thb', fee_percent: '1.5' })
    const cash = mockStores.find((store) => store.kind === 'cash')
    const onCash = await refusal(() =>
      mock('set_foreign_spend', { input: { store_id: cash?.id, setting: { fee_percent: '1' } } }),
    )
    expect(onCash?.code).toBe('INVALID_INPUT')
    const badFee = await refusal(() =>
      mock('set_foreign_spend', { input: { store_id: card.id, setting: { fee_percent: '101' } } }),
    )
    expect(badFee?.code).toBe('INVALID_INPUT')
    const cleared = (await mock('set_foreign_spend', { input: { store_id: card.id } })) as Store
    expect('foreign_spend' in cleared).toBe(false)
  })

  it('refuses a bad or reversed period', async () => {
    const bad = await refusal(() => mock('get_conversion_report', { input: { from: 'x', to: period.to } }))
    expect(bad?.code).toBe('INVALID_INPUT')
    const reversed = await refusal(() => mock('get_conversion_report', { input: { from: period.to, to: period.from } }))
    expect(reversed?.code).toBe('INVALID_INPUT')
    expect(mockTransactions.length).toBeGreaterThan(0)
  })

  const income = (storeId: string, purchaseId: string, amount: string, symbol = 'USD') => ({
    input: {
      type: 'topup',
      common: {
        timestamp: '2023-05-06T09:00:00Z',
        comment: 'cashback',
        categories: ['cashback'],
        flow_id: null,
        contact_id: null,
        price_usd: null,
        fx_override: null,
        price: null,
        price_currency: null,
        cashback_for: purchaseId,
      },
      store_id: storeId,
      asset: { ...USD, symbol, name: symbol },
      amount,
      fee: null,
      from: null,
      details: {},
    },
  })

  it('reports the cashback of an estimate apart and leaves the measured totals alone', async () => {
    const own = newStore('Карта кэшбэк', 'bank', '#facc15')
    mockStores.push(own)
    await mock('add_transaction', pay(own.id, '36', { amount: '1200', currency: 'thb' }))
    const estimate = (await mock(
      'add_transaction',
      pay(own.id, '36', { amount: '1200', currency: 'thb', estimated: true }),
    )) as Transaction
    const ask = () =>
      mock('get_conversion_report', { input: { ...period, store_id: own.id } }) as Promise<ConversionReport>
    const before = await ask()
    await mock('add_transaction', income(own.id, txIdOf(estimate), '0.7'))
    const after = await ask()
    expect(after.total.loss).toBe(before.total.loss)
    expect(after.total.cashback).toBe(before.total.cashback)
    expect(after.total.net_loss).toBe(before.total.net_loss)
    expect(Number(before.total.cashback_apart)).toBe(0)
    expect(Number(after.total.cashback_apart)).toBeGreaterThan(0)
    expect(Number(after.currencies[0].cashback_apart)).toBeGreaterThan(0)
    expect(after.operations.find((row) => row.status === 'estimated')?.cashback).toBeUndefined()
  })

  it('costs one payment for its card and counts an accrual without a rate', async () => {
    const own = newStore('Карта стоимость', 'bank', '#facc15')
    mockStores.push(own)
    const bought = (await mock(
      'add_transaction',
      pay(own.id, '36', { amount: '1200', currency: 'thb' }),
    )) as Transaction
    const id = txIdOf(bought)
    await mock('add_transaction', income(own.id, id, '0.5'))
    await mock('add_transaction', income(own.id, id, '5', 'QQQ'))
    const cost = (await mock('get_payment_cost', { txId: id })) as PaymentCost
    expect(cost.charged).toBe('36')
    expect(cost.cashback_unrated).toBe(1)
    expect(cost.back.paid).toBe('0.5')
    expect(Number(cost.loss?.total.paid)).toBeCloseTo(36 - Number(cost.fair), 6)
    expect(cost.net.paid).toBe('35.5')
    const noReceipt = pay(own.id, '5', { amount: '1', currency: 'thb' })
    const plain = (await mock('add_transaction', {
      input: { ...noReceipt.input, common: { ...noReceipt.input.common, receipt: undefined } },
    })) as Transaction
    expect(await mock('get_payment_cost', { txId: txIdOf(plain) })).toBeNull()
    expect((await refusal(() => mock('get_payment_cost', { txId: 'nobody' })))?.code).toBe('MISSING')
  })
})
