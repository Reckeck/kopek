import { type MaybeRefOrGetter, toRef } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The cache key of the rules; sorting out an operation and the rule editor refresh it. */
export const CATEGORIZATION_RULES_KEY = ['categorization-rules']

/** The «text → category» rules in the order they run (`list_categorization_rules`). */
export const useCategorizationRules = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: CATEGORIZATION_RULES_KEY,
    queryFn: () => call<CategorizationRule[]>('list_categorization_rules'),
    enabled: toRef(enabled),
  })
