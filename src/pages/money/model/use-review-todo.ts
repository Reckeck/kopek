import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useDismissBudgetAction } from '@/entities/report'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { drillTo } from '@/shared/lib/drill'
import type { RegularPreset } from '@/shared/lib/regular-preset'

import { monthQuery } from '../lib/budget-month'
import { newPaymentQuery } from '../lib/payment-editor'
import type { BudgetTodoHost } from './budget-todo'
import { useBudgetSheets } from './use-budget-sheets'
import type { ReviewScreen } from './use-review'

/** Codes whose subject is a category: the name is the category's own (renamed and built-in ones). */
const CATEGORY_CODES: readonly BudgetActionCode[] = ['overspent', 'forecast_over', 'growing_unlimited']

/**
 * «Сделать» on «Итоги» (budget v2 R1): the anchor month's to-do; the limits and savings sheets open over the page,
 * «Почему» opens the category in the page's panel, the operations go to their list and a new payment to the
 * payment editor on «Месяц» (D11).
 */
export function useReviewTodo(screen: ReviewScreen) {
  const { t } = useI18n()
  const router = useRouter()
  const categories = useCategories()
  const sheets = useBudgetSheets()
  const month = screen.month

  const nameOf = (action: BudgetAction) => {
    const id = action.subject_id ?? ''
    const fallback = action.subject_name ?? ''
    return CATEGORY_CODES.includes(action.code) && id ? categoryKeyLabel(id, categories.data.value, t) : fallback
  }

  const host: BudgetTodoHost = {
    actions: screen.queries.actions,
    dismiss: useDismissBudgetAction(month),
    currency: computed(() => screen.periodFlow.value?.meta.currency ?? ''),
    nameOf,
    limits: (category) => sheets.show('limits', category),
    operations: (category) => void router.push(drillTo({ from: month.value, category })),
    explain: (category) => screen.pickCategory(category),
    goals: () => sheets.show('goals'),
    regular: (preset: RegularPreset) =>
      void router.push({ name: 'money', query: newPaymentQuery(monthQuery(month.value, screen.now), preset) }),
  }

  return { host, sheets, month }
}
