import { computed, type Ref } from 'vue'

import { useCryptoPositions } from '@/entities/crypto-position'
import { useStoreTree } from '@/shared/api/queries'
import type { ChartRange } from '@/shared/lib/chart-span'
import { useNetWorth } from '@/widgets/net-worth'

import { type CapitalRange, capitalMonths } from '../lib/capital-chart'
import { archivedRoots, capitalClasses, changeOver, withTransit } from '../lib/capital-classes'
import { capitalMarks } from '../lib/capital-marks'
import { cryptoAssets } from '../lib/capital-shares'
import { useCapitalTransit } from './use-capital-transit'
import { useClassChanges } from './use-class-changes'

/**
 * What «Капитал» reads (Q37): the capital report over all time (one query, so switching the range never refetches),
 * its change over the chart's window, the accounts by class with each class's change, and the crypto module's coins
 * and open DeFi positions for the crypto class's link.
 */
export function useCapital(range: Ref<ChartRange<CapitalRange>>) {
  const worth = useNetWorth('all')
  const tree = useStoreTree()
  const positions = useCryptoPositions()

  const roots = computed(() => tree.data.value ?? [])
  const transit = useCapitalTransit()
  const split = computed(() => withTransit(capitalClasses(roots.value), roots.value, transit.outgoing.value))
  const classes = computed(() => split.value.classes)
  /** «Архив»: archived top-level accounts and property, outside every sum. */
  const archive = computed(() => archivedRoots(roots.value))
  const programmes = computed(
    () => roots.value.filter((node) => node.store.kind === 'loyalty' && !node.store.archived).length,
  )
  const months = computed(() => capitalMonths(worth.points.value, range.value))
  const marks = computed(() =>
    capitalMarks(
      worth.points.value,
      months.value.map((month) => month.month),
    ),
  )
  const changes = useClassChanges(
    classes,
    computed(() => months.value[0]?.month),
  )
  const cryptoNodes = computed(() => classes.value.find((entry) => entry.key === 'crypto')?.nodes ?? [])
  const openPositions = computed(() => (positions.data.value ?? []).filter((position) => position.status === 'open'))

  return {
    roots,
    classes,
    archive,
    transit,
    /** Own money on the way, in the base currency, and its share: the «В пути» line. */
    inTransit: computed(() => ({ total: split.value.transit, pct: split.value.transitPct })),
    changes,
    months,
    marks,
    change: computed(() => changeOver(months.value)),
    total: computed(() => Number(worth.points.value.at(-1)?.net ?? 0)),
    coins: computed(() => cryptoAssets(cryptoNodes.value).length),
    openPositions,
    currency: worth.currency,
    loading: computed(() => worth.loading.value || tree.isPending.value),
    error: computed(() => worth.error.value ?? tree.error.value),
    /** Live bonus programmes: not capital, counted for the line that leads to them. */
    programmes,
    empty: computed(
      () =>
        classes.value.length === 0 &&
        archive.value.accounts.length + archive.value.property.length === 0 &&
        programmes.value === 0,
    ),
    retry: () => {
      void worth.refetch()
      void tree.refetch()
      void positions.refetch()
    },
  }
}
