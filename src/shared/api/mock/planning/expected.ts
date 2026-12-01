/** Planned and in-transit money in the mock (redesign v3.4, ADR 06): `crates/usecases/src/usecases/planning/expected.rs`. */

import { txId, txMeta } from '@/shared/lib/transactions'

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockBalanceOf, mockPush, mockStores, mockTransactions, priceOf } from '../demo'
import { mockTransactionFrom } from '../ledger'
import { mockAppSettings } from '../vault-data'
import { CASHBACK_CATEGORY, purchaseOf } from './cashback-link'
import { fail, uuid } from './state'

export const mockExpected: ExpectedItem[] = []

const OPEN: ExpectedState[] = ['planned', 'in_transit']
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The user's day, `YYYY-MM-DD`, as the core reads «Просрочено». */
function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function expectedView(item: ExpectedItem, day = today()): ExpectedView {
  return {
    ...item,
    overdue: OPEN.includes(item.state) && item.latest < day,
    own_money: Boolean(item.from && typeof item.from === 'object' && 'store' in item.from),
  }
}

export function listExpected(day = today()): ExpectedView[] {
  const views = mockExpected.map((item) => expectedView(item, day))
  return views.sort((left, right) => {
    const open = Number(OPEN.includes(right.state)) - Number(OPEN.includes(left.state))
    if (open) return open
    return OPEN.includes(left.state) ? left.latest.localeCompare(right.latest) : right.latest.localeCompare(left.latest)
  })
}

function checked(input: ExpectedInput) {
  const own = (id: string) => mockStores.some((store) => store.id === id && !store.archived)
  if (!own(input.to_store_id)) fail('the money must arrive on one of your accounts')
  const from = input.from && typeof input.from === 'object' && 'store' in input.from ? input.from.store : null
  if (from === input.to_store_id) fail('the source and the target are the same account')
  if (from !== null && !own(from)) fail('the source account is not one of yours')
  if (!(Number(input.amount) > 0)) fail('the amount must be above zero')
  if (!DATE.test(input.earliest) || !DATE.test(input.latest)) fail('a date must be YYYY-MM-DD')
  if (input.earliest > input.latest) fail('the window ends before it starts')
  if (input.state && !OPEN.includes(input.state)) fail('a new item is planned or in transit')
  if (input.purchase_tx_id && !purchaseOf(mockTransactions, input.purchase_tx_id))
    fail('the cashback must belong to a purchase that exists')
}

function applied(item: ExpectedItem, input: ExpectedInput): ExpectedItem {
  return {
    ...item,
    kind: input.kind,
    from: input.from ?? null,
    to_store_id: input.to_store_id,
    asset: input.asset,
    amount: input.amount,
    earliest: input.earliest,
    latest: input.latest,
    state: input.state ?? item.state,
    reserve: input.reserve ?? item.reserve,
    // An edit form has no field for the link: it never drops one.
    ...(input.purchase_tx_id ? { purchase_tx_id: input.purchase_tx_id } : {}),
    note: input.note,
  }
}

const find = (id: string) => mockExpected.find((item) => item.id === id) ?? fail(`expected item ${id}`, 'NOT_FOUND')

function replace(next: ExpectedItem): ExpectedItem {
  mockExpected.splice(
    mockExpected.findIndex((item) => item.id === next.id),
    1,
    next,
  )
  return next
}

const near = (expected: string, actual: string) =>
  Math.abs(Number(actual) - Number(expected)) * 100 <= Number(expected) * 2

/** The operation an item becomes (T105): a transfer from an own store or a person, an income from outside. */
function booking(item: ExpectedItem, input: SettleExpectedInput): TransactionInput {
  const cashback = item.purchase_tx_id ?? undefined
  const common = {
    timestamp: input.timestamp ?? null,
    comment: item.note,
    categories: input.categories.length ? input.categories : [cashback ? CASHBACK_CATEGORY : 'income_other'],
    flow_id: null,
    contact_id: null,
    price_usd: null,
    fx_override: null,
    price: null,
    price_currency: null,
    ...(cashback ? { cashback_for: cashback } : {}),
  } as TxCommonInput
  const asset = (input.asset ?? item.asset) as unknown as AssetIdent
  const amount = input.amount ?? item.amount
  const from = item.from
  if (from && ('store' in from || item.kind === 'transfer'))
    return {
      type: 'transfer',
      common: { ...common, categories: [] },
      from,
      to: { store: item.to_store_id },
      asset,
      amount,
      fee: null,
      network: null,
      tx_hash: null,
      debt: null,
    }
  return {
    type: 'topup',
    common,
    store_id: item.to_store_id,
    asset,
    amount,
    fee: null,
    from: from ?? null,
    details: {} as KindDetails,
  }
}

function arrives(item: ExpectedItem, tx: Transaction): boolean {
  if ('transfer' in tx)
    return (
      'store' in tx.transfer.to &&
      tx.transfer.to.store === item.to_store_id &&
      tx.transfer.asset.symbol === item.asset.symbol &&
      near(item.amount, tx.transfer.amount)
    )
  if ('topup' in tx)
    return (
      tx.topup.store_id === item.to_store_id &&
      tx.topup.asset.symbol === item.asset.symbol &&
      near(item.amount, tx.topup.amount)
    )
  return false
}

const DAY = 86_400_000
const dayOf = (raw: string) => Date.parse(`${raw}T00:00:00Z`)

/** The open items summed (T106): own vs outside money, each account's incoming and outgoing, the reserve. */
/** An item in the base currency through the mock's USD prices; the base itself as is. */
function baseValue(item: ExpectedItem, currency: string): number {
  if (item.asset.symbol.toUpperCase() === currency.toUpperCase()) return Number(item.amount)
  const base = priceOf(currency)
  return base ? (Number(item.amount) * priceOf(item.asset.symbol)) / base : 0
}

export function inTransitSummary(day = today()): InTransitSummary {
  const currency = mockAppSettings.base_currency.toUpperCase()
  const summary: InTransitSummary = {
    own: [],
    outside: [],
    by_store: [],
    reserved: [],
    overdue: 0,
    currency,
    own_base: '0',
    outside_base: '0',
    reserved_base: '0',
  }
  let own = 0
  let outside = 0
  let reserved = 0
  const add = (list: AssetAmount[], item: ExpectedItem) => {
    const row = list.find((entry) => entry.asset.symbol === item.asset.symbol)
    if (row) row.amount = String(Number(row.amount) + Number(item.amount))
    else list.push({ asset: item.asset, amount: item.amount })
  }
  const band = (storeId: string, item: ExpectedItem) => {
    let row = summary.by_store.find((entry) => entry.store_id === storeId && entry.asset.symbol === item.asset.symbol)
    if (!row) {
      row = { store_id: storeId, asset: item.asset, incoming: '0', outgoing: '0', outgoing_base: '0' }
      summary.by_store.push(row)
    }
    return row
  }
  for (const item of mockExpected.filter((entry) => OPEN.includes(entry.state))) {
    const view = expectedView(item, day)
    add(view.own_money ? summary.own : summary.outside, item)
    const base = baseValue(item, currency)
    if (view.own_money) own += base
    else outside += base
    if (item.reserve) {
      add(summary.reserved, item)
      reserved += baseValue(item, currency)
    }
    if (view.overdue) summary.overdue += 1
    const incoming = band(item.to_store_id, item)
    incoming.incoming = String(Number(incoming.incoming) + Number(item.amount))
    if (item.from && 'store' in item.from) {
      const outgoing = band(item.from.store, item)
      outgoing.outgoing = String(Number(outgoing.outgoing) + Number(item.amount))
      outgoing.outgoing_base = String(Number(outgoing.outgoing_base) + base)
    }
  }
  return { ...summary, own_base: String(own), outside_base: String(outside), reserved_base: String(reserved) }
}

export const expectedCommands: MockCommands = {
  get_in_transit_summary: () => resolve(inTransitSummary()),
  list_expected: () => resolve(listExpected()),
  create_expected: ({ body }) => {
    const input = body as ExpectedInput
    checked(input)
    const base: ExpectedItem = {
      id: uuid(),
      kind: input.kind,
      from: null,
      to_store_id: '',
      asset: input.asset,
      amount: '0',
      earliest: '',
      latest: '',
      state: 'planned',
      reserve: false,
      note: '',
      created_at: new Date().toISOString(),
    }
    const item = applied(base, input)
    mockExpected.push(item)
    return resolve(item)
  },
  update_expected: ({ body }) => {
    const input = body as UpdateExpectedInput
    const stored = find(input.id)
    if (!OPEN.includes(stored.state)) fail('only a planned or in-transit item is edited')
    checked(input.item)
    return resolve(replace(applied(stored, input.item)))
  },
  set_expected_state: ({ args }) => {
    const stored = find(String(args?.id))
    const next = args?.expectedState as ExpectedState
    const allowed =
      stored.state !== 'arrived' && next !== 'arrived' && (stored.state !== 'cancelled' || next === 'planned')
    if (!allowed) fail('an arrived item stays arrived; a cancelled one is reopened as planned')
    return resolve(replace({ ...stored, state: next }))
  },
  settle_expected: ({ body }) => {
    const sent = body as SettleExpectedInput
    const input = { ...sent, categories: sent.categories ?? [] }
    const item = find(input.id)
    if (!OPEN.includes(item.state)) fail('only a planned or in-transit item arrives')
    let transaction: Transaction
    if (input.tx_id) {
      transaction =
        mockTransactions.find((tx) => txId(tx) === input.tx_id) ?? fail(`transaction ${input.tx_id}`, 'NOT_FOUND')
      if (!arrives(item, transaction)) fail('the operation does not reach this account in this asset within 2 %')
      if (item.purchase_tx_id) txMeta(transaction).cashback_for = item.purchase_tx_id
    } else {
      if (!(Number(input.amount ?? item.amount) > 0)) fail('the amount must be above zero')
      transaction = mockPush(mockTransactionFrom(booking(item, input), priceOf, undefined, mockBalanceOf))
    }
    const arrived = replace({ ...item, state: 'arrived', settled_tx_id: txId(transaction) })
    return resolve({ item: arrived, transaction, booked: !input.tx_id, before: item.state } satisfies SettledExpected)
  },
  unsettle_expected: ({ args }) => {
    const settled = args?.settled as SettledExpected
    if (settled.booked) {
      const index = mockTransactions.findIndex((tx) => txId(tx) === txId(settled.transaction))
      if (index >= 0) mockTransactions.splice(index, 1)
    } else if (settled.item.purchase_tx_id) {
      const stored = mockTransactions.find((tx) => txId(tx) === txId(settled.transaction))
      if (stored) delete txMeta(stored).cashback_for
    }
    const { settled_tx_id: _gone, ...open } = find(settled.item.id)
    return resolve(replace({ ...open, state: settled.before }))
  },
  match_expected: ({ body }) => {
    const input = body as MatchExpectedInput
    const day = dayOf(input.date)
    const found = mockExpected.filter(
      (item) =>
        OPEN.includes(item.state) &&
        item.to_store_id === input.store_id &&
        item.asset.symbol === input.asset_symbol &&
        near(item.amount, input.amount) &&
        day >= dayOf(item.earliest) - 3 * DAY &&
        day <= dayOf(item.latest) + 3 * DAY,
    )
    found.sort(
      (left, right) =>
        Math.abs(Number(left.amount) - Number(input.amount)) - Math.abs(Number(right.amount) - Number(input.amount)),
    )
    return resolve(found)
  },
}
