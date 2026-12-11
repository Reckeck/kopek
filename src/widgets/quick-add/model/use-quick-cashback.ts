import { type Ref, computed, ref, watch } from 'vue'

import {
  type CashbackLine,
  bookingOf,
  cashbackRuleOf,
  lineFromProposal,
  useCashbackProposal,
} from '@/features/cashback-booking'
import { type QuickFormState, paidAmount } from '@/features/transaction-create'
import { useStoreTree } from '@/shared/api/queries'

/**
 * The cashback line of a purchase in Quick add (receipt-tax-cashback D12): shown while the paying account (or its wallet)
 * has a rule; the rule proposes it from the amount and categories, the user may change it or set it to nothing, and the
 * line travels with the save as one action.
 */
export function useQuickCashback(form: Ref<QuickFormState>, asset: Ref<AssetRef | null>) {
  const tree = useStoreTree()
  const rule = computed(() =>
    form.value.kind === 'payment' ? cashbackRuleOf(tree.data.value, form.value.storeId) : null,
  )
  const ask = computed(() =>
    rule.value && asset.value && Number(paidAmount(form.value)) > 0
      ? {
          storeId: form.value.storeId,
          asset: asset.value,
          amount: paidAmount(form.value),
          categories: form.value.categories,
          timestamp: form.value.timestamp,
        }
      : null,
  )
  const proposal = useCashbackProposal(ask)
  /** The user's own line; `null` follows the proposal. */
  const edited = ref<CashbackLine | null>(null)
  const line = computed(() => edited.value ?? (proposal.data.value ? lineFromProposal(proposal.data.value) : null))
  const booking = computed(() => (rule.value ? bookingOf(line.value) : null))
  watch(
    () => form.value.storeId,
    () => (edited.value = null),
  )
  return {
    rule,
    line,
    booking,
    proposal: computed(() => proposal.data.value ?? null),
    pending: computed(() => proposal.isFetching.value),
    edit: (next: CashbackLine) => (edited.value = next),
    reset: () => (edited.value = null),
  }
}
