import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories, useStoreTree } from '@/shared/api/queries'

import { categoryKeyLabel } from './categories'
import type { ProblemNames } from './journal-run'
import { flattenStoreTree } from './store-tree'

/** The account and category names a journal row words a failed run with (archived ones included). */
export function useJournalNames() {
  const { t } = useI18n()
  const tree = useStoreTree()
  const categories = useCategories()
  const stores = computed(
    () => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])),
  )
  return computed<ProblemNames>(() => ({
    store: (id) => stores.value.get(id) ?? '',
    category: (key) =>
      categories.data.value?.some((category) => category.key === key)
        ? categoryKeyLabel(key, categories.data.value, t)
        : '',
  }))
}
