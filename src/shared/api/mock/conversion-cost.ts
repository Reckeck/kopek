/** The cost of one payment in another currency in the mock (card-fx D5): the one formula the card
 * (`get_payment_cost`) and the conversion report share. Mirrors `crates/money/src/payment_cost.rs`. The mock has one rate
 * per currency, so everything is valued at today's rate where the core uses the rate of the operation's moment. */

import { priceOf, mockTransactions } from './demo'
import { awaitedFor, linkedIncomes } from './planning/cashback-link'
import { mockExpected } from './planning/expected'

const RATE_PLACES = 8
const round = (value: number, places = RATE_PLACES) => Number(value.toFixed(places))
export const text = (value: number) => String(round(value))

/** Units of `to` per one unit of `from` in the mock's single rate table; `null` without a rate. */
export function rateOf(from: string, to: string): number | null {
  if (from.toLowerCase() === to.toLowerCase()) return 1
  const source = priceOf(from)
  const target = priceOf(to)
  return source > 0 && target > 0 ? source / target : null
}

/** The numbers of one payment with a receipt: the one formula the card (`get_payment_cost`) and the report share. */
export interface Cost {
  txId: string
  storeId: string
  timestamp: string
  price: number
  priceCurrency: string
  paidAsset: string
  amount: number
  fee: number
  charged: number
  estimated: boolean
  /** Price currency per paid unit at the market; `null` without a rate. */
  market: number | null
  /** What the price is worth in the paid asset at the market. */
  fair: number | null
  /** The loss in the paid asset; `null` without a market rate or when the fee cannot be valued. */
  lossPaid: number | null
  back: number
  awaited: number
  unrated: number
}

/** `payment_cost` of a payment with a receipt. */
export function costOf(tx: Transaction): Cost | null {
  if (!('payment' in tx)) return null
  const { payment } = tx
  const receipt = payment.meta.receipt
  if (!receipt) return null
  const paidAsset = payment.asset.symbol
  const feeRate = payment.fee ? rateOf(payment.fee.asset.symbol, paidAsset) : 0
  const fee = payment.fee && feeRate ? Number(payment.fee.amount) * feeRate : 0
  const charged = Number(payment.amount) + fee
  if (!(charged > 0)) return null
  const priceCurrency = receipt.currency.trim().toLowerCase()
  const price = Number(receipt.amount)
  const rate = rateOf(paidAsset, priceCurrency)
  const market = rate !== null && rate > 0 ? round(rate) : null
  const fair = market === null ? null : price / market
  const feeKnown = !payment.fee || feeRate !== null
  let unrated = 0
  const valued = (amount: string, symbol: string) => {
    const unit = rateOf(symbol, paidAsset)
    if (unit === null) unrated += 1
    return unit === null ? 0 : Number(amount) * unit
  }
  const back = linkedIncomes(mockTransactions, payment.meta.id).reduce(
    (sum, income) => ('topup' in income ? sum + valued(income.topup.amount, income.topup.asset.symbol) : sum),
    0,
  )
  const awaited = awaitedFor(mockExpected, payment.meta.id).reduce(
    (sum, item) => sum + valued(item.amount, item.asset.symbol),
    0,
  )
  return {
    txId: payment.meta.id,
    storeId: payment.store_id,
    timestamp: payment.meta.timestamp,
    price,
    priceCurrency,
    paidAsset,
    amount: Number(payment.amount),
    fee,
    charged,
    estimated: Boolean(receipt.estimated),
    market,
    fair,
    lossPaid: fair !== null && feeKnown ? charged - fair : null,
    back,
    awaited,
    unrated,
  }
}

const dual = (paid: number, market: number | null): Dual => ({
  paid: text(paid),
  ...(market === null ? {} : { price: text(paid * market) }),
})

/** `get_payment_cost`: the whole cost of one payment, both sides of every figure. */
export function costView(cost: Cost): PaymentCost {
  const { market, fair, lossPaid } = cost
  return {
    price: text(cost.price),
    price_currency: cost.priceCurrency,
    paid_asset: cost.paidAsset,
    amount: text(cost.amount),
    fee: text(cost.fee),
    charged: text(cost.charged),
    ...(cost.price > 0 ? { effective: text(cost.price / cost.charged) } : {}),
    ...(market === null ? {} : { market: text(market) }),
    estimated: cost.estimated,
    ...(fair === null ? {} : { fair: text(fair) }),
    ...(lossPaid === null || fair === null
      ? {}
      : {
          loss: {
            total: dual(lossPaid, market),
            fee: dual(cost.fee, market),
            rate: dual(lossPaid - cost.fee, market),
            percent: text((lossPaid / fair) * 100),
          },
        }),
    back: dual(cost.back, market),
    awaited: dual(cost.awaited, market),
    net: dual(cost.charged - cost.back, market),
    ...(lossPaid === null ? {} : { net_loss: dual(lossPaid - cost.back, market) }),
    cashback_unrated: cost.unrated,
  }
}

/** The report's figures of a measured payment, in the price currency. */
export function measuredOf(cost: Cost) {
  if (cost.market === null || cost.lossPaid === null || cost.fair === null) return null
  return {
    loss: cost.lossPaid * cost.market,
    percent: (cost.lossPaid / cost.fair) * 100,
    cashback: cost.back * cost.market,
    netLoss: (cost.lossPaid - cost.back) * cost.market,
  }
}
