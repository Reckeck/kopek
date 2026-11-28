import type { QuickAddRequest } from '@/shared/lib/quick-add'
import { txKind, txMeta } from '@/shared/lib/transactions'

import { txRepeatRequest } from './quick-request'

/**
 * «Сохранить и связать» (Ctrl Alt Enter, owner Q78): the next operation of a chain after `tx` starts as «Повторить» of
 * it — the kind, the wallets, the category, the contact, the currency and the amount — but on its date, not now. An
 * operation the form cannot repeat starts on its kind and date only. The caller links the two once the next is saved.
 */
export function txLinkedRequest(tx: Transaction): QuickAddRequest {
  const timestamp = txMeta(tx).timestamp
  const again = txRepeatRequest(tx)
  return again ? { ...again, timestamp } : { kind: txKind(tx), timestamp }
}
