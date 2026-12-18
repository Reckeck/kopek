import { computed } from 'vue'

import { mandatoryBlock, optionalBlock, savingsBlock } from '../lib/month-blocks'
import { monthChartModel } from '../lib/month-chart'
import { monthPhase } from '../lib/month-phase'
import type { BudgetPage } from './use-budget-page'

/**
 * The view models of «Месяц»'s blocks, from the shown month's flow: where the month stands (closed — any month before
 * the running one), the chart, the non-mandatory and the mandatory spending, the savings (`null`: the block is hidden).
 */
export function useMonthView(page: BudgetPage) {
  const phase = computed(() => monthPhase(page.shown.month.value, page.shown.now))
  const closed = computed(() => phase.value === 'closed')
  const flow = page.data
  const chart = computed(() => (flow.value ? monthChartModel(flow.value) : null))
  const optional = computed(() => (flow.value ? optionalBlock(flow.value) : null))
  const mandatory = computed(() => (flow.value ? mandatoryBlock(flow.value, closed.value) : null))
  const savings = computed(() => (flow.value ? savingsBlock(flow.value) : null))
  return { phase, closed, chart, optional, mandatory, savings }
}

export type MonthView = ReturnType<typeof useMonthView>
