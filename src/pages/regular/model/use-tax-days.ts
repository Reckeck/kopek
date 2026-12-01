import { computed } from 'vue'

import { openDeadlines, useTaxBoard, useTaxSettings } from '@/features/tax-settings-edit'
import type { CalendarCell } from '@/shared/ui/month-calendar'

/**
 * The tax deadlines on «Календарь платежей» (board «Payments calendar — taxes», T135): for an entrepreneur, each open
 * deadline is a payment of its day, marked like any other.
 */
export function useTaxDays() {
  const settings = useTaxSettings()
  const on = computed(() => {
    const value = settings.data.value?.settings
    return Boolean(value?.enabled && value.regime !== 'none' && value.regime !== 'export_only')
  })
  const board = useTaxBoard(on)
  const lines = computed(() => {
    const data = board.data.value
    return on.value && data ? openDeadlines(data.deadlines, data.as_of) : []
  })
  return { lines, year: computed(() => board.data.value?.year ?? new Date().getFullYear()) }
}

/** The calendar's cells with the tax deadlines added to their days as payments. */
export function withTaxCells(
  cells: Record<string, CalendarCell>,
  lines: readonly { deadline: TaxDeadline; left: number }[],
): Record<string, CalendarCell> {
  const merged = { ...cells }
  for (const { deadline, left } of lines) {
    const value = (merged[deadline.date]?.value ?? 0) - left
    merged[deadline.date] = { ...merged[deadline.date], value, income: value > 0 }
  }
  return merged
}
