/** Cashback in the mock (receipt-tax-cashback M2): the rule, the proposal, the booking against a purchase, the card's
 * numbers. Mirrors `crates/money/src/cashback/*` and `crates/usecases/src/usecases/money/cashback_*.rs`. */

import { countedKeys } from '../category-count'
import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockCheckTransaction } from '../core-rules'
import { mockBalanceOf, mockPush, mockStores, mockTransactions, priceOf } from '../demo'
import { mockCategories, mockTransactionFrom } from '../ledger'
import { mockAppSettings } from '../vault-data'
import { txId, txMeta } from '@/shared/lib/transactions'
import { receiptOverride } from '@/shared/lib/receipt'
import { CASHBACK_CATEGORY, awaitedFor, linkedIncomes, purchaseOf, ruleOwnerOf } from './cashback-link'
import { expectedCommands, expectedView, mockExpected } from './expected'
import { fail } from './state'

const DEFAULT_DELAY_DAYS = 14
const WINDOW_SLACK_DAYS = 5
const DAY = 86_400_000

const round = (value: number, places: number) => Number(value.toFixed(places))
const placesOf = (asset: AssetRef) => (asset.chain === 'fiat' ? 2 : 8)
const worth = (amount: number, symbol: string, currency: string) =>
  (amount * priceOf(symbol)) / (priceOf(currency) || 1)
const day = (stamp: string, plus: number) => new Date(Date.parse(stamp) + plus * DAY).toISOString().slice(0, 10)

/** V17: percent 0..100, caps not negative, the pay account own and live. */
function checkRule(rule: CashbackRule) {
  if (!(Number(rule.percent) >= 0 && Number(rule.percent) <= 100))
    fail('the cashback percent must be between 0 and 100')
  for (const cap of [rule.per_operation_cap, rule.per_month_cap, rule.min_purchase])
    if (cap != null && Number(cap) < 0) fail('a cap must not be negative')
  if (rule.pay_store_id && !mockStores.some((store) => store.id === rule.pay_store_id && !store.archived))
    fail('the cashback must be paid to one of your accounts')
}

/** What the purchases of this rule's card in the purchase's month already earned, in the paid asset. */
function earnedInMonth(ownerId: string, stamp: string, symbol: string, editing: string | undefined): number {
  const month = stamp.slice(0, 7)
  let earned = 0
  for (const tx of mockTransactions) {
    const id = txId(tx)
    if (!('payment' in tx) || id === editing || !txMeta(tx).timestamp.startsWith(month)) continue
    if (ruleOwnerOf(mockStores, tx.payment.store_id)?.id !== ownerId) continue
    for (const income of linkedIncomes(mockTransactions, id))
      if ('topup' in income) earned += worth(Number(income.topup.amount), income.topup.asset.symbol, symbol)
    for (const item of awaitedFor(mockExpected, id)) earned += worth(Number(item.amount), item.asset.symbol, symbol)
  }
  return earned
}

export function proposeCashback(input: ProposeCashbackInput): CashbackProposal | null {
  const owner = ruleOwnerOf(mockStores, input.store_id)
  const rule = owner?.cashback
  const amount = Number(input.amount)
  if (!owner || !rule || !(Number(rule.percent) > 0) || !(amount > 0)) return null
  if (rule.min_purchase != null && amount < Number(rule.min_purchase)) return null
  const counted = countedKeys(input.categories, mockCategories)
  if (rule.excluded_categories?.some((key) => counted.includes(key))) return null
  const stamp = input.timestamp ?? new Date().toISOString()
  let cashback = round((amount * Number(rule.percent)) / 100, placesOf(input.asset))
  let cappedBy: CashbackCap | undefined
  if (rule.per_operation_cap != null && cashback > Number(rule.per_operation_cap)) {
    cashback = Number(rule.per_operation_cap)
    cappedBy = 'per_operation'
  }
  if (rule.per_month_cap != null) {
    const left = Math.max(
      0,
      Number(rule.per_month_cap) - earnedInMonth(owner.id, stamp, input.asset.symbol, input.editing_tx_id),
    )
    if (cashback > left) {
      cashback = left
      cappedBy = 'per_month'
    }
  }
  const target = rule.pay_asset ?? input.asset
  const known = Boolean(priceOf(input.asset.symbol) && priceOf(target.symbol))
  const payAsset = known ? target : input.asset
  const payAmount = known ? round(worth(cashback, input.asset.symbol, target.symbol), placesOf(target)) : cashback
  const delay = rule.delay_days ?? 0
  return {
    amount_in_paid_asset: String(cashback),
    amount: String(payAmount),
    asset: payAsset,
    store_id: rule.pay_store_id ?? input.store_id,
    ...(delay > 0
      ? {
          expected_window: {
            earliest: day(stamp, delay - WINDOW_SLACK_DAYS),
            latest: day(stamp, delay + WINDOW_SLACK_DAYS),
          },
        }
      : {}),
    ...(cappedBy ? { capped_by: cappedBy } : {}),
    no_rate: !known,
  }
}

function checkBooking(booking: CashbackBooking) {
  if (!(Number(booking.amount) > 0)) fail('the cashback must be above zero')
  if (!mockStores.some((store) => store.id === booking.store_id && !store.archived))
    fail('the cashback must arrive on one of your accounts')
}

/** The income an arrived cashback becomes: category `cashback`, linked to the purchase, attributed to the card. */
function arrivedIncome(purchase: Transaction, booking: CashbackBooking, at: string | null): TransactionInput {
  return {
    type: 'topup',
    common: {
      timestamp: at,
      comment: '',
      categories: [CASHBACK_CATEGORY],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      cashback_for: txId(purchase),
    },
    store_id: booking.store_id,
    asset: booking.asset as unknown as AssetIdent,
    amount: booking.amount,
    fee: null,
    from: null,
    details: { source_store_id: 'payment' in purchase ? purchase.payment.store_id : undefined } as KindDetails,
  }
}

async function bookFor(
  purchase: Transaction,
  booking: CashbackBooking,
  arrivedAt: string | null,
  purchaseCreated: boolean,
): Promise<CashbackBooked> {
  checkBooking(booking)
  const purchaseId = txId(purchase)
  if (booking.arrived) {
    const tx = mockPush(
      mockTransactionFrom(arrivedIncome(purchase, booking, arrivedAt), priceOf, undefined, mockBalanceOf),
    )
    return { purchase_id: purchaseId, purchase_created: purchaseCreated, transaction: tx }
  }
  const delay =
    ruleOwnerOf(mockStores, 'payment' in purchase ? purchase.payment.store_id : '')?.cashback?.delay_days ||
    DEFAULT_DELAY_DAYS
  const stamp = txMeta(purchase).timestamp
  const expected = (await expectedCommands.create_expected({
    cmd: 'create_expected',
    args: {},
    body: {
      kind: 'income',
      to_store_id: booking.store_id,
      asset: booking.asset,
      amount: booking.amount,
      earliest: booking.earliest ?? day(stamp, delay - WINDOW_SLACK_DAYS),
      latest: booking.latest ?? day(stamp, delay + WINDOW_SLACK_DAYS),
      reserve: false,
      purchase_tx_id: purchaseId,
      note: '',
    } satisfies ExpectedInput,
  })) as ExpectedItem
  return { purchase_id: purchaseId, purchase_created: purchaseCreated, expected }
}

/** The purchase's value in `currency`: the receipt amount when it is in that currency, else the paid amount. */
function spentIn(purchase: Transaction, currency: string): number {
  if (!('payment' in purchase)) return 0
  const receipt = receiptOverride(purchase.payment.meta.receipt, currency.toUpperCase())
  if (receipt !== null) return Number(receipt)
  return worth(Number(purchase.payment.amount), purchase.payment.asset.symbol, currency)
}

export function purchaseCashback(ids: string[]): PurchaseCashbackView[] {
  const currency = mockAppSettings.base_currency.toUpperCase()
  const today = new Date().toISOString().slice(0, 10)
  return ids.flatMap((id) => {
    const purchase = purchaseOf(mockTransactions, id)
    if (!purchase) return []
    const confirmed = linkedIncomes(mockTransactions, id).flatMap((income) =>
      'topup' in income
        ? [
            {
              tx_id: txId(income),
              amount: income.topup.amount,
              asset: income.topup.asset,
              value: String(worth(Number(income.topup.amount), income.topup.asset.symbol, currency)),
            },
          ]
        : [],
    )
    const spent = spentIn(purchase, currency)
    const back = confirmed.reduce((sum, income) => sum + Number(income.value), 0)
    return [
      {
        tx_id: id,
        currency,
        spent: String(spent),
        back: String(back),
        net: String(Math.max(0, spent - back)),
        confirmed,
        expected: awaitedFor(mockExpected, id).map((item) => expectedView(item, today)),
      } satisfies PurchaseCashbackView,
    ]
  })
}

export function removeBooking(booked: CashbackBooked) {
  const gone = (id: string) => {
    const index = mockTransactions.findIndex((tx) => txId(tx) === id)
    if (index >= 0) mockTransactions.splice(index, 1)
  }
  if (booked.transaction) gone(txId(booked.transaction))
  if (booked.expected) {
    const index = mockExpected.findIndex((item) => item.id === booked.expected?.id)
    if (index >= 0) mockExpected.splice(index, 1)
  }
  if (booked.purchase_created) gone(booked.purchase_id)
}

export const cashbackCommands: MockCommands = {
  set_cashback_rule: ({ body }) => {
    const input = body as SetCashbackRuleInput
    const store = mockStores.find((entry) => entry.id === input.store_id) ?? fail('store', 'MISSING')
    if (input.rule) checkRule(input.rule)
    if (input.rule) store.cashback = input.rule
    else delete store.cashback
    return resolve(store)
  },
  propose_cashback: ({ body }) => resolve(proposeCashback(body as ProposeCashbackInput)),
  get_purchase_cashback: ({ args }) => resolve(purchaseCashback((args?.txIds ?? []) as string[])),
  book_cashback: async ({ body }) => {
    const input = body as BookCashbackInput
    const purchase =
      purchaseOf(mockTransactions, input.purchase_id) ?? fail(`purchase ${input.purchase_id}`, 'NOT_FOUND')
    return resolve(await bookFor(purchase, input.booking, null, false))
  },
  add_purchase_with_cashback: async ({ body }) => {
    const input = body as AddPurchaseWithCashbackInput
    if (input.cashback) checkBooking(input.cashback)
    const built = mockTransactionFrom(input.transaction, priceOf, undefined, mockBalanceOf)
    mockCheckTransaction(built)
    const purchase = mockPush(built)
    if (!input.cashback) return resolve({ purchase } satisfies PurchaseWithCashback)
    const booked = await bookFor(purchase, input.cashback, txMeta(purchase).timestamp, true)
    return resolve({ purchase, booked } satisfies PurchaseWithCashback)
  },
  undo_cashback_booking: ({ args }) => {
    removeBooking(args?.booked as CashbackBooked)
    return resolve({})
  },
  unlink_cashback: ({ args }) => {
    const tx =
      mockTransactions.find((entry) => txId(entry) === String(args?.txId) && 'topup' in entry) ??
      fail('income', 'NOT_FOUND')
    delete txMeta(tx).cashback_for
    return resolve(tx)
  },
}
