import type { Selection } from '@/shared/lib/selection'
import type { UiAction } from '@/shared/ui/context-menu'

import type { ListEntry } from '../../lib/list-entry'

export interface TransactionsListProps {
  transactions: Transaction[]
  /**
   * The rows with the card purchases the core placed among them (purchases-journal J1); left out, the operations.
   * A purchase is drawn by the host (`purchase` slot): this slice does not know its row.
   */
  entries?: ListEntry[] | null
  /** The right-click menu of a purchase's row on a computer. */
  purchaseMenu?: ((purchase: CardPurchaseRow) => UiAction[]) | null
  /** Losses by transaction id, for the loss line of a row. */
  losses?: Record<string, TxLoss> | null
  /** Base units per USD and the base code, for the day totals. */
  fxPerUsd?: string | null
  baseCurrency?: string
  /** How many operations match in all: `Show more` asks the page for the next ones while fewer are loaded. */
  total: number
  /** The next page is on its way. */
  loadingMore?: boolean
  /**
   * Rows can be picked (boards 372546, 373452): a hold on a phone starts it, a computer's hover shows a
   * box over the icon; while something is picked every row has its box and a day its «выбрать весь день».
   */
  selection?: Selection | null
  /** The right-click menu of a row on a computer (board 373653); left out, the shell's operation menu, `null`: none. */
  rowMenu?: ((tx: Transaction) => UiAction[]) | null
  /** A result with no day headers (boards 437954, 409005): the `head` slot on top, each row ends with its day. */
  flat?: boolean
  /** A result by month (board 409005): one card per month, «Ноябрь · 3 200 ₽ ›» over its rows, each row with its day. */
  months?: boolean
  /** Chains of the listed period (`list_flows`): the operations of one become one row (boards 371259, 372261). */
  flows?: FlowSummary[] | null
}
