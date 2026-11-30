import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { monthPeriod, periodLabel } from '@/entities/operation-period/@x/transaction'
import { call } from '@/shared/api/ipc'
import { localDate } from '@/shared/lib/planning'
import { txMeta } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'

/**
 * «из дохода «Зарплата» за окт» of a transfer an income's distribution made (`meta.income_ref`, spec redesign-b B8, Linked
 * records): what the income is (its category, else its note) and the period it is for (none: the month of its money
 * date). The income is read through `get_income_distribution` — the same cached query as the income's card.
 */
export function useLinkedIncomeLabel(tx: MaybeRefOrGetter<Transaction>) {
  const { t } = useI18n()
  const context = useTxContext()
  const incomeId = computed(() => txMeta(toValue(tx)).income_ref ?? null)
  const tree = useQuery({
    // no placeholder: another income's name must never stand under this transfer.
    queryKey: computed(() => ['transactions', 'distribution', incomeId.value]),
    queryFn: () => call<IncomeTree>('get_income_distribution', { incomeId: incomeId.value }),
    enabled: computed(() => incomeId.value !== null),
    staleTime: 60_000,
  })
  return computed(() => {
    const income = tree.data.value?.income
    if (!incomeId.value || !income) return null
    const meta = txMeta(income)
    const day = localDate(new Date(meta.timestamp))
    const what = meta.categories.length ? context.categoriesName(meta.categories) : meta.comment
    const period = periodLabel(meta.period ?? monthPeriod(day), t, day)
    return what ? t('linkedIncome.label', { what, period }) : t('linkedIncome.plain', { period })
  })
}
