/**
 * Commands: the card purchases of the crypto module (card-fx D18, D20). Attaching a purchase changes the user's
 * correction only, never the event; the drill-down lists what the mock's spending would count.
 */

import { rateOf } from './conversion-cost'
import { attachments, canAttach, categoriesOf, derivedPayment, effectiveOf } from './card-purchases'
import { resolve } from './core'
import type { MockCommands } from './core'
import { allEvents, cardStoreId } from './commands-crypto-operations'
import { localDay } from './analytics/flows'
import { mockCategories } from './ledger'
import { mockAppSettings, mockSettings } from './vault-data'
import { mockStores } from './demo'

const MAX_TEXT = 200
const MAX_CURRENCY = 16
const reject = (code: string, message: string) => Promise.reject({ code, message })

const isDay = (raw: string) => /^\d{4}-\d{2}-\d{2}$/.test(raw)

const covers = (categories: string[], key: string) =>
  categories.some((own) => own === key || mockCategoryParent(own) === key)
const mockCategoryParent = (key: string) => mockCategories.find((entry) => entry.key === key)?.parent

/** Every purchase the mock's spending counts, newest first, valued in the budget currency and the base one. */
export function mockPurchaseRows(): CardPurchaseRow[] {
  const currency = (mockSettings.budget_currency || mockAppSettings.base_currency).toLowerCase()
  const base = mockAppSettings.base_currency.toLowerCase()
  const toBudget = rateOf('USD', currency)
  const toBase = rateOf('USD', base)
  const store = mockStores.find((entry) => entry.id === cardStoreId())
  const rows: CardPurchaseRow[] = []
  for (const event of allEvents()) {
    const effective = effectiveOf(event)
    const payment = derivedPayment(event, cardStoreId())
    if (!effective || !payment || !('payment' in payment)) continue
    const { categories, guessed } = categoriesOf(event)
    const refund = effective.purchase.state === 'refund'
    const spent = (refund ? -1 : 1) * (Number(payment.payment.amount) + Number(payment.payment.fee?.amount ?? 0))
    const valued = (rate: number | null) => (rate === null ? undefined : String(Math.round(spent * rate * 100) / 100))
    rows.push({
      event_id: event.id,
      time: event.time,
      day: localDay(event.time),
      store_id: payment.payment.store_id,
      store_name: store?.name ?? '',
      shop: effective.purchase.shop,
      city: effective.purchase.city,
      categories,
      categories_guessed: guessed,
      price: effective.purchase.price,
      price_currency: effective.purchase.price_currency,
      value: valued(toBudget),
      currency,
      value_base: valued(toBase),
      refund,
      state: effective.purchase.state,
    })
  }
  return rows.sort((left, right) => right.time.localeCompare(left.time) || right.event_id.localeCompare(left.event_id))
}

/** Whether a row of the mock is a category's or one of its subcategories'. */
export const mockCovers = (categories: string[], key: string) => covers(categories, key)

export const cryptoPurchasesCommands: MockCommands = {
  set_crypto_purchase: ({ body }) => {
    const input = body as unknown as CryptoSetPurchaseInput
    const event = allEvents().find((entry) => entry.id === input.event_id)
    if (!event) return reject('NOT_FOUND', `operation ${input.event_id}`)
    const next = input.purchase
    if (next) {
      const currency = next.price_currency.trim().toUpperCase()
      const shop = next.shop?.trim() || undefined
      if (!(Number(next.price) > 0)) return reject('INVALID_INPUT', 'the price of a purchase must be positive')
      if (!currency || currency.length > MAX_CURRENCY)
        return reject('INVALID_INPUT', 'choose the currency of the price')
      if (shop && shop.length > MAX_TEXT) return reject('INVALID_INPUT', 'the shop is too long')
      if (!canAttach(event)) return reject('INVALID_INPUT', 'a purchase can be attached to an outgoing move only')
      attachments.set(event.id, { price: next.price, price_currency: currency, ...(shop ? { shop } : {}) })
    } else attachments.delete(event.id)
    return resolve(null)
  },

  list_card_purchases: ({ body }) => {
    const input = body as unknown as ListCardPurchasesInput
    if (!isDay(input.from) || !isDay(input.to)) return reject('INVALID_INPUT', 'a date must look like YYYY-MM-DD')
    if (input.from > input.to) return reject('INVALID_INPUT', 'the period ends before it starts')
    const store = mockStores.find((entry) => entry.id === (input.store_id ?? cardStoreId()))
    if (input.store_id && !store) return reject('MISSING', `store ${input.store_id}`)
    const rows = mockPurchaseRows().filter((row) => {
      if (row.day < input.from || row.day > input.to) return false
      if (input.store_id && input.store_id !== row.store_id) return false
      if (input.ids && !input.ids.includes(row.event_id)) return false
      if (input.category !== undefined && input.category !== null)
        return input.category === '' ? !row.categories.length : covers(row.categories, input.category)
      return true
    })
    return resolve(rows)
  },
}
