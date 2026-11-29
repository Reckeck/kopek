import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { useReport } from '@/entities/report'

/**
 * The categories report of one month (spec «Subcategories»): the subcategory rows, `direct` and `children_overlap` of
 * its parents, in `currency` (the limits' one; the base currency without it).
 */
export function useMonthSubcategories(month: MaybeRefOrGetter<string>, currency: MaybeRefOrGetter<string | null>) {
  const report = useReport('categories', () => ({
    scope: { store_ids: [], include_children: true },
    from: toValue(month),
    to: toValue(month),
    year: null,
    currency: toValue(currency),
    real_terms: false,
  }))
  const data = computed(() => {
    const value = report.data.value
    return value && 'categories' in value ? value.categories : null
  })
  return { report, data }
}
