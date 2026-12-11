import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { cardPurchasesKey } from './keys'

/** The purchases of several scopes (one per chosen account), each once, newest first. */
async function readPurchases(scopes: readonly ListCardPurchasesInput[]): Promise<CardPurchaseRow[]> {
  const lists = await Promise.all(
    scopes.map((input) => call<CardPurchaseRow[]>('list_card_purchases', { input: { ...input } })),
  )
  if (lists.length === 1) return lists[0]
  const byId = new Map(lists.flat().map((row) => [row.event_id, row]))
  return [...byId.values()].sort((left, right) => Date.parse(right.time) - Date.parse(left.time))
}

/**
 * The card purchases behind a figure that counts them (card-fx D20), valued as the budget values them. One query per
 * scope, empty in a vault without purchases; `null` — the place lists none and nothing is asked.
 */
export function useCardPurchases(scopes: MaybeRefOrGetter<readonly ListCardPurchasesInput[] | null>) {
  const query = useQuery({
    queryKey: computed(() => cardPurchasesKey(toValue(scopes) ?? [])),
    queryFn: () => readPurchases(toValue(scopes) ?? []),
    enabled: () => Boolean(toValue(scopes)?.length),
    placeholderData: keepPreviousData,
  })
  const on = computed(() => Boolean(toValue(scopes)?.length))
  return {
    rows: computed(() => (on.value ? (query.data.value ?? []) : [])),
    pending: computed(() => on.value && query.isPending.value),
    error: computed(() => (on.value ? query.error.value : null)),
    refetch: () => {
      if (on.value) void query.refetch()
    },
  }
}
