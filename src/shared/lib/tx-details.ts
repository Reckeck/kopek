import { ref } from 'vue'

import { openEntity } from './entity-link'
import { txId } from './transactions'

/**
 * The transaction whose card is open. One card for the whole app: the shell
 * draws it at `?open=tx:<id>`, and any list (a wallet, a contact, a flow, an
 * import) opens it with `openTxDetails` instead of carrying its own copy of
 * the sheet. The list's copy is kept so the card shows at once.
 */
export const txDetailsTx = ref<Transaction | null>(null)

/**
 * True while the Operations list draws the card itself, in a column beside the rows (board 438825):
 * the shell then draws no sheet for it.
 */
export const txCardInline = ref(false)

/** The rows the card was opened from: its ‹ › step through them. */
export const txDetailsList = ref<Transaction[]>([])

/** `replace`: ‹ › step to a neighbour in the same place of the card stack, no `Back` appears. */
export function openTxDetails(tx: Transaction, list?: Transaction[], mode?: 'replace') {
  txDetailsTx.value = tx
  if (list) txDetailsList.value = list
  else if (!txDetailsList.value.some((row) => txId(row) === txId(tx))) txDetailsList.value = []
  openEntity({ kind: 'tx', id: txId(tx) }, mode)
}
