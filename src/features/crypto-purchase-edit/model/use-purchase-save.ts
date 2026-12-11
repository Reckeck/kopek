import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { isCardOperation } from '@/entities/crypto-tx'
import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import type { PurchaseChange } from '../lib/purchase-form'

/** The purchase first: refused (a move to the user's own account), it leaves the categories as they were. */
async function write({ eventId, attached, categories }: PurchaseChange, side: 'before' | 'after') {
  if (attached) {
    await call<null>('set_crypto_purchase', {
      input: { event_id: eventId, purchase: attached[side] } satisfies CryptoSetPurchaseInput,
    })
  }
  if (categories) {
    const own = categories[side]
    await call<CryptoSetOverrideResult>('crypto_set_override', {
      input: {
        event_id: eventId,
        ...(own.length ? { categories: own } : {}),
        clear: own.length ? [] : ['categories'],
        same_contract: false,
        remove_contract_rule: false,
      } satisfies CryptoSetOverrideInput,
    })
  }
}

/** What the toast says happened. */
function outcome({ eventId, attached }: PurchaseChange): string {
  if (!attached || attached.after) return 'cryptoPurchase.toast.saved'
  return isCardOperation(eventId) ? 'cryptoPurchase.toast.reset' : 'cryptoPurchase.toast.removed'
}

/**
 * Attaches, changes or takes off the purchase of an operation, and its categories. The event itself is never touched;
 * every screen that counts the purchase (the list, the budget, the reports, «Конвертация») reads again.
 */
export function usePurchaseSave() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: PurchaseChange) => write(change, 'after'),
    onSettled: () => {
      void invalidateVaultData(queryClient)
    },
    meta: {
      success: (_data, change) => outcome(change as PurchaseChange),
      error: 'cryptoPurchase.toast.failed',
      undo: (_data, change) => write(change as PurchaseChange, 'before'),
    },
  })
}
