import { isIncoming } from '@/entities/bank-op'
import type { QuickAddRequest } from '@/shared/lib/quick-add'

const KIND: Record<BankMove, TxKind> = {
  expense: 'payment',
  income: 'topup',
  refund: 'topup',
  transfer_out: 'transfer',
  transfer_in: 'transfer',
}

/**
 * Quick add prefilled from a notification: what moved, the account when the card is known, the sum as the bank named
 * it. Whether that sum is in the account's own currency is known only once the form has an account (`useQuickBank`).
 * A shop the user always files the same way brings its category. An unread text brings only its time and, once known, the account.
 */
export function bankItemRequest(entry: BankInboxEntry): QuickAddRequest {
  const { item } = entry
  const { operation } = item
  const storeId = entry.store_id ?? undefined
  const categories = entry.categories.length > 0 ? entry.categories : undefined
  const request: QuickAddRequest = { bank: entry, timestamp: item.posted_at }
  if (!operation) return { ...request, kind: 'payment', storeId }
  const kind = KIND[operation.kind]
  const side = kind === 'transfer' && isIncoming(operation.kind) ? { toStoreId: storeId } : { storeId }
  // A transfer has no payee: the person's name goes into the note.
  const name = operation.merchant ?? undefined
  const named = kind === 'transfer' ? { note: name } : { payee: name }
  return { ...request, ...side, ...named, kind, amount: operation.amount, categories }
}
