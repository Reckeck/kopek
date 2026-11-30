import { computed, type Ref, ref, watch } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { distributionRows, rowProblem } from '@/features/income-distribute'
import { type QuickFormState, quickFormToInput } from '@/features/transaction-create'
import { call } from '@/shared/api/ipc'
import { decimalCmp, parseDecimal } from '@/shared/lib/decimal'

import { type QuickSplit, emptySplit, splitProblem, splitSave } from '../lib/quick-income-split'

/**
 * «Разложить по счетам» of a new income (spec B9, B10, B14): the split the save carries, its sheet, the live preview of
 * «Раскладываю сам» over the draft income (`preview_distribution`, source `draft`), and the stored income a template's
 * rule asks to confirm (`ask`), which opens the distribution sheet once the quick add is closed.
 */
export function useQuickSplit(form: Ref<QuickFormState>, asset: Ref<AssetRef | null | undefined>, open: Ref<boolean>) {
  const split = ref<QuickSplit>(emptySplit())
  const sheet = ref(false)
  const tried = ref(false)
  const asked = ref<{ income: Transaction; templateId: string } | null>(null)
  function reset() {
    split.value = emptySplit()
    tried.value = false
  }
  watch([open, () => form.value.kind], ([isOpen, kind]) => (!isOpen || kind !== 'topup') && reset())

  const draft = computed((): TransactionInput | null => {
    if (!asset.value || decimalCmp(parseDecimal(form.value.amount) ?? '0', '0') !== 1) return null
    try {
      return quickFormToInput(form.value, asset.value)
    } catch {
      return null
    }
  })
  const rows = computed(() => split.value.rows)
  const preview = useQuery({
    queryKey: computed(() => ['distribution-preview', 'draft', draft.value, rows.value]),
    queryFn: () =>
      call<DistributionPreview>('preview_distribution', {
        input: { income: { source: 'draft', transaction: draft.value }, rows: distributionRows(rows.value) },
      }),
    enabled: computed(
      () =>
        split.value.mode === 'distribute' &&
        draft.value !== null &&
        rows.value.every((row) => !rowProblem(row, form.value.storeId)),
    ),
    placeholderData: keepPreviousData,
    retry: false,
  })

  /** A split that cannot be saved opens its sheet with the messages (rule 13) and stops the save. */
  function stop(): boolean {
    const problem = splitProblem(split.value, form.value.amount, form.value.storeId)
    const over = split.value.mode === 'distribute' && Boolean(preview.data.value?.over)
    if (!problem && !over) return false
    tried.value = true
    sheet.value = true
    return true
  }

  return {
    split,
    sheet,
    tried,
    preview,
    asked,
    stop,
    reset,
    payload: (input: TransactionInput) => splitSave(split.value, input),
    /** B14: the template's rule waits for a confirm; the sheet opens over the stored income. */
    ask: (income: Transaction) => {
      if (form.value.template) asked.value = { income, templateId: form.value.template.id }
    },
  }
}

export type QuickSplitState = ReturnType<typeof useQuickSplit>
