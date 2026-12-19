/** Money by currency (`get_money_by_currency`) over the mock wallets, shaped like `money_by_currency.rs`. */

import { mockStores, priceOf } from '../demo'
import { mockAncestors, mockOwnPositions } from '../tree'
import { money } from './flows'

const NOT_MONEY: readonly StoreKind[] = ['property', 'loyalty', 'liability']

function holdsMoney(store: Store, everydayOnly: boolean): boolean {
  if (store.archived || store.liability || NOT_MONEY.includes(store.kind) || store.purpose === 'transit') return false
  return !everydayOnly || (store.purpose === 'everyday' && !store.business)
}

const nameOf = (store: Store) => [...mockAncestors(store.id).map((parent) => parent.name), store.name].join(' · ')

/** Fiat held now per currency, in `currency` at the mock prices; a code without a price has no value. */
export function mockMoneyByCurrency(currency: string, everydayOnly: boolean): MoneyByCurrency {
  const budgetUsd = priceOf(currency)
  const worthOf = (amount: number, code: string) =>
    priceOf(code) && budgetUsd ? money((amount * priceOf(code)) / budgetUsd) : null
  const byCode = new Map<string, CurrencyAccount[]>()
  for (const store of mockStores.filter((entry) => holdsMoney(entry, everydayOnly))) {
    for (const position of mockOwnPositions(store.id).filter((entry) => entry.asset.chain === 'fiat')) {
      const code = position.asset.symbol.toLowerCase()
      const amount = Number(position.quantity)
      const accounts = byCode.get(code) ?? []
      accounts.push({ store_id: store.id, name: nameOf(store), amount: money(amount), value: worthOf(amount, code) })
      byCode.set(code, accounts)
    }
  }
  const rows: CurrencyHolding[] = [...byCode.entries()].map(([code, accounts]) => {
    const amount = accounts.reduce((sum, account) => sum + Number(account.amount), 0)
    accounts.sort((left, right) => Number(right.amount) - Number(left.amount) || left.name.localeCompare(right.name))
    return { currency: code, amount: money(amount), value: worthOf(amount, code), share: null, accounts }
  })
  const total = rows.reduce((sum, row) => sum + Number(row.value ?? 0), 0)
  const held = rows.reduce((sum, row) => sum + Math.max(Number(row.value ?? 0), 0), 0)
  for (const row of rows) {
    if (row.value !== null && Number(row.value) > 0 && held > 0)
      row.share = String(Math.round((Number(row.value) / held) * 10000) / 10000)
  }
  rows.sort((left, right) => {
    if (left.value === null || right.value === null) {
      return Number(left.value === null) - Number(right.value === null) || left.currency.localeCompare(right.currency)
    }
    return Number(right.value) - Number(left.value) || left.currency.localeCompare(right.currency)
  })
  return { currency, total: money(total), rows, everyday_only: everydayOnly }
}
