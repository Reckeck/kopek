/** «Закрыть вклад» in the mock (T112): `crates/usecases/src/usecases/planning/deposit_close.rs`. */

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockBalanceOf, mockPush, mockStores, priceOf } from '../demo'
import { mockTransactionFrom } from '../ledger'
import { expectedCommands, mockExpected } from './expected'
import { fail } from './state'

const DAY = 86_400_000
const dayOf = (raw: string) => Date.parse(`${raw.slice(0, 10)}T00:00:00Z`)
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function addMonths(day: string, months: number): string {
  const at = new Date(dayOf(day))
  at.setUTCMonth(at.getUTCMonth() + months)
  return iso(at.getTime())
}

/** Simple interest at the last rate from `from` up to the day before `to`. */
const interest = (balance: number, rate: number, from: string, to: string) =>
  Math.round(((balance * rate) / 100) * (Math.max(0, dayOf(to) - dayOf(from)) / DAY / 365) * 100) / 100

export function depositClosePreview(storeId: string, day = today()): DepositClosePreview {
  const store = mockStores.find((entry) => entry.id === storeId && !entry.archived)
  if (!store) return fail(`store ${storeId}`, 'NOT_FOUND')
  const terms = store.deposit
  if (!terms) return fail('only a deposit is closed')
  const binding = store.binding
  const asset: AssetRef =
    typeof binding === 'object' && 'asset' in binding
      ? binding.asset
      : ({
          symbol: 'RUB',
          name: 'RUB',
          coingecko_id: null,
          chain: 'fiat',
          contract: null,
          quote: 'RUB',
        } as unknown as AssetRef)
  const amount = mockBalanceOf(store.id, asset.symbol)
  const rate = Number(terms.rates.at(-1)?.rate ?? 0)
  const since = terms.opened_at ?? day
  const maturity = terms.opened_at && terms.term_months ? addMonths(terms.opened_at, terms.term_months) : null
  const closing = mockExpected.find(
    (item) =>
      (item.state === 'planned' || item.state === 'in_transit') &&
      item.source &&
      'deposit' in item.source &&
      item.source.deposit.store_id === storeId,
  )
  return {
    store_id: store.id,
    asset,
    amount: String(amount),
    lost_interest: String(interest(amount, rate, since, day)),
    at_term_interest: String(maturity ? interest(amount, rate, since, maturity) : 0),
    maturity,
    closing: Boolean(closing),
    closing_id: closing?.id ?? null,
    partial_withdrawal: Boolean(terms.partial_withdrawal),
  }
}

export const depositCloseCommands: MockCommands = {
  preview_deposit_close: ({ args }) => resolve(depositClosePreview(String(args?.storeId))),
  close_deposit: async ({ body }) => {
    const input = body as CloseDepositInput
    const preview = depositClosePreview(input.store_id)
    if (preview.closing) fail('the deposit is already closing')
    if (!(Number(preview.amount) > 0)) fail('the deposit holds nothing to return')
    const partial = input.early && input.partial ? Number(input.partial) : null
    if (partial !== null && !preview.partial_withdrawal) fail('the deposit does not allow a partial withdrawal')
    if (partial !== null && !(partial > 0 && partial < Number(preview.amount)))
      fail('a partial withdrawal is above zero and below the balance')
    const extra =
      partial !== null ? 0 : input.early ? Number(input.reduced_interest ?? 0) : Number(preview.at_term_interest)
    const item = (await expectedCommands.create_expected({
      cmd: 'create_expected',
      args: undefined,
      body: {
        kind: 'deposit_close',
        from: { store: input.store_id },
        to_store_id: input.to_store_id,
        asset: preview.asset,
        amount: String((partial ?? Number(preview.amount)) + extra),
        earliest: input.earliest,
        latest: input.latest,
        state: input.early ? 'in_transit' : 'planned',
        note: input.note,
      },
    })) as ExpectedItem
    const stored = mockExpected.find((entry) => entry.id === item.id)
    if (stored) stored.source = { deposit: { store_id: input.store_id } }
    return resolve({ ...item, source: { deposit: { store_id: input.store_id } } })
  },
}

/** v34-q6 «Вернуть на вклад»: `crates/usecases/src/usecases/planning/deposit_return.rs`. */
export function depositReturnPreview(expectedId: string, day = today()): DepositReturnPreview {
  const item = mockExpected.find((entry) => entry.id === expectedId)
  if (!item) return fail(`expected ${expectedId}`, 'NOT_FOUND')
  if (!item.source || !('deposit' in item.source)) return fail('only a deposit closing goes back to the deposit')
  if (item.state !== 'planned' && item.state !== 'in_transit') return fail('the closing is no longer open')
  const storeId = item.source.deposit.store_id
  const store = mockStores.find((entry) => entry.id === storeId)
  const rate = Number(store?.deposit?.rates.at(-1)?.rate ?? 0)
  const since = item.created_at.slice(0, 10)
  const yesterday = iso(dayOf(day) - DAY)
  const balance = mockBalanceOf(storeId, item.asset.symbol)
  return {
    expected_id: item.id,
    store_id: storeId,
    asset: item.asset,
    since,
    waiting_interest: String(interest(balance, rate, since, iso(dayOf(yesterday) + DAY))),
  }
}

function mockInterestTopup(storeId: string, asset: AssetRef, amount: string) {
  const common = {
    timestamp: null,
    comment: '% за ожидание',
    categories: ['deposit_interest'],
    flow_id: null,
    contact_id: null,
    price_usd: null,
    fx_override: null,
    price: null,
    price_currency: null,
  } as TxCommonInput
  const draft: TransactionInput = {
    type: 'topup',
    common,
    store_id: storeId,
    asset: asset as unknown as AssetIdent,
    amount,
    fee: null,
    from: null,
    details: {} as KindDetails,
  }
  mockPush(mockTransactionFrom(draft, priceOf, undefined, mockBalanceOf))
}

export const depositReturnCommands: MockCommands = {
  preview_return_to_deposit: ({ args }) => resolve(depositReturnPreview(String(args?.expectedId))),
  return_to_deposit: async ({ body }) => {
    const input = body as ReturnToDepositInput
    const preview = depositReturnPreview(input.expected_id)
    const interestSum = Number(input.interest ?? 0)
    if (interestSum < 0) fail('the interest cannot be negative')
    if (interestSum > 0) mockInterestTopup(preview.store_id, preview.asset, String(interestSum))
    return expectedCommands.set_expected_state({
      cmd: 'set_expected_state',
      args: { id: input.expected_id, expectedState: 'cancelled' },
      body: undefined,
    })
  },
}
