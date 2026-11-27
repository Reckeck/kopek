import { ref } from 'vue'

/**
 * Whether the `+ Operation` dialog is open. One flag for the whole app: the
 * shell draws the dialog, and any widget (the checklist, an empty state) may
 * open it without reaching up into the shell.
 */
export const quickAddOpen = ref(false)

/** What a caller asked the dialog to start on: `Transfer` from a wallet's glance. */
export interface QuickAddRequest {
  storeId?: string
  kind?: TxKind
  /** A payment's category: `Record a payment in "Groceries"` (Paths 2 · 8). */
  category?: string
  /** The operation's categories (an edit or a repeat of one with several subcategories); wins over `category`. */
  categories?: string[]
  /** A transfer's destination: `Withdraw from a card` on an empty wallet (Wallets-3 · 18). */
  toStoreId?: string
  /** The sum to start on: `Record an exchange of 100 USD` from the Ctrl K converter (Currency-2 · 10). */
  amount?: string
  /** «Изменить» of the operation card (board 466664): the stored operation; saving replaces it. */
  edit?: Transaction
  /** What an exchange got. */
  toAmount?: string
  note?: string
  /** RFC 3339; blank: now. */
  timestamp?: string
  contactId?: string
  /** A transfer from or to a contact instead of a wallet. */
  fromContactId?: string
  toContactId?: string
  /** The rare fields behind «More». */
  fee?: string
  payee?: string
  network?: string
  txHash?: string
  asDebt?: boolean
  /** The operation's own assets: an edit on the same wallets keeps them instead of the wallets' default one. */
  asset?: AssetRef
  toAsset?: AssetRef
}

/** The request of the current opening; the dialog clears it on close. */
export const quickAddRequest = ref<QuickAddRequest | null>(null)

/** Opens `+ Operation` on a wallet and a kind. */
export function openQuickAdd(request: QuickAddRequest = {}) {
  quickAddRequest.value = request
  quickAddOpen.value = true
}
