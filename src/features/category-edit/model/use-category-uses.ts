import { computed, type Ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

/**
 * How many operations carry exactly this category (not its subcategories): what a delete has to move. `undefined`
 * until the first answer, so the delete question waits instead of guessing «ничего не используется».
 */
export function useCategoryOperations(key: Ref<string | null>, enabled: Ref<boolean>) {
  const page = useQuery({
    queryKey: computed(() => ['transactions', 'page', 'category-own', key.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: emptyTxFilter({ category: key.value, category_exact: true }),
        offset: 0,
        limit: 1,
      }),
    enabled: computed(() => enabled.value && key.value !== null),
    placeholderData: keepPreviousData,
  })
  return computed(() => (key.value === null ? undefined : page.data.value?.total))
}
