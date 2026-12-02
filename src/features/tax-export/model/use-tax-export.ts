import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The exports a regime offers (board «Tax export»): УСН — КУДиР and the declaration data, НПД — the register; all — the accountant's. */
export function exportKinds(regime: TaxRegime): TaxExportKind[] {
  if (regime === 'npd') return ['npd_register', 'accountant']
  if (regime === 'usn_income' || regime === 'usn_income_expense') return ['kudir', 'usn_declaration', 'accountant']
  return ['accountant']
}

/** What an export of `kind` for `year` would hold (`get_tax_export`): the rows, the warnings, the digest. */
export function useTaxExport(kind: MaybeRefOrGetter<TaxExportKind | null>, year: MaybeRefOrGetter<number>) {
  return useQuery({
    queryKey: computed(() => ['tax-export', toValue(kind), toValue(year)]),
    queryFn: () => call<TaxExportData>('get_tax_export', { kind: toValue(kind), year: toValue(year) }),
    enabled: computed(() => Boolean(toValue(kind))),
    placeholderData: keepPreviousData,
  })
}

/** «История» (board «Export history»): each export and whether its data changed since. */
export function useTaxExports() {
  return useQuery({ queryKey: ['tax-exports'], queryFn: () => call<TaxExportView[]>('list_tax_exports') })
}

/** «Сделать файлы»: the save dialog for the export; a saved one joins the history. */
export function useSaveTaxFile() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { kind: TaxExportKind; year: number; format: TaxFileFormat }) =>
      call<string | null>('save_tax_file', input),
    onSuccess: (saved) => {
      if (saved) void queryClient.invalidateQueries({ queryKey: ['tax-exports'] })
    },
    meta: {
      error: 'taxExport.saveFailed',
      success: (data) => (data ? { text: t('taxExport.saved'), description: data as string } : ''),
    },
  })
}

/** «3-НДФЛ · пакет» and «Зарубежные счета» (`get_personal_taxes`): crypto gains and the foreign accounts' movement of `year`. */
export function usePersonalTaxes(year: MaybeRefOrGetter<number>) {
  return useQuery({
    queryKey: computed(() => ['personal-taxes', toValue(year)]),
    queryFn: () => call<PersonalTaxView>('get_personal_taxes', { year: toValue(year) }),
    placeholderData: keepPreviousData,
  })
}

/** «Сделать файлы» of the personal pack: the crypto trades of `year` through the save dialog (`save_personal_tax_file`). */
export function useSavePersonalTaxFile() {
  const { t } = useI18n()
  return useMutation({
    mutationFn: (input: { year: number; format: TaxFileFormat }) =>
      call<string | null>('save_personal_tax_file', input),
    meta: {
      error: 'taxExport.saveFailed',
      success: (data) => (data ? { text: t('taxExport.saved'), description: data as string } : ''),
    },
  })
}
