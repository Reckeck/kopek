import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { contactIncomes } from '../lib/contact-incomes'

/** The incomes read for the sum: an employer's years of salary fit. */
const INCOME_LIMIT = 500

/** «Доходы от ООО Ромашка» (Q76): the incomes the contact paid — a salary names its employer. */
export function useContactIncomes(contactId: MaybeRefOrGetter<string>) {
  const id = computed(() => toValue(contactId))
  const filter = computed(() => emptyTxFilter({ contact_id: id.value, kinds: ['topup'] }))
  const query = useQuery({
    queryKey: computed(() => ['transactions', 'contact-incomes', id.value]),
    queryFn: () => call<TxPage>('list_transactions_page', { filter: filter.value, offset: 0, limit: INCOME_LIMIT }),
    placeholderData: keepPreviousData,
    enabled: computed(() => !!id.value),
  })
  const incomes = computed(() => contactIncomes(query.data.value?.items ?? [], query.data.value?.total ?? 0))
  return { query, incomes }
}
