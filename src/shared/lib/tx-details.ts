import { type MaybeRefOrGetter, computed, onScopeDispose, ref, shallowRef, toValue, watch } from 'vue'

import { type OpenMode, openEntity } from './entity-link'
import { txId } from './transactions'

/**
 * The transaction whose card is open. One card for the whole app: the shell
 * draws it at `?open=tx:<id>`, and any list (a wallet, a contact, a flow, an
 * import) opens it with `openTxDetails` instead of carrying its own copy of
 * the sheet. The list's copy is kept so the card shows at once.
 */
export const txDetailsTx = ref<Transaction | null>(null)

const cardHosts = ref(0)

/**
 * True while a page draws the card itself, in its detail panel beside the reading column (board 438825): the shell
 * then draws no sheet for it. Pages claim it with `useTxCardHost`; nobody sets it directly.
 */
export const txCardInline = computed(() => cardHosts.value > 0)

/** Claim the card for a page's panel; the returned function gives it back (once). */
export function claimTxCard(): () => void {
  cardHosts.value += 1
  let held = true
  return () => {
    if (!held) return
    held = false
    cardHosts.value -= 1
  }
}

/** The card belongs to the calling page's panel while `active` holds and the page lives; the sheet takes it otherwise. */
export function useTxCardHost(active: MaybeRefOrGetter<boolean> = true) {
  let release: (() => void) | null = null
  const drop = () => {
    release?.()
    release = null
  }
  watch(
    () => toValue(active),
    (on) => {
      if (on && !release) release = claimTxCard()
      else if (!on) drop()
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(drop)
}

/** A list that is read afresh each time: a feed that keeps loading rows while its card is open. */
export type TxListSource = () => Transaction[]

const ownList = ref<Transaction[]>([])
const listSource = shallowRef<TxListSource | null>(null)

/** The rows the card was opened from: its ‹ › step through them (and through the rows a live list gains later). */
export const txDetailsList = computed((): Transaction[] => (listSource.value ? listSource.value() : ownList.value))

function keepList(list: Transaction[] | TxListSource) {
  if (typeof list === 'function') {
    listSource.value = list
    return
  }
  listSource.value = null
  ownList.value = list
}

export interface TxNeighbours {
  /** 1-based place of the operation in its list. */
  place: number
  total: number
  /** The row above (newer in a journal) and the row below; `null` at an end. */
  previous: Transaction | null
  next: Transaction | null
}

/** Where operation `id` stands in `list` and what ‹ › lead to; `null` when it is not of the list or the list is it alone. */
export function txNeighbours(list: Transaction[], id: string | null): TxNeighbours | null {
  if (!id || list.length < 2) return null
  const at = list.findIndex((row) => txId(row) === id)
  if (at < 0) return null
  return { place: at + 1, total: list.length, previous: list[at - 1] ?? null, next: list[at + 1] ?? null }
}

/** ‹ › of the card: the neighbour takes the card's place (no new layer, `Back` still closes the card). */
export function stepTxDetails(tx: Transaction) {
  txDetailsTx.value = tx
  txDetailsChain.value = null
  openEntity({ kind: 'tx', id: txId(tx) }, 'replace')
}

/**
 * The chain (`flow_id`) the card of operation `txId` shows whole instead of that one operation (boards 371443, 372261):
 * set by `openTxChain`, cleared by `openTxDetails`. Tied to its operation: a card of another operation opened any
 * other way (`openEntity`, an address) shows that operation, not a chain left from before.
 */
export const txDetailsChain = ref<{ flowId: string; txId: string } | null>(null)

/**
 * `replace`: ‹ › step to a neighbour in the same place of the card stack, no `Back` appears. Opened from a list
 * (`list` given), the card takes the place of an open operation card instead of piling on top of it (owner, 27.11).
 * `list` may be a getter: ‹ › then follow the list as it grows.
 */
export function openTxDetails(tx: Transaction, list?: Transaction[] | TxListSource, mode?: OpenMode) {
  txDetailsTx.value = tx
  txDetailsChain.value = null
  if (list) keepList(list)
  else if (!txDetailsList.value.some((row) => txId(row) === txId(tx))) keepList([])
  openEntity({ kind: 'tx', id: txId(tx) }, mode ?? (list ? 'swap' : undefined))
}

/** Opens the card of a chain: its newest operation's card, drawn as the whole chain. */
export function openTxChain(tx: Transaction, flowId: string) {
  openTxDetails(tx, undefined, 'swap')
  txDetailsChain.value = { flowId, txId: txId(tx) }
}
