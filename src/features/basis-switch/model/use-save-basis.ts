import { useMutation } from '@tanstack/vue-query'

import { type ReportBasis, useReportBasisStore, useSettingsStore } from '@/shared/store'

/**
 * A flip of «По периоду / По дате денег» is shown at once and written to the vault (`update_settings`, BQ4); a refused
 * write puts the reading back to what the vault holds.
 */
export function useSaveBasis() {
  const settings = useSettingsStore()
  const store = useReportBasisStore()
  return useMutation({
    mutationFn: (basis: ReportBasis) => settings.updateVault({ report_basis: basis }),
    onError: () => store.set(settings.vault?.report_basis ?? 'period'),
    meta: { error: 'reportBasis.saveFailed', silent: 'the switch itself shows the new reading' },
  })
}
