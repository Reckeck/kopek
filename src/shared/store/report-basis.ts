import { defineStore } from 'pinia'
import { ref } from 'vue'

/** How the budget and the reports read an operation: by the period it is for, or by the day the money moved. */
export type ReportBasis = 'period' | 'money_date'

export const REPORT_BASES: readonly ReportBasis[] = ['period', 'money_date']

/**
 * The reading switch «По периоду / По дате денег» (spec redesign-b B12): one choice for the Budget page and its reports.
 * The owner wants it kept in the vault (BQ4), which needs a core setting that does not exist yet; until it lands the
 * choice lives here for the session only — no `localStorage`, a fresh start reads by period again.
 */
export const useReportBasisStore = defineStore('report-basis', () => {
  const basis = ref<ReportBasis>('period')
  function set(value: ReportBasis) {
    basis.value = value
  }
  return { basis, set }
})
