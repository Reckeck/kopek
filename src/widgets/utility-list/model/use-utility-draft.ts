import { useMutation } from '@tanstack/vue-query'

import { txQuickRequest } from '@/features/transaction-create'
import { call } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'
import { openQuickAdd } from '@/shared/lib/quick-add'

/**
 * «Записать расход» of an item: the core works the month's payment out (the readings, the rent with its deposit) and
 * `+ Операция` opens on it, to be checked and saved like any payment.
 */
export function useUtilityDraft() {
  return useMutation({
    mutationFn: (itemId: string) => call<UtilityPaymentDraft>('get_utility_payment_draft', { itemId, period: null }),
    onSuccess: (draft) => {
      openQuickAdd(txQuickRequest(draft.transaction) ?? { kind: 'payment' })
    },
    onError: (error) => notify.error(error, 'utilities.draftFailed'),
    meta: { silent: 'loads the draft; the operation form that opens is the result, a failure is told in onError' },
  })
}
