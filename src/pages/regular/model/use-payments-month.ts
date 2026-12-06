import { computed } from 'vue'
import { type RouteLocationRaw, useRoute, useRouter } from 'vue-router'

import { editorQuery, pickerQuery, useMine } from '@/widgets/automation-list'
import { useAreas } from '@/shared/lib/areas'
import { currentMonth } from '@/shared/lib/period'
import { useSettingsStore } from '@/shared/store/settings'

import { regularRows, regularTotal } from '../lib/payments-month'

/**
 * The month's payments of «Платежи» (budget rework W2): the repeats that pay money out, by day, their count and sum,
 * and where a row and «Новый платёж» lead — the simple level's form over this page, the advanced level's on
 * «Автоматизации».
 */
export function usePaymentsMonth() {
  const route = useRoute()
  const router = useRouter()
  const areas = useAreas()
  const settings = useSettingsStore()
  const mine = useMine()
  const month = currentMonth()
  const rows = computed(() => regularRows(mine.list.data.value ?? [], month))
  const currency = computed(() => settings.baseCurrency)
  const total = computed(() => regularTotal(rows.value, currency.value))
  const advanced = computed(() => areas.on.value.advanced)

  const editorOf = (item: MineItem): RouteLocationRaw =>
    advanced.value
      ? { name: 'automations', query: { edit: item.id, kind: item.kind } }
      : { query: { ...route.query, ...editorQuery(item) } }
  const newTo = (): RouteLocationRaw =>
    advanced.value
      ? { name: 'automations', query: { new: 'regular' } }
      : { query: { ...route.query, ...pickerQuery('regular') } }
  const open = (target: RouteLocationRaw) => void router.push(target)

  return { list: mine.list, rows, total, currency, advanced, editorOf, newTo, open }
}

export type PaymentsMonth = ReturnType<typeof usePaymentsMonth>
