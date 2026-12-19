import { computed, ref } from 'vue'

import { useDefaultBillMonth, useItemTrends, useMonthBills } from '@/features/utility-month'
import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { localDate } from '@/shared/lib/planning'

import { isOverdue, lineDueDate } from '../lib/bill-due'
import { type MonthItemRow, monthTotals, rowStatusOf } from '../lib/month-rows'

/**
 * A home's month on its page: the last six bills for the strip, the picked month's items each with its status (paid
 * with its operation, to pay, no reading, an automation pays) and the month's totals. The default month is picked
 * first until a chip is pressed.
 */
export function usePropertyMonth(propertyId: () => string) {
  const { last: billMonth, month: defaultMonth } = useDefaultBillMonth(propertyId)
  const chosen = ref<string | null>(null)
  const picked = computed({
    get: () => chosen.value ?? defaultMonth.value,
    set: (month: string) => (chosen.value = month),
  })
  const { billOf, statuses } = useMonthBills(propertyId, billMonth)
  const bill = computed(() => billOf(picked.value))
  const itemIds = computed(() => (bill.value?.lines ?? []).map((line) => line.item.id))
  const trends = useItemTrends(itemIds)

  const rows = computed<MonthItemRow[]>(() =>
    (bill.value?.lines ?? []).map((line) => {
      const month = trends.value.get(line.item.id)?.months.find((entry) => entry.period === picked.value)
      return { line, status: rowStatusOf(line, month?.payments ?? []) }
    }),
  )
  const totals = computed(() => monthTotals(rows.value))
  const currency = computed(() => bill.value?.lines[0]?.item.currency ?? '')
  const today = localDate(new Date())
  const dueOf = (line: UtilityBillLine) => (bill.value ? lineDueDate(line, bill.value) : null)
  const overdueOf = (row: MonthItemRow) => row.status.kind !== 'paid' && isOverdue(dueOf(row.line), today)
  const hasMeters = computed(() => (bill.value?.lines ?? []).some((line) => 'metered' in line.item.kind))

  const tree = useStoreTree()
  const nodes = computed(() => flattenStoreTree(tree.data.value ?? []))
  const accountOf = (tx: Transaction | null) =>
    tx && 'payment' in tx ? (nodes.value.find((node) => node.store.id === tx.payment.store_id)?.store.name ?? '') : ''

  return { billMonth, picked, statuses, bill, rows, totals, currency, dueOf, overdueOf, hasMeters, accountOf }
}
