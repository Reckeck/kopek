import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { balanceSteps, expectedLine, itemsAround, useExpectedList } from '@/entities/expected'
import { useStoreTree } from '@/shared/api/queries'
import { formatDayMonth, formatDayMonthShort } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'

/**
 * The open planned and in-transit items around some accounts (an account page, a goal's accounts): their rows from
 * those accounts' side and, for one balance in the items' currency, what the accounts hold after each of them.
 */
export function useExpectedAround(storeIds: MaybeRefOrGetter<readonly string[]>) {
  const { t } = useI18n()
  const list = useExpectedList()
  const tree = useStoreTree()
  const names = computed(
    () => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])),
  )
  const around = computed(() => itemsAround(list.data.value ?? [], new Set(toValue(storeIds))))
  const lines = computed(() =>
    around.value.map(({ view, side }) => expectedLine(view, side, names.value, t, formatDayMonthShort)),
  )
  /** «Что будет на счёте»: only the items in `currency`, the rest would mix sums. */
  const steps = (balance: number, currency: string) =>
    balanceSteps(
      balance,
      around.value.filter(({ view }) => view.asset.symbol.toUpperCase() === currency.toUpperCase()),
    ).map((step) => ({
      id: step.view.id,
      label: t(step.side === 'in' ? 'expected.account.afterIn' : 'expected.account.afterOut', {
        date: formatDayMonth(step.view.latest),
      }),
      balance: step.balance,
    }))
  return { lines, around, steps }
}
