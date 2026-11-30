import { computed } from 'vue'
import type { Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { isTwoWalletKind, type QuickFormState } from '../lib/quick-form'

/**
 * What quick add knows about the business (ADR 07): whether the business taxes block is on, the reserve rule, and the
 * business flag of the form's wallets. Reads the same queries as the tax settings and the accounts.
 */
export function useQuickBusiness(form: Ref<QuickFormState>) {
  const taxes = useQuery({
    queryKey: ['tax-settings', null],
    queryFn: () => call<TaxSettingsView>('get_tax_settings', { year: null }),
  })
  const stores = useQuery({ queryKey: ['stores'], queryFn: () => call<Store[]>('list_stores') })
  const businessOf = (id: string) => Boolean(stores.data.value?.find((store) => store.id === id)?.business)
  const on = computed(() => {
    const settings = taxes.data.value?.settings
    return Boolean(settings?.enabled && settings.regime !== 'none')
  })
  const accountBusiness = computed(() => businessOf(form.value.storeId))
  /** «Вывод на личные»: a transfer from a business wallet to a personal one. */
  const withdrawal = computed(
    () =>
      isTwoWalletKind(form.value.kind) &&
      !form.value.toContactId &&
      Boolean(form.value.toStoreId) &&
      accountBusiness.value &&
      !businessOf(form.value.toStoreId),
  )
  const reserve = computed(() => taxes.data.value?.settings.reserve)
  return { on, accountBusiness, withdrawal, reserve }
}
