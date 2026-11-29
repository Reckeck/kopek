import type { Component } from 'vue'

import { formatMoney } from '@/shared/lib/format'
import { storeIcon } from '@/shared/lib/store-icons'
import { storeColor } from '@/shared/lib/store-tint'

import { rentedFigureLabel } from './rented-figure'

/** A wallet as a row of a picker or the search: the name, and what tells it apart under it. */
export interface WalletRow {
  id: string
  title: string
  /** Parent path (or the wallet kind for a top-level one), bound asset and balance, joined by «·». */
  detail: string
  /** The path joined by «·» («Тинькофф · Карта»): the name on the wallet plate and a sheet row (boards 533927, 532847). */
  fullName: string
  /** The bound asset, the second line of a sheet row; empty for an unbound wallet and a loyalty programme (its ticker is not a currency). */
  subtitle: string
  /** The balance in the wallet's own currency when it holds one, else in the base currency. */
  balance: string
  /** `≈ 220 700 ₽` under a balance in another currency than the base one (board 984555); empty otherwise. */
  baseHint: string
  icon: Component
  /** The account's colour, its parent's when it has none (Q96); tints the icon. */
  color: string | undefined
  /** Lower-case text a search looks in. */
  haystack: string
  /** A short mark after the name («основной»). */
  note?: string
  /** Why the line cannot be picked, shown after the name; the line stays in place, disabled. */
  disabled?: string
}

/** One wallet of the store tree as a two-line row, the same in «To» of an operation and in the search. */
export function walletRow(node: StoreTreeNode, t: (key: string) => string, baseCurrency: string): WalletRow {
  const parent = node.path.slice(0, -1).join(' › ')
  // A loyalty programme's points sit under a ticker of the user's own (`ТИНЬКОФФ`): the balance reads «1 240 бонусов»
  // through the money formatter, and the ticker is never shown as if it were a currency.
  const loyalty = node.store.kind === 'loyalty' || !!node.store.loyalty
  const bound =
    typeof node.store.binding === 'object' && 'asset' in node.store.binding ? node.store.binding.asset.symbol : ''
  const binding = loyalty ? '' : bound
  // money: plain — a part of a picker option's and a search row's text, joined with the path and the asset
  const baseBalance = formatMoney(node.subtree_base, { currency: baseCurrency })
  const only = node.balances.length === 1 ? node.balances[0] : undefined
  // money: plain — the right-hand text of a sheet row and of the wallet plate
  const money = only ? formatMoney(only.quantity, { currency: only.asset.symbol.toLowerCase() }) : baseBalance
  // Q100b: a rented home is not an asset — «Аренда» in place of «0 ₽»
  const rent = rentedFigureLabel(node.store, t)
  const balance = rent ?? money
  return {
    id: node.store.id,
    title: node.store.name,
    detail: [parent || t(`stores.kind.${node.store.kind}`), binding, rent ?? baseBalance].filter(Boolean).join(' · '),
    fullName: node.path.join(' · '),
    subtitle: binding,
    balance,
    baseHint: only && only.asset.symbol.toLowerCase() !== baseCurrency.toLowerCase() ? `≈ ${baseBalance}` : '',
    icon: storeIcon(node.store),
    color: storeColor(node.store) || undefined,
    haystack: `${node.path.join(' ')} ${binding}`.toLowerCase().trim(),
  }
}
