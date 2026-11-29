import { ref } from 'vue'

import { type OpenMode, openEntity } from './entity-link'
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

/**
 * The chain (`flow_id`) the card of operation `txId` shows whole instead of that one operation (boards 371443, 372261):
 * set by `openTxChain`, cleared by `openTxDetails`. Tied to its operation: a card of another operation opened any
 * other way (`openEntity`, an address) shows that operation, not a chain left from before.
 */
export const txDetailsChain = ref<{ flowId: string; txId: string } | null>(null)

/**
 * `replace`: ‹ › step to a neighbour in the same place of the card stack, no `Back` appears. Opened from a list
 * (`list` given), the card takes the place of an open operation card instead of piling on top of it (owner, 27.11).
 */
export function openTxDetails(tx: Transaction, list?: Transaction[], mode?: OpenMode) {
  txDetailsTx.value = tx
  txDetailsChain.value = null
  if (list) txDetailsList.value = list
  else if (!txDetailsList.value.some((row) => txId(row) === txId(tx))) txDetailsList.value = []
  openEntity({ kind: 'tx', id: txId(tx) }, mode ?? (list ? 'swap' : undefined))
}

/** Opens the card of a chain: its newest operation's card, drawn as the whole chain. */
export function openTxChain(tx: Transaction, flowId: string) {
  openTxDetails(tx, undefined, 'swap')
  txDetailsChain.value = { flowId, txId: txId(tx) }
}
