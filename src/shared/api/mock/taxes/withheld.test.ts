import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions, newStore } from '../demo'
import { mock } from '../dispatch'

const USD: AssetIdent = { symbol: 'USD', name: 'US Dollar', coingecko_id: null, chain: 'fiat', contract: null }
const refusal = async (call: () => Promise<unknown>) => {
  try {
    await call()
    return null
  } catch (error) {
    return error as { code: string; message: string }
  }
}

const withheld = (amount: string, kind: WithheldKind = 'income_tax'): TxTax => ({ withheld: { amount, kind } })

const operation = (type: 'topup' | 'payment', storeId: string, category: string, amount: string, tax?: TxTax) => ({
  input: {
    type,
    common: {
      timestamp: '2022-06-05T09:00:00Z',
      comment: '',
      categories: [category],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      tax,
    },
    store_id: storeId,
    asset: USD,
    amount,
    fee: null,
    details: {},
    ...(type === 'topup' ? { from: null, parts: [] } : { to: null }),
  },
})

describe('M4 the tax withheld from an income in the mock', () => {
  const card = newStore('Карта удержано', 'bank', '#a3e635')
  mockStores.push(card)

  it('keeps the withheld tax on an income and leaves the booked amount as it arrived', async () => {
    const stored = (await mock(
      'add_transaction',
      operation('topup', card.id, 'salary', '870', withheld('130')),
    )) as Transaction
    if (!('topup' in stored)) throw new Error('not an income')
    expect(stored.topup.amount).toBe('870')
    expect(stored.topup.meta.tax?.withheld).toEqual({ amount: '130', kind: 'income_tax' })
  })

  it('refuses it on a payment, outside an income category and when negative, like the core', async () => {
    const before = mockTransactions.length
    const onPayment = operation('payment', card.id, 'groceries', '10', withheld('1'))
    expect((await refusal(() => mock('add_transaction', onPayment)))?.code).toBe('INVALID_INPUT')
    const wrongCategory = operation('topup', card.id, 'groceries', '10', withheld('1'))
    expect((await refusal(() => mock('add_transaction', wrongCategory)))?.code).toBe('INVALID_INPUT')
    const negative = operation('topup', card.id, 'salary', '10', withheld('-1'))
    expect((await refusal(() => mock('add_transaction', negative)))?.code).toBe('INVALID_INPUT')
    expect(mockTransactions.length).toBe(before)
  })

  it('the month summary reads the net and carries the tax beside it', async () => {
    const june = (await mock('get_month_summary', { month: '2022-06', basis: 'money_date' })) as MonthSummary
    expect(june.income).toBe('870')
    expect(june.withheld).toBe('130')
  })

  it('the taxes report counts the withheld income and dividend tax on their own rows', async () => {
    await mock('add_transaction', operation('topup', card.id, 'dividends', '85', withheld('15', 'dividend_tax')))
    const report = (await mock('get_taxes_paid', {
      from: '2022-06-01',
      to: '2022-06-30',
      currency: 'usd',
    })) as TaxesPaidReport
    expect(report.total).toBe('145')
    expect(report.rows.map((row) => [row.kind, row.amount])).toEqual([
      ['income_tax', '130'],
      ['dividend_tax', '15'],
    ])
  })
})
