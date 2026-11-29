import { computed, ref, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/**
 * The editor's «Свой лимит» row: the limit a category (a subcategory) has of its own, and whether the limit editor is
 * open. The query is the one of the Budget screens (`['budgets']`), so a saved limit shows here at once.
 */
export function useCategoryLimit(category: Ref<Category | null>, enabled: Ref<boolean>) {
  const budgets = useQuery({ queryKey: ['budgets'], queryFn: () => call<Budget[]>('list_budgets'), enabled })
  const own = computed(
    () =>
      (budgets.data.value ?? []).find(
        (budget) =>
          typeof budget.target === 'object' &&
          'category' in budget.target &&
          budget.target.category === category.value?.key,
      ) ?? null,
  )
  const open = ref(false)
  return { own, open }
}
