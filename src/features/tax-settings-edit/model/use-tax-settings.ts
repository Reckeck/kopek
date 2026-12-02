import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The tax settings with one year's values (ADR 07). */
export const TAX_SETTINGS_KEY = 'tax-settings'

export function useTaxSettings(year: MaybeRefOrGetter<number | undefined> = undefined) {
  return useQuery({
    queryKey: computed(() => [TAX_SETTINGS_KEY, toValue(year) ?? null]),
    queryFn: () => call<TaxSettingsView>('get_tax_settings', { year: toValue(year) ?? null }),
    placeholderData: keepPreviousData,
  })
}

/** The business accounts' names for «Деловые счета». */
export function useBusinessStores() {
  const stores = useQuery({ queryKey: ['stores'], queryFn: () => call<Store[]>('list_stores') })
  return computed(() => (stores.data.value ?? []).filter((store) => store.business && !store.archived))
}

/** Any change of the tax settings; the board, the reminders and the personal taxes (the rate, the cost method) read them again. */
export function useUpdateTaxSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateTaxSettingsInput) => call<TaxSettingsView>('update_tax_settings', { input }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: [TAX_SETTINGS_KEY] })
      void queryClient.invalidateQueries({ queryKey: ['tax-board'] })
      void queryClient.invalidateQueries({ queryKey: ['personal-taxes'] })
    },
    meta: { success: 'taxSettings.saved', error: 'taxSettings.saveFailed' },
  })
}

/** What «Налоги и отчётность» says in a list: the regime, «личные налоги», or «выключено». */
export function useTaxSummary() {
  const { t } = useI18n()
  const query = useTaxSettings()
  const on = computed(() => {
    const settings = query.data.value?.settings
    return Boolean(settings?.enabled && settings.regime !== 'none')
  })
  const label = computed(() => {
    const settings = query.data.value?.settings
    if (settings && on.value) return t(`taxSettings.regime.${settings.regime}`)
    const personal = settings?.personal
    if (personal && (personal.deposits || personal.crypto || personal.deductions || personal.foreign_accounts))
      return t('taxSettings.personal.title')
    return t('settingsScreen.off')
  })
  return { on, label }
}

/** A year's tax board (`get_tax_board`; this year by default): the board page, the reserve a business account shows. */
export function useTaxBoard(enabled: MaybeRefOrGetter<boolean> = true, year: MaybeRefOrGetter<number | null> = null) {
  return useQuery({
    queryKey: computed(() => ['tax-board', toValue(year)]),
    queryFn: () => call<TaxBoardView>('get_tax_board', { year: toValue(year) }),
    enabled: computed(() => toValue(enabled)),
    placeholderData: keepPreviousData,
  })
}

/** «Деловой счёт» on or off (v35-q1): the account's page, the lists and the board read it again. */
export function useSetStoreBusiness() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, business }: { id: string; business: boolean }) =>
      call<Store>('set_store_business', { id, business }),
    onSettled: () => {
      for (const key of ['store', 'stores', 'tax-board']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
    meta: { success: 'businessAccount.saved', error: 'businessAccount.saveFailed' },
  })
}

/** «Выписка для 1С» (T124): the business accounts' year as 1CClientBankExchange through the save dialog. */
export function useSaveBankStatement() {
  const { t } = useI18n()
  return useMutation({
    mutationFn: (year: number) => call<string | null>('save_tax_bank_statement', { year }),
    meta: {
      error: 'businessAccount.statementFailed',
      success: (data) => (data ? { text: t('businessAccount.statementSaved'), description: data as string } : ''),
    },
  })
}
