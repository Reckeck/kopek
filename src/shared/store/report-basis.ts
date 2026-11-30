import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

import { useSettingsStore } from './settings'

/** How the budget and the reports read an operation: by the period it is for, or by the day the money moved. */
export type ReportBasis = 'period' | 'money_date'

export const REPORT_BASES: readonly ReportBasis[] = ['period', 'money_date']

/**
 * The reading switch «По периоду / По дате денег» (spec redesign-b B12): one choice for the Budget page and its reports,
 * kept in the vault (`Settings.report_basis`, BQ4) and so the same after a restart and on the group's devices. This
 * store is the session's cache: it follows the vault's value as the settings load and changes at once on a switch;
 * the write is the switch's (`features/basis-switch`).
 */
export const useReportBasisStore = defineStore('report-basis', () => {
  const settings = useSettingsStore()
  const basis = ref<ReportBasis>('period')
  // Every load of the settings (an unlock, another vault, a write) says what the vault holds.
  watch(
    () => settings.vault,
    (stored) => {
      if (stored?.report_basis) basis.value = stored.report_basis
    },
    { immediate: true },
  )
  function set(value: ReportBasis) {
    basis.value = value
  }
  return { basis, set }
})
