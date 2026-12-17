import { computed } from 'vue'
import { refDebounced } from '@vueuse/core'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

/** What is wrong with a month's formula as it is typed (checked on a sample of 100 units), worded for the field; `null` while it is fine or empty. */
export function useFormulaIssue(formula: () => string, tariff: () => string) {
  const { locale } = useI18n()
  const typed = refDebounced(computed(formula), 400)
  const input = computed<UtilityFormulaInput>(() => ({
    tariff: tariff() || '0',
    formula: typed.value.trim(),
    zones: [],
    readings: [{ zone: null, previous: '0', current: '100' }],
    days: null,
  }))
  const query = useQuery({
    queryKey: computed(() => ['utility-formula-preview', input.value]),
    queryFn: () => call<UtilityFormulaPreview>('preview_utility_formula', { input: input.value }),
    enabled: computed(() => typed.value.trim() !== ''),
    placeholderData: keepPreviousData,
  })
  return computed(() => {
    const issue = typed.value.trim() ? query.data.value?.issue : null
    return issue ? (locale.value.startsWith('ru') ? issue.text_ru : issue.text_en) : null
  })
}
