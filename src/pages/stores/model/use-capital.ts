import { computed, type Ref } from 'vue'

import { useCryptoPositions } from '@/entities/crypto-position'
import { useStoreTree } from '@/shared/api/queries'
import type { ChartRange } from '@/shared/lib/chart-span'
import { useNetWorth } from '@/widgets/net-worth'

import { type CapitalRange, capitalMonths } from '../lib/capital-chart'
import {
  archivedRoots,
  type CapitalChange,
  type CapitalClassKey,
  capitalClasses,
  changeOver,
  withTransit,
} from '../lib/capital-classes'
import { capitalAtTree } from '../lib/capital-at'
import { capitalMarks } from '../lib/capital-marks'
import { cryptoAssets } from '../lib/capital-shares'
import { useCapitalAt } from './use-capital-at'
import { useCapitalDate } from './use-capital-date'
import { useCapitalTransit } from './use-capital-transit'
import { useClassChanges } from './use-class-changes'

/**
 * What «Капитал» reads (Q37): the capital report over all time (one query, so switching the range never refetches),
 * its change over the chart's window, the accounts by class with each class's change, and the crypto module's coins
 * and open DeFi positions for the crypto class's link. Read at a day (`useCapitalDate`), the classes, their sums, the
 * hero total and the account rows are what the accounts held then; «Требует внимания» (`roots`), the in-transit money
 * and the change figures stay today's.
 */
export function useCapital(range: Ref<ChartRange<CapitalRange>>) {
  const worth = useNetWorth('all')
  const tree = useStoreTree()
  const positions = useCryptoPositions()

  const when = useCapitalDate(range)
  const capitalAt = useCapitalAt(when.date)
  const roots = computed(() => tree.data.value ?? [])
  /** The tree the page shows: the live one, or the accounts as they stood on the chosen day. */
  const shown = computed(() => capitalAtTree(roots.value, when.live.value ? undefined : capitalAt.data.value))
  const transit = useCapitalTransit()
  const outgoing = computed(() => (when.live.value ? transit.outgoing.value : []))
  const split = computed(() => withTransit(capitalClasses(shown.value), shown.value, outgoing.value))
  const classes = computed(() => split.value.classes)
  /** «Архив»: archived top-level accounts and property, outside every sum. */
  const archive = computed(() => archivedRoots(shown.value))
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
  const liveChanges = useClassChanges(
    classes,
    computed(() => months.value[0]?.month),
  )
  const changes = computed(() => (when.live.value ? liveChanges.value : new Map<CapitalClassKey, CapitalChange>()))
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
    /** Today: the capital report's last point; on a past day the classes and the money on the way added up. */
    total: computed(() =>
      when.live.value
        ? Number(worth.points.value.at(-1)?.net ?? 0)
        : classes.value.reduce((sum, entry) => sum + entry.total, 0) + split.value.transit,
    ),
    at: when,
    coins: computed(() => cryptoAssets(cryptoNodes.value).length),
    openPositions,
    currency: worth.currency,
    loading: computed(
      () => worth.loading.value || tree.isPending.value || (!when.live.value && capitalAt.isPending.value),
    ),
    error: computed(() => worth.error.value ?? tree.error.value ?? (when.live.value ? null : capitalAt.error.value)),
    /** Live bonus programmes: not capital, counted for the line that leads to them. */
    programmes,
    empty: computed(
      () =>
        capitalClasses(roots.value).length === 0 &&
        archivedRoots(roots.value).accounts.length + archivedRoots(roots.value).property.length === 0 &&
        programmes.value === 0,
    ),
    retry: () => {
      void worth.refetch()
      void tree.refetch()
      void positions.refetch()
      void capitalAt.refetch()
    },
  }
}
