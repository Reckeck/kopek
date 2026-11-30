import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { isPeriodDay, resolvePeriodRule } from '@/entities/operation-period'

/** What each template's rule gives on the money date (`resolve_period_rule`), by template id; none without a rule. */
export function useTemplatePeriods(
  templates: MaybeRefOrGetter<OperationTemplate[]>,
  moneyDate: MaybeRefOrGetter<string>,
) {
  const ruled = computed(() => toValue(templates).filter((template) => template.period_rule))
  const query = useQuery({
    queryKey: computed(() => [
      'period-rule',
      'templates',
      ruled.value.map((template) => [template.id, template.period_rule]),
      toValue(moneyDate),
    ]),
    queryFn: async () => {
      const day = toValue(moneyDate)
      const periods = await Promise.all(
        ruled.value.map((template) => resolvePeriodRule(template.period_rule as PeriodRule, day)),
      )
      return new Map(ruled.value.map((template, index) => [template.id, periods[index]]))
    },
    enabled: computed(() => ruled.value.length > 0 && isPeriodDay(toValue(moneyDate))),
    placeholderData: keepPreviousData,
  })
  return computed(() => query.data.value ?? new Map<string, OpPeriod>())
}
