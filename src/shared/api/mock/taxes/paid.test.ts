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

const vat = (amount: string, kind: PurchaseTaxKind = 'vat'): PurchaseTax => ({
  kind,
  label: kind === 'vat' ? 'VAT' : 'Service',
  amount,
  basis: 'included',
})

const payment = (storeId: string, day: string, tax: TxTax | undefined, receipt?: ReceiptAmount) => ({
  input: {
    type: 'payment',
    common: {
      timestamp: `${day}T09:00:00Z`,
      comment: 'lunch',
      categories: ['groceries'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      tax,
      receipt,
    },
    store_id: storeId,
    asset: USD,
    amount: '36',
    fee: null,
    to: null,
    details: {},
  },
})

describe('M3 purchase taxes and the taxes report in the mock', () => {
  const card = newStore('Карта налоги', 'bank', '#facc15')
  mockStores.push(card)

  it('keeps the purchase taxes on a payment and stores no empty tax', async () => {
    const stored = (await mock(
      'add_transaction',
      payment(card.id, '2024-01-05', { purchase: [vat('2')] }),
    )) as Transaction
    if (!('payment' in stored)) throw new Error('not a payment')
    expect(stored.payment.meta.tax?.purchase).toEqual([vat('2')])
    const empty = (await mock('add_transaction', payment(card.id, '2024-01-05', { purchase: [] }))) as Transaction
    if (!('payment' in empty)) throw new Error('not a payment')
    expect('tax' in empty.payment.meta).toBe(false)
  })

  it('refuses a sum over the total, a negative amount and a non-payment like the core', async () => {
    const before = mockTransactions.length
    const over = payment(card.id, '2024-01-05', { purchase: [vat('20'), vat('17')] })
    expect((await refusal(() => mock('add_transaction', over)))?.code).toBe('INVALID_INPUT')
    const negative = payment(card.id, '2024-01-05', { purchase: [vat('-1')] })
    expect((await refusal(() => mock('add_transaction', negative)))?.code).toBe('INVALID_INPUT')
    expect(mockTransactions.length).toBe(before)
  })

  it('the report sums a period, keeps the service charge out of the total and cuts by dates', async () => {
    await mock('add_transaction', payment(card.id, '2023-03-05', { purchase: [vat('2'), vat('3', 'service_charge')] }))
    await mock('add_transaction', payment(card.id, '2023-04-05', { purchase: [vat('4')] }))
    const march = (await mock('get_taxes_paid', {
      from: '2023-03-01',
      to: '2023-03-31',
      currency: 'usd',
    })) as TaxesPaidReport
    expect(march.total).toBe('2')
    expect(march.rows.map((row) => [row.kind, row.in_total])).toEqual([
      ['vat', true],
      ['service_charge', false],
    ])
    expect(march.by_month).toEqual([{ month: '2023-03', amount: '2' }])
    const both = (await mock('get_taxes_paid', {
      from: '2023-03-01',
      to: '2023-04-30',
      currency: 'usd',
    })) as TaxesPaidReport
    expect(both.total).toBe('6')
    expect(both.rows[0].operations).toBe(2)
  })

  it('refuses a bad period', async () => {
    const bad = await refusal(() => mock('get_taxes_paid', { from: 'x', to: '2023-03-31' }))
    expect(bad?.code).toBe('INVALID_INPUT')
  })
})
