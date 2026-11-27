import { computed, type Ref } from 'vue'

import { useCryptoPositions } from '@/entities/crypto-position'
import { wealthChange } from '@/entities/report'
import { useStoreTree } from '@/shared/api/queries'
import type { ChartRange } from '@/shared/lib/chart-span'
import { useNetWorth } from '@/widgets/net-worth'

import { type CapitalRange, capitalMonths } from '../lib/capital-chart'
import { capitalMarks } from '../lib/capital-marks'
import { capitalShares } from '../lib/capital-shares'
import { groupAccounts } from '../lib/group-accounts'

/**
 * What «Капитал» (boards 441287, 441799) reads: the capital report over all time (one query, so switching the range
 * never refetches), the accounts by group, the crypto group and the DeFi positions.
 */
export function useCapital(range: Ref<ChartRange<CapitalRange>>) {
  const worth = useNetWorth('all')
  const tree = useStoreTree()
  const positions = useCryptoPositions()

  const groups = computed(() => groupAccounts(tree.data.value ?? []))
  const months = computed(() => capitalMonths(worth.points.value, range.value))
  const marks = computed(() =>
    capitalMarks(
      worth.points.value,
      months.value.map((month) => month.month),
    ),
  )
  const change = computed(() => {
    const value = wealthChange(worth.points.value)
    return value ? { amount: value.month, pct: value.monthPct } : null
  })
  const total = computed(() => Number(worth.points.value.at(-1)?.net ?? 0))
  const openPositions = computed(() => (positions.data.value ?? []).filter((position) => position.status === 'open'))
  const crypto = computed(() => groups.value.find((group) => group.key === 'crypto') ?? null)

  return {
    worth,
    tree,
    positions,
    groups,
    months,
    marks,
    change,
    total,
    shares: computed(() => capitalShares(groups.value)),
    crypto,
    openPositions,
    currency: worth.currency,
    loading: computed(() => worth.loading.value || tree.isPending.value),
    error: computed(() => worth.error.value ?? tree.error.value),
    empty: computed(() => groups.value.length === 0),
    retry: () => {
      void worth.refetch()
      void tree.refetch()
      void positions.refetch()
    },
  }
}
