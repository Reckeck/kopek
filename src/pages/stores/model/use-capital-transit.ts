import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { expectedLine, isOpenExpected, useExpectedList, useInTransitSummary } from '@/entities/expected'
import { useStoreTree } from '@/shared/api/queries'
import { formatDayMonthShort } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'

/**
 * What «Капитал» reads of the planned and in-transit money (board «Portfolio — in transit», v34-q2): each account's
 * own money on the way (it moves to the «В пути» line), and the outside money expected — not in the capital until it
 * comes, in a card of its own.
 */
export function useCapitalTransit() {
  const { t } = useI18n()
  const summary = useInTransitSummary()
  const list = useExpectedList()
  const tree = useStoreTree()
  const names = computed(
    () => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])),
  )
  const open = computed(() => (list.data.value ?? []).filter(isOpenExpected))
  const line = (view: ExpectedView) => expectedLine(view, 'in', names.value, t, formatDayMonthShort)
  return {
    outgoing: computed(() => summary.data.value?.by_store ?? []),
    own: computed(() => open.value.filter((view) => view.own_money).map(line)),
    outside: computed(() => open.value.filter((view) => !view.own_money).map(line)),
    outsideTotal: computed(() => Number(summary.data.value?.outside_base ?? 0)),
    currency: computed(() => summary.data.value?.currency ?? ''),
  }
}
