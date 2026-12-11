/**
 * Q63: the core's rules for a transaction before it is stored (`money::validate`, V1–V17), applied by the browser mock
 * to everything the app books — so an e2e flow fails where the desktop app would refuse, not only in the desktop app.
 * Same error codes and messages as the core. V13 (a balance below zero) stays a warning in the core except in a
 * correction, and so it does here.
 */

import { txLegs, txMeta } from '@/shared/lib/transactions'
import { mockCheckDepositWindow } from './deposit-window'
import { mockCategories, mockContacts } from './ledger'
import { mockStore } from './tree'

/** V11: a day of slack for time zones and a clock that runs a little fast. */
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000

type Refusal = { code: string; message: string }

const invalid = (message: string): Refusal => ({ code: 'INVALID_INPUT', message })
const missing = (what: string): Refusal => ({ code: 'MISSING', message: what })

const isFiat = (asset: AssetRef) => asset.chain === 'fiat'
const isDerivative = (asset: AssetRef) => Boolean(asset.contract?.startsWith('perp:'))

/** `AssetRef::key` sameness, loosened like `same_asset` in `model::store`. */
function sameAsset(left: AssetRef, right: AssetRef): boolean {
  if (isDerivative(left) || isDerivative(right)) return left.symbol === right.symbol && left.contract === right.contract
  return (
    left.symbol.toUpperCase() === right.symbol.toUpperCase() &&
    (left.chain == null || right.chain == null || left.chain === right.chain)
  )
}

/** `Binding::admits`: a sub-account holds only what it is bound to. */
export function mockBindingAdmits(binding: Binding, asset: AssetRef): boolean {
  if (binding === 'any') return true
  if ('asset' in binding) return sameAsset(binding.asset, asset)
  if ('pair' in binding) return sameAsset(binding.pair.base, asset) || sameAsset(binding.pair.quote, asset)
  return binding.market === 'futures' || binding.market === 'unified' || !isDerivative(asset)
}

function liveStore(id: string): Store {
  const store = mockStore(id)
  if (!store) throw missing(`store ${id}`)
  if (store.archived) throw { code: 'ARCHIVED', message: id }
  return store
}

/** V1, V16, V17: every store the operation is booked on is live, not read by the crypto module, not a group only. */
function checkSide(id: string) {
  const store = liveStore(id)
  if (store.crypto_account_id)
    throw {
      code: 'STORE_READ_BY_CRYPTO',
      message: 'this wallet is read by the crypto module and takes no hand-made operations',
    }
  if (store.group_only)
    throw {
      code: 'STORE_GROUP_ONLY',
      message: 'this account is only a group of its sub-accounts and holds no money itself',
    }
}

/** V3, V15: what each kind of store may hold. */
function checkHolding(storeId: string, asset: AssetRef) {
  const store = liveStore(storeId)
  if (!mockBindingAdmits(store.binding, asset))
    throw { code: 'BINDING_MISMATCH', message: 'the operation does not match the sub-account binding' }
  if ((store.kind === 'cash' || store.kind === 'bank') && !isFiat(asset))
    throw invalid('cash and bank accounts hold only fiat')
  if (store.kind === 'property' && (asset.coingecko_id || isFiat(asset)))
    throw invalid('a property wallet holds things, not money')
}

/** V7: a contact side names an existing contact, and an active account of it. */
function checkAccount(account: AccountRef) {
  if ('store' in account) return void liveStore(account.store)
  if ('raw' in account) {
    if (!account.raw.trim()) throw invalid('the counterparty must not be empty')
    return
  }
  const contact = mockContacts.find((entry) => entry.id === account.contact.contact_id)
  if (!contact) throw missing(`contact ${account.contact.contact_id}`)
  const accountId = account.contact.account_id
  if (!accountId) return
  const found = contact.accounts.find((entry) => entry.id === accountId)
  if (!found) throw invalid('the account does not belong to this contact')
  if (!found.active) throw invalid('this account is no longer active')
}

/** V11: a valid date at most a day ahead. */
function checkMoment(raw: string, now: number) {
  const millis = Date.parse(raw)
  if (Number.isNaN(millis)) throw invalid('the date is not a valid RFC3339 timestamp')
  if (millis > now + MAX_FUTURE_MS) throw invalid('the date is too far in the future')
}

function positive(amount: string, what: string) {
  if (!(Number(amount) > 0)) throw invalid(`${what} must be positive`)
}

/** V8: details only for the store kinds they make sense for. */
function checkDetails(store: Store, details: KindDetails | null | undefined) {
  if (!details) return
  if (details.cash_breakdown && store.kind !== 'cash') throw invalid('a banknote count is only for cash')
  if (details.unit_price != null && store.kind !== 'property') throw invalid('a unit price is only for property')
  const crypto = store.kind === 'exchange' || store.kind === 'crypto'
  if ((details.network || details.tx_hash) && !crypto) throw invalid('a network and a hash are only for crypto wallets')
}

/** V5, V10, V12: an income or a spend has a known, live category that fits it. */
function checkCategories(kind: TxKind, categories: string[]) {
  if ((kind === 'topup' || kind === 'payment') && !categories.length) throw invalid('choose a category')
  for (const key of categories) {
    const category = mockCategories.find((entry) => entry.key === key)
    if (!category) throw invalid(`unknown category ${key}`)
    if (category.archived) throw invalid(`category ${key} is archived`)
    const fits =
      kind === 'topup'
        ? category.group === 'income' || category.group === 'service'
        : kind !== 'payment' || category.group !== 'income'
    if (!fits) throw invalid(`category ${key} does not fit a ${kind}`)
  }
}

/** A correction: each asset once, each one the account may hold, below zero only on a debt. */
function checkAdjustment(adjustment: AdjustmentTx) {
  const store = liveStore(adjustment.store_id)
  if (!adjustment.lines.length) throw invalid('a correction needs at least one asset')
  if (adjustment.meta.categories.length) throw invalid('a correction is neither income nor spending')
  const debt = store.kind === 'liability' || Boolean(store.liability)
  for (const line of adjustment.lines) {
    if (Number(line.after) < 0 && !debt) throw invalid(`${line.asset.symbol}: a real balance cannot be below zero`)
  }
}

/** V4, V6, V8 per kind. */
function checkBody(tx: Transaction) {
  if ('topup' in tx) {
    const { amount, from, store_id: storeId, details } = tx.topup
    positive(amount, 'the amount')
    if (from && 'store' in from) throw invalid('money from your own wallet is a transfer')
    if (from) checkAccount(from)
    const store = liveStore(storeId)
    checkDetails(store, details)
    if (store.kind === 'property' && details?.unit_price == null) throw invalid('buying property needs a unit price')
    for (const part of tx.topup.parts ?? []) positive(part.amount, 'a part')
  } else if ('payment' in tx) {
    const { amount, to, store_id: storeId, details } = tx.payment
    positive(amount, 'the amount')
    if (to && 'store' in to) throw invalid('money to your own wallet is a transfer')
    if (to) checkAccount(to)
    checkDetails(liveStore(storeId), details)
  } else if ('transfer' in tx) {
    const { amount, from, to } = tx.transfer
    positive(amount, 'the amount')
    if (!('store' in from) && !('store' in to)) throw invalid('one side of a transfer must be your wallet')
    if (JSON.stringify(from) === JSON.stringify(to)) throw invalid('a transfer needs two different sides')
    checkAccount(from)
    checkAccount(to)
  } else if ('convert' in tx) {
    positive(tx.convert.from.amount, 'the amount given')
    positive(tx.convert.to.amount, 'the amount received')
    checkAccount(tx.convert.from.account)
    checkAccount(tx.convert.to.account)
  } else if ('adjustment' in tx) checkAdjustment(tx.adjustment)
}

/** Principal legs must not cancel each other out on one (store, asset). */
function checkLegsApart(legs: ReturnType<typeof txLegs>) {
  const principal = legs.filter((leg) => leg.role === 'principal')
  principal.forEach((leg, index) => {
    if (
      principal
        .slice(0, index)
        .some((earlier) => earlier.store_id === leg.store_id && sameAsset(earlier.asset, leg.asset))
    )
      throw invalid('both sides land on the same wallet and asset')
  })
}

/** `validate_transaction_at`: throws the core's refusal, `{ code, message }`, for a transaction it would not store. */
export function mockCheckTransaction(tx: Transaction, now = Date.now()): void {
  const legs = txLegs(tx)
  for (const storeId of new Set(legs.map((leg) => leg.store_id))) checkSide(storeId)
  if ('asset_sell' in tx && tx.asset_sell.proceeds_to) checkSide(tx.asset_sell.proceeds_to)
  for (const leg of legs.filter((entry) => entry.role === 'principal' || entry.role === 'adjustment'))
    checkHolding(leg.store_id, leg.asset)
  checkBody(tx)
  checkLegsApart(legs)
  mockCheckDepositWindow(tx)
  const meta = txMeta(tx)
  checkMoment(meta.timestamp, now)
  for (const part of ('topup' in tx && tx.topup.parts) || []) if (part.timestamp) checkMoment(part.timestamp, now)
  checkCategories(Object.keys(tx)[0] as TxKind, meta.categories)
  if (meta.contact_id && !mockContacts.some((contact) => contact.id === meta.contact_id))
    throw missing(`contact ${meta.contact_id}`)
}
