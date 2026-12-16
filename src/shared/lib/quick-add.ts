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
  /** Q125: an exchange's other receiving wallets with their sums; the first wallet keeps the rest of `toAmount`. */
  toParts?: { storeId: string; amount: string }[]
  /** An exchange's own rate, given for one got (Q81); blank or absent — the market's. */
  rate?: string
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
  /**
   * Move a parent's own money out (Q61 «Перевести» before its own balance goes off): `storeId` stays on offer as the
   * source even though it holds sub-accounts, which the quick form never offers otherwise.
   */
  ownMoney?: boolean
  /**
   * «Повторить» (owner, 29.11: «бери все данные из операции»): the operation's wallets stay as they were, even one the
   * pickers would not offer now, and its own assets (a coin too, not only a currency), like an edit — but it saves new.
   */
  repeat?: boolean
  /** The operation's own assets: an edit on the same wallets keeps them instead of the wallets' default one. */
  asset?: AssetRef
  toAsset?: AssetRef
  /** The currency to start the amount in on cash or an unbound bank account (a repeat in baht, Q72); blank: the wallet's own. */
  assetCode?: string
  /** The same for a transfer's or an exchange's destination. */
  toAssetCode?: string
  /** «За что» of an income or an expense being edited; `null` — none (the month of its date). */
  period?: OpPeriod | null
  /** Its spread over months, kept while the period stays. */
  spread?: Spread | null
  /** The tax side of an operation being edited or repeated (ADR 07). */
  tax?: TxTax | null
  /** «По чеку» of a payment being edited or repeated. */
  receipt?: ReceiptAmount | null
  /** «Что купили» of a payment being edited or repeated (purchase-items W1.6). */
  items?: PurchaseItem[]
  /** The bank notification this operation is made from: the save closes it in «Из банка». */
  bank?: BankInboxEntry
}

/** The request of the current opening; the dialog clears it on close. */
export const quickAddRequest = ref<QuickAddRequest | null>(null)

/** Opens `+ Operation` on a wallet and a kind. */
export function openQuickAdd(request: QuickAddRequest = {}) {
  quickAddRequest.value = request
  quickAddOpen.value = true
}
