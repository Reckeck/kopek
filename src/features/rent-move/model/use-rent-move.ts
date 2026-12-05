import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { nonNegativeAmount, positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import { rentTermsOf } from '../lib/rent-terms'

const today = () => new Date().toISOString().slice(0, 10)
const trimmed = (value: string) => value.trim() || null

/**
 * «Переезд в другой номер»: the form's fields, the credit the core computes live (`preview_rent_move`, the same
 * function the save uses) and the save. Rule 13: a missing name or amount, a move before the contract started and a
 * formula the engine rejects stop the save with a message under the field.
 */
export function useRentMove(item: Ref<UtilityItem | null>, open: Ref<boolean>) {
  const { t, locale } = useI18n()
  const queryClient = useQueryClient()
  const moveDate = ref(today())
  const newName = ref('')
  const amount = ref('')
  const dueDay = ref<number | null>(null)
  const deposit = ref('')
  const contractTo = ref('')
  const manual = ref(false)
  const credit = ref('')
  const formula = ref('')
  const terms = computed(() => (item.value ? rentTermsOf(item.value) : null))

  watch(open, (isOpen) => {
    if (!isOpen || !terms.value) return
    moveDate.value = today()
    newName.value = ''
    amount.value = terms.value.amount
    dueDay.value = terms.value.due_day
    deposit.value = terms.value.deposit ?? ''
    contractTo.value = ''
    manual.value = false
    credit.value = ''
    formula.value = item.value?.credit_formula ?? ''
  })

  const input = computed<RentMoveInput | null>(() => {
    if (!item.value || !moveDate.value) return null
    return {
      item_id: item.value.id,
      move_date: moveDate.value,
      new_name: newName.value.trim(),
      amount: amount.value.trim() || '0',
      due_day: dueDay.value ?? 1,
      deposit: trimmed(deposit.value),
      contract_to: trimmed(contractTo.value),
      credit: manual.value ? trimmed(credit.value) : null,
      credit_formula: trimmed(formula.value),
    }
  })
  const preview = useQuery({
    queryKey: computed(() => ['rent-move-preview', input.value]),
    queryFn: () => call<RentMovePreview>('preview_rent_move', { input: input.value }),
    enabled: computed(() => open.value && input.value !== null),
    placeholderData: keepPreviousData,
  })

  const issueText = (issue: FormulaIssue | null) =>
    issue ? (locale.value === 'ru' ? issue.text_ru : issue.text_en) : null
  const form = useFormValidation(
    () => ({
      moveDate:
        required(moveDate.value) ??
        (terms.value?.contract_from && moveDate.value <= terms.value.contract_from ? t('rentMove.beforeStart') : null),
      newName: required(newName.value),
      amount: positiveAmount(amount.value),
      deposit: nonNegativeAmount(deposit.value),
      contractTo: contractTo.value && contractTo.value < moveDate.value ? t('rentContract.endBeforeStart') : null,
      credit: manual.value ? nonNegativeAmount(credit.value) : null,
      formula: issueText(preview.data.value?.issue ?? null),
    }),
    { resetOn: open },
  )

  const save = useMutation({
    mutationFn: () => call<RentMoveResult>('move_rent', { input: input.value }),
    onSuccess: () => {
      for (const queryKey of [['utilities'], ['utility-bill'], ['utility-trend'], ...LEDGER_KEYS, ...PLANNING_KEYS])
        void queryClient.invalidateQueries({ queryKey })
      open.value = false
    },
    meta: {
      error: 'rentMove.failed',
      success: (done) => t('rentMove.done', { name: (done as RentMoveResult).new.name }),
      undo: (done) =>
        call<null>('undo_rent_move', {
          previous: (done as RentMoveResult).previous,
          newId: (done as RentMoveResult).new.id,
        }),
    },
  })

  return {
    terms,
    moveDate,
    newName,
    amount,
    dueDay,
    deposit,
    contractTo,
    manual,
    credit,
    formula,
    preview: computed(() => preview.data.value ?? null),
    form,
    save,
  }
}
