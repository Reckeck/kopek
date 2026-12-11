/**
 * The card purchases of the crypto module in the mock (card-fx D12-D20): what a purchase is after the user's say
 * (the source's, the user's price laid over it, or the user's alone on an outgoing move), the categories the budget
 * would use, and the payment the core derives from it for spending. Mirrors `crates/money/src/crypto_attach.rs` and
 * `crypto_purchases.rs`. It fakes: one rate per currency (today's, not the operation's moment), no cashback, and a
 * small MCC table instead of the core's.
 */

import { costOf, costView, text } from './conversion-cost'
import type { MockEvent } from './crypto-operations-seed'
import { priceOf } from './prices'

export const attachments = new Map<string, AttachedPurchase>()

/** What the operations mock knows about the user's corrections; set once by it, read here. */
export const overrides = {
  hidden: (_id: string): boolean => false,
  categories: (_id: string): string[] => [],
}

/** Coins the core values at one dollar without a price (`is_usd_stablecoin`). */
const USD_STABLES = new Set(['USDT', 'USDC'])

const MCC_GUESS: readonly [number, number, string][] = [
  [5411, 5499, 'groceries'],
  [5811, 5814, 'food_delivery'],
  [7832, 7841, 'entertainment'],
]

export interface EffectivePurchase {
  purchase: CryptoPurchase
  priceFromUser: boolean
  shopFromUser: boolean
}

/** A plain transfer that only sends coins out: the moves a purchase can be attached to. */
export const isOutgoingMove = (event: MockEvent): boolean =>
  !event.own &&
  event.kind === 'transfer' &&
  !event.card &&
  (event.legs ?? [event]).every((leg) => leg.direction === 'out')

export const canAttach = (event: MockEvent): boolean => Boolean(event.card) || isOutgoingMove(event)

export function effectiveOf(event: MockEvent): EffectivePurchase | undefined {
  const user = attachments.get(event.id)
  if (!user) return event.card ? { purchase: event.card, priceFromUser: false, shopFromUser: false } : undefined
  if (!event.card && !isOutgoingMove(event)) return undefined
  const shopFromUser = Boolean(user.shop)
  return {
    purchase: {
      ...event.card,
      price: user.price,
      price_currency: user.price_currency,
      shop: shopFromUser ? user.shop : event.card?.shop,
      state: event.card?.state ?? 'cleared',
    },
    priceFromUser: true,
    shopFromUser,
  }
}

/** The user's own, else the shop's last the user gave, else the MCC guess (D15), and whether it was guessed. */
export function categoriesOf(event: MockEvent): { categories: string[]; guessed: boolean } {
  const own = overrides.categories(event.id)
  const given = own.length ? own : (event.givenCategories ?? [])
  if (given.length) return { categories: given, guessed: false }
  const code = Number(effectiveOf(event)?.purchase.mcc)
  const guess = MCC_GUESS.find(([first, last]) => code >= first && code <= last)?.[2]
  return { categories: guess ? [guess] : [], guessed: Boolean(guess) }
}

export function rowPurchase(event: MockEvent): CryptoOpPurchase | undefined {
  const effective = effectiveOf(event)
  if (!effective) return undefined
  const { purchase } = effective
  return {
    shop: purchase.shop,
    price: purchase.price,
    price_currency: purchase.price_currency,
    state: purchase.state,
    city: purchase.city,
    categories_guessed: categoriesOf(event).guessed,
    attached: effective.priceFromUser,
  }
}

const dollars = (event: MockEvent, direction: 'in' | 'out'): number | null => {
  let total = 0
  for (const leg of (event.legs ?? [event]).filter((entry) => entry.direction === direction)) {
    const unit = USD_STABLES.has(leg.symbol) ? 1 : priceOf(leg.symbol)
    if (!(unit > 0)) return null
    total += Number(leg.amount) * unit
  }
  return total
}

const USD: AssetRef = {
  symbol: 'USD',
  name: 'US Dollar',
  coingecko_id: null,
  chain: null,
  contract: null,
  quote: 'USD',
}

/** The payment the core derives for spending from a purchase that counts; `undefined` when it does not. */
export function derivedPayment(event: MockEvent, storeId: string): Transaction | undefined {
  const effective = effectiveOf(event)
  if (!effective || overrides.hidden(event.id)) return undefined
  const { purchase } = effective
  const refund = purchase.state === 'refund'
  const coins = dollars(event, refund ? 'in' : 'out')
  if (!coins) return undefined
  const fee = refund ? 0 : Number(purchase.fee ?? 0)
  const price = Number(purchase.price ?? 0)
  const currency = (purchase.price_currency ?? '').trim().toLowerCase()
  const receipt =
    price > 0 && currency && currency !== 'usd' ? { amount: text(price), currency, estimated: false } : undefined
  const meta = {
    id: event.id,
    timestamp: event.time,
    comment: '',
    categories: categoriesOf(event).categories,
    flow_id: null,
    contact_id: null,
    origin: 'manual',
    ...(receipt ? { receipt } : {}),
  }
  const payment = {
    meta,
    store_id: storeId,
    asset: USD,
    amount: text(Math.max(coins - fee, 0)),
    fee: fee > 0 ? { asset: USD, amount: text(fee), price: {} } : null,
    to: null,
    details: {},
    price: {},
  }
  return { payment } as unknown as Transaction
}

export function detailPurchase(event: MockEvent, storeId: string): CryptoPurchaseDetail | undefined {
  const effective = effectiveOf(event)
  if (!effective) return undefined
  const { purchase } = effective
  const payment = derivedPayment(event, storeId)
  const cost = payment ? costOf(payment) : null
  const { categories, guessed } = categoriesOf(event)
  return {
    price: purchase.price,
    price_currency: purchase.price_currency,
    price_source: effective.priceFromUser ? 'user' : 'source',
    network_amount: purchase.network_amount,
    fee: purchase.fee,
    charged: purchase.charged,
    charged_currency: purchase.charged_currency,
    shop: purchase.shop,
    shop_source: effective.shopFromUser ? 'user' : 'source',
    country: purchase.country,
    city: purchase.city,
    mcc: purchase.mcc,
    points: purchase.points,
    state: purchase.state,
    cost: cost ? costView(cost) : undefined,
    categories,
    categories_guessed: guessed,
    counted: overrides.hidden(event.id) ? 'hidden' : payment ? 'yes' : 'no_value',
  }
}
