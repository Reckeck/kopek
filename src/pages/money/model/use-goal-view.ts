import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { currentMonth } from '@/shared/lib/period'
import { flattenStoreTree, storeDescendants } from '@/shared/lib/store-tree'
import { storeTxFilter } from '@/shared/lib/tx-filter'

import { goalEnd, goalForecast, goalMoves, monthOf, savedSeries } from '../lib/goal-view'

/** How many operations of the goal's wallets since its start the screen reads. */
const GOAL_OPERATIONS = 500

/**
 * A goal's screen (phone 529264, desktop 995356): its progress from `get_goal_progress`, the operations of its wallets
 * since the start (the history and the saved line), the forecast, and the links of its entity card (what fills it).
 */
export function useGoalView(id: MaybeRefOrGetter<string>) {
  const now = currentMonth()
  const progress = useQuery({ queryKey: ['goal-progress'], queryFn: () => call<GoalProgress[]>('get_goal_progress') })
  const entry = computed(() => progress.data.value?.find((item) => item.goal.id === toValue(id)) ?? null)
  const goal = computed(() => entry.value?.goal ?? null)
  const store = computed(() => goal.value?.scope.store_ids[0] ?? null)

  const tree = useStoreTree()
  const nodes = computed(() => flattenStoreTree(tree.data.value ?? []))
  const storeName = computed(() => nodes.value.find((node) => node.store.id === store.value)?.store.name ?? '')
  /** The goal's wallets with their sub-accounts when it counts them. */
  const scope = computed(() => {
    const ids = new Set<string>()
    const scoped = goal.value?.scope
    for (const storeId of scoped?.store_ids ?? []) {
      ids.add(storeId)
      const node = scoped?.include_children ? nodes.value.find((item) => item.store.id === storeId) : undefined
      for (const child of node ? storeDescendants(node) : []) ids.add(child.store.id)
    }
    return ids
  })

  const filter = computed<TxFilter | null>(() =>
    store.value && goal.value ? { ...storeTxFilter(store.value), from: goal.value.starts_at.slice(0, 10) } : null,
  )
  const operations = useQuery({
    queryKey: computed(() => ['transactions', 'page', 'goal', filter.value]),
    queryFn: () => call<TxPage>('list_transactions_page', { filter: filter.value, offset: 0, limit: GOAL_OPERATIONS }),
    enabled: computed(() => filter.value !== null),
    placeholderData: keepPreviousData,
  })
  const moves = computed(() =>
    goal.value ? goalMoves(operations.data.value?.items ?? [], scope.value, goal.value.currency) : [],
  )
  /** «История»: what came in, newest first. */
  const deposits = computed(() => moves.value.filter((move) => move.amount > 0))

  const card = useQuery({
    queryKey: computed(() => ['entity-card', 'goal', toValue(id)]),
    queryFn: () => call<EntityCard>('get_entity_card', { target: { kind: 'goal', id: toValue(id) } }),
    placeholderData: keepPreviousData,
  })
  /** What fills the goal: its automation or workflow from the card's links. */
  const filler = computed(() => {
    for (const kind of ['automations', 'workflows'] as RelationKind[]) {
      const item = card.data.value?.groups.find((group) => group.kind === kind)?.items.find((each) => !each.archived)
      if (item) return item
    }
    return null
  })

  const forecast = computed(() => (entry.value ? goalForecast(entry.value, moves.value, now) : null))
  const end = computed(() => (entry.value && forecast.value ? goalEnd(entry.value, forecast.value, now) : now))
  const series = computed(() => {
    const current = entry.value
    if (!current) return []
    const start = monthOf(current.goal.starts_at)
    return savedSeries(Number(current.saved), start.localeCompare(now) < 0 ? start : now, now, moves.value)
  })
  const pct = computed(() => Math.min(100, Math.max(0, Number(entry.value?.pct ?? 0))))

  return {
    now,
    progress,
    entry,
    goal,
    store,
    storeName,
    operations,
    moves,
    deposits,
    filter,
    filler,
    forecast,
    end,
    series,
    pct,
  }
}

export type GoalView = ReturnType<typeof useGoalView>
