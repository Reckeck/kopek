import { beforeAll, describe, expect, it } from 'vitest'

import { mockTransactions } from './demo'
import { mock } from './dispatch'

const RUB: AssetIdent = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: 'fiat', contract: null }
const month = (() => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
})()
const read = async (asked = month) =>
  (await mock('get_personal_inflation', { input: { month: asked } })) as PersonalInflation

describe('purchase-items W3 in the mock, like the core', () => {
  let rub: PersonalInflationCurrency

  beforeAll(async () => {
    rub = (await read()).currencies[0]
  })

  it('shows an index over the demo year with risers, a faller and a product left out', () => {
    expect(rub.currency).toBe('rub')
    const figure = rub.figure as PersonalInflationFigure
    expect(figure.points.length).toBeGreaterThanOrEqual(11)
    expect(figure.points[0].index).toBe('100')
    expect(Number(figure.change_pct)).toBeGreaterThan(5)
    const changes = Object.fromEntries(figure.products.map((row) => [row.name, Number(row.change_pct)]))
    expect(changes['Кофе в зёрнах']).toBeGreaterThan(20)
    expect(changes['Молоко 3,2%']).toBeGreaterThan(5)
    expect(changes['Рис басмати']).toBeLessThan(0)
    expect(rub.left_out).toEqual([expect.objectContaining({ name: 'Сахар', reason: 'no_quantity', counted: false })])
    expect(rub.official?.currency).toBe('rub')
    expect(Number(figure.covered_pct)).toBeLessThan(100)
  })

  it('adds the contributions up over one set of products', () => {
    const figure = rub.figure as PersonalInflationFigure
    const total = figure.products.reduce((sum, row) => sum + Number(row.contribution), 0)
    expect(figure.same_products).toBe(true)
    expect(total).toBeCloseTo(Number(figure.change_pct), 2)
  })

  it('never names more than was paid', () => {
    for (const tx of mockTransactions) {
      if (!('payment' in tx) || !tx.payment.meta.items?.length) continue
      const named = tx.payment.meta.items.reduce((sum, line) => sum + Number(line.price), 0)
      expect(named).toBeLessThanOrEqual(Number(tx.payment.meta.receipt?.amount ?? tx.payment.amount))
    }
  })

  it('keeps another currency apart and counts the numbers of the core', async () => {
    const ids: string[] = []
    for (const name of ['Том-ям', 'Манго', 'Лапша'])
      ids.push(((await mock('create_product', { input: { name } })) as Product).id)
    const store = ((await mock('list_stores')) as Store[]).find((entry) => entry.kind === 'cash') as Store
    const buy = (at: string, prices: number[]) =>
      mock('add_transaction', {
        input: {
          type: 'payment',
          common: {
            timestamp: `${at}-10T09:00:00Z`,
            comment: '',
            categories: ['groceries'],
            flow_id: null,
            contact_id: null,
            price_usd: null,
            fx_override: null,
            price: null,
            price_currency: null,
            receipt: { amount: '1000', currency: 'thb', estimated: false },
            items: prices.map((price, at) => ({ title: '', price: String(price), product_id: ids[at] })),
          },
          store_id: store.id,
          asset: RUB,
          amount: '1',
          fee: null,
          to: null,
          details: {},
        },
      })
    await buy('2026-01', [100, 50, 50])
    await buy('2026-04', [120, 40, 70])
    const answer = await read('2026-11')
    expect(answer.window_start).toBe('2025-11')
    const figure = answer.currencies.find((entry) => entry.currency === 'thb')?.figure
    // The core's hand-computed case: the basket costs 400; +40, −20 and +40.
    expect(figure).toMatchObject({ first_month: '2026-01', last_month: '2026-04', span_months: 3, change_pct: '15' })
    expect(figure?.products.map((row) => row.contribution)).toEqual(['10', '10', '-5'])
  })

  it('leaves a wrong quantity out with its line, and the whole product when nobody can tell', async () => {
    const id = ((await mock('create_product', { input: { name: 'Рамен', unit: 'г' } })) as Product).id
    const other = ((await mock('create_product', { input: { name: 'Удон', unit: 'кг' } })) as Product).id
    const store = ((await mock('list_stores')) as Store[]).find((entry) => entry.kind === 'cash') as Store
    const item = (price: string, quantity: string, product = id) => ({
      title: '',
      price,
      quantity,
      product_id: product,
    })
    const buy = (at: string, items: PurchaseItem[]) =>
      mock('add_transaction', {
        input: {
          type: 'payment',
          common: {
            timestamp: `${at}-10T09:00:00Z`,
            comment: '',
            categories: ['groceries'],
            flow_id: null,
            contact_id: null,
            price_usd: null,
            fx_override: null,
            price: null,
            price_currency: null,
            receipt: { amount: '1000', currency: 'thb', estimated: false },
            items,
          },
          store_id: store.id,
          asset: RUB,
          amount: '1',
          fee: null,
          to: null,
          details: {},
        },
      })
    await buy('2026-01', [item('0.02', '500'), item('0.02', '500'), item('90', '1'), item('100', '1', other)])
    await buy('2026-01', [item('90', '900', other)])
    await buy('2026-04', [item('0.03', '500'), item('100', '1', other)])
    const thb = (await read('2026-11')).currencies.find((entry) => entry.currency === 'thb')
    expect(thb?.left_out.map((row) => [row.name, row.reason, row.lines, row.counted])).toEqual([
      ['Рамен', 'suspect', 1, true],
      ['Удон', 'suspect', 3, false],
    ])
    const row = thb?.figure?.products.find((entry) => entry.product_id === id)
    expect([row?.first_price, row?.last_price, row?.change_pct]).toEqual(['0.00004', '0.00006', '50'])
  })

  it('refuses a bad month', async () => {
    await expect(read('November')).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
