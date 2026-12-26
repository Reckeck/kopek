import {
  type QuickFormState,
  QUICK_KINDS,
  type QuickKind,
  emptyQuickForm,
  itemsOfStored,
  itemsSum,
  listTotal,
} from '@/features/transaction-create'
import { toLocalInput } from '@/shared/lib/datetime'
import type { QuickAddRequest } from '@/shared/lib/quick-add'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import { type QuickMore, emptyQuickMore } from './quick-more'
import { draftFromTax } from './quick-taxes'
import { draftFromWithheld } from './quick-withheld'

const LAST_STORE_KEY = 'quick-add.store'

/** The wallet used last time; private mode remembers nothing. */
export function rememberedStore(): string {
  try {
    return localStorage.getItem(LAST_STORE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function rememberStore(storeId: string) {
  try {
    localStorage.setItem(LAST_STORE_KEY, storeId)
  } catch {
    // Private mode: the choice is simply not remembered.
  }
}

/** The wallet used last when the form may start on it. */
const lastUsed = (defaults: string[]): string => (defaults.includes(rememberedStore()) ? rememberedStore() : '')

/**
 * The wallet of the page Quick add is opened on (owner, 29.11: on a bank or its sub-account the operation starts
 * there): the page's own account when the form offers it, else — a bank with sub-accounts, a group-only parent — the
 * remembered wallet if it is one of its sub-accounts, else its first sub-account on offer. `''` off a wallet page.
 */
export function walletHere(pageStoreId: string, tree: StoreTreeNode[], walletIds: string[]): string {
  if (!pageStoreId) return ''
  if (walletIds.includes(pageStoreId)) return pageStoreId
  const page = flattenStoreTree(tree).find((node) => node.store.id === pageStoreId)
  if (!page) return ''
  const below = flattenStoreTree(page.children)
    .map((node) => node.store.id)
    .filter((id) => walletIds.includes(id))
  const remembered = rememberedStore()
  return below.includes(remembered) ? remembered : (below[0] ?? '')
}

/**
 * The form an opening starts on: what the caller asked for, else the wallet used last in quick add, else the first one —
 * both from `defaults`, the wallets an expense starts on (never a crypto wallet, a property account or an exchange sub-account).
 * An edit keeps the operation's own wallets even when the list would not offer them.
 */
export function startForm(
  request: QuickAddRequest | null,
  walletIds: string[],
  now: string,
  defaults: string[] = walletIds,
): QuickFormState {
  const kind = QUICK_KINDS.find((candidate): candidate is QuickKind => candidate === request?.kind) ?? 'payment'
  const editing = Boolean(request?.edit)
  const kept = editing || Boolean(request?.ownMoney || request?.repeat)
  const pick = (id: string | undefined) => (id && (kept || walletIds.includes(id)) ? id : '')
  const fromContact = request?.fromContactId ?? ''
  const storeId = pick(request?.storeId) || (editing && fromContact ? '' : lastUsed(defaults) || defaults[0] || '')
  // A payment with a receipt opens as price + charge (card-fx D2); the receipt says whether the charge is an estimate.
  const priced = kind === 'payment' ? (request?.receipt ?? null) : null
  const items = kind === 'payment' ? itemsOfStored(request?.items) : []
  // Tags that name the whole price open as they were entered: what was paid on top, the tags make the price (W1.6).
  const itemsDiscount = items.length ? (request?.itemsDiscount ?? '') : ''
  const total = listTotal(itemsSum(items), { itemsDiscount })
  const paidFirst = Boolean(priced && items.length && Number(total) === Number(priced.amount))
  return {
    ...emptyQuickForm(kind, storeId),
    toStoreId: pick(request?.toStoreId),
    fromContactId: fromContact,
    toContactId: request?.toContactId ?? '',
    categories: request?.categories ?? (request?.category ? [request.category] : []),
    amount: priced?.amount ?? request?.amount ?? '',
    priceCode: priced?.currency.toLowerCase() ?? '',
    charged: priced ? (request?.amount ?? '') : '',
    chargedOwn: Boolean(priced) && !priced?.estimated,
    items,
    itemsDiscount,
    paidFirst,
    toAmount: request?.toAmount ?? '',
    contactId: request?.contactId ?? '',
    note: request?.note ?? '',
    timestamp: request?.timestamp ? toLocalInput(request.timestamp) : now,
    assetCode: request?.assetCode ?? '',
    toAssetCode: request?.toAssetCode ?? '',
    rate: request?.rate ?? '',
    toParts: request?.toParts?.map((part) => ({ ...part })) ?? [],
    period: request?.period ?? null,
    periodOwn: editing,
    spread: request?.spread ?? null,
    tax: request?.tax ?? null,
    template: null,
  }
}

/** The rare fields an opening starts on: an edit or a repeat brings the operation's own. */
export function startMore(request: QuickAddRequest | null): QuickMore {
  return {
    ...emptyQuickMore(),
    fee: request?.fee ?? '',
    payee: request?.payee ?? '',
    network: request?.network ?? '',
    txHash: request?.txHash ?? '',
    asDebt: request?.asDebt ?? false,
    taxes: request?.tax?.purchase?.map(draftFromTax) ?? [],
    withheld: draftFromWithheld(request?.tax?.withheld),
  }
}
