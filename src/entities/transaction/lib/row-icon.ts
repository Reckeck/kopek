import type { Component } from 'vue'
import { ArrowDownLeft, ArrowLeftRight, Repeat } from 'lucide-vue-next'

import { categoryIcon } from '@/shared/lib/category-icons'

import { TX_KIND_ICON } from './kind-icon'

/**
 * The circle of an operations row (board 438602): a spending wears its category's icon, money in
 * the arrow in, a move between own wallets `⇆`, an exchange `⟳`; other kinds keep their mark.
 */
export function txRowIcon(kind: TxKind, category: string | null, parent: string | null = null): Component {
  if (kind === 'topup') return ArrowDownLeft
  if (kind === 'transfer') return ArrowLeftRight
  if (kind === 'convert') return Repeat
  if (kind === 'payment' && category) return categoryIcon(category, parent)
  return TX_KIND_ICON[kind]
}

/**
 * What the row looks like: a debt that brought money in (returned to me, borrowed) wears money in's
 * arrow and green circle (board 438602, «Олег вернул долг»); anything else its own kind.
 */
export function txRowLook(kind: TxKind, debt: DebtEffect | null): TxKind {
  return debt === 'collect' || debt === 'borrow' ? 'topup' : kind
}
