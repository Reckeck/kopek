import { computed, ref } from 'vue'

import {
  nearestDeadline,
  paymentTagOf,
  useBusinessStores,
  useTaxBoard,
  useTaxSettings,
} from '@/features/tax-settings-edit'
import { useModule } from '@/shared/lib/modules'
import { openQuickAdd } from '@/shared/lib/quick-add'

/** A deadline this close is a «Нужно сделать» card (board «Home — tax deadline»: «через 7 дней»). */
export const TAX_TODO_DAYS = 7
const DAY = 86_400_000
/** «Позже» hides the card until the app is opened again. */
const postponed = ref(new Set<string>())

/**
 * The entrepreneur's taxes on Home (T135): the year's board, the nearest open deadline and whether it is a to-do now,
 * and «Оплатил» — the quick add as an expense «Налоги и взносы» tagged with what it pays (v35-q6).
 */
export function useTaxDue() {
  const settings = useTaxSettings()
  const business = useModule('business')
  const on = computed(() => {
    if (!business.on.value) return false
    const value = settings.data.value?.settings
    return Boolean(value?.enabled && value.regime !== 'none' && value.regime !== 'export_only')
  })
  const board = useTaxBoard(on)
  const stores = useBusinessStores()
  const next = computed(() => {
    const data = board.data.value
    if (!on.value || !data) return null
    const line = nearestDeadline(data.deadlines, data.reserve.enabled ? Number(data.reserve.set_aside) : 0, data.as_of)
    if (!line) return null
    const days = Math.round(
      (Date.parse(`${line.deadline.date}T00:00:00Z`) - Date.parse(`${data.as_of}T00:00:00Z`)) / DAY,
    )
    return { ...line, days, key: `${line.deadline.kind}-${line.deadline.date}` }
  })
  const todo = computed(() => {
    const line = next.value
    return line && line.days <= TAX_TODO_DAYS && !postponed.value.has(line.key) ? line : null
  })
  function paid() {
    const line = next.value
    const data = board.data.value
    if (!line || !data) return
    openQuickAdd({
      kind: 'payment',
      storeId: stores.value[0]?.id,
      amount: String(line.left),
      category: 'taxes',
      tax: { payment: paymentTagOf(line.deadline, data.year) },
    })
  }
  function later() {
    if (next.value) postponed.value = new Set([...postponed.value, next.value.key])
  }
  return { on, board, stores, next, todo, paid, later }
}
