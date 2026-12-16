import { computed, type Ref, ref, watch } from 'vue'

import type { BankSave, QuickFormState, QuickSaveInput } from '@/features/transaction-create'
import { quickAddRequest } from '@/shared/lib/quick-add'

/**
 * Quick add over a bank notification (spec bank-push): the entry the form was opened on, the save that closes it, and
 * what an undo needs to put it back. One save closes one notification: the next of a series is an ordinary operation.
 * `asset`: what the chosen account is kept in. A purchase the bank named in another currency becomes a price with the
 * charge estimated (card-fx D2); any other sum in another currency is left to the user, as a wrong figure looks right.
 */
export function useQuickBank(form: Ref<QuickFormState>, asset: () => AssetRef | null) {
  const entry = ref<BankInboxEntry | null>(null)
  const start = () => (entry.value = quickAddRequest.value?.bank ?? null)
  const wrap = (save: QuickSaveInput): QuickSaveInput =>
    entry.value ? { bank: entry.value.item.id, save: save as BankSave['save'] } : save
  /** The entry just closed, for the toast's «Отменить». */
  function saved(): BankInboxEntry | undefined {
    const closed = entry.value ?? undefined
    entry.value = null
    return closed
  }
  /** Whether the account is still to be chosen by the user. */
  const asks = computed(() => Boolean(entry.value && !entry.value.store_id))
  watch([entry, () => asset()?.symbol.toUpperCase() ?? ''], ([from, own]) => {
    const currency = from?.item.operation?.currency.toUpperCase()
    if (!currency || !own) return
    const foreign = currency !== own
    if (form.value.kind === 'payment') form.value.priceCode = foreign ? currency.toLowerCase() : ''
    else if (foreign) form.value.amount = ''
  })
  return { entry, start, wrap, saved, asks }
}
